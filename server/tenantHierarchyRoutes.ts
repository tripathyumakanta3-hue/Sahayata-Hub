import type { Express, Request, Response } from 'express';
import {
  DEFAULT_SCHOOL_ID,
  appendAuditLog,
  createDefaultSchoolConfig,
  ensureSchoolBucket,
  hashPin,
  mutateTenantStore,
  requireAuth,
  requireProvisioningAdmin,
  sanitizeSchoolId,
  sanitizeString,
  toPublicUser,
} from './rbacAuth.ts';
import {
  DEFAULT_STUDENT_ID,
  DEFAULT_TEACHER_ID,
  createScopedAssignment,
  deleteScopedAssignment,
  generateTemporaryCredentialPin,
  getSchoolById,
  getScopedStudentProgress,
  getStudentById,
  getTeacherById,
  listSchools,
  listScopedAssignments,
  listStudents,
  listTeachersBySchool,
  provisionSchool,
  provisionStudent,
  provisionTeacher,
  sanitizeEntityId,
  toggleScopedAssignment,
  verifyHierarchyLink,
} from './tenantHierarchyStore.ts';

function resolveRequestedSchoolId(req: Request): string {
  const fromQuery = typeof req.query.schoolId === 'string' ? req.query.schoolId : '';
  const fromBody =
    req.body && typeof req.body === 'object' && typeof (req.body as Record<string, unknown>).schoolId === 'string'
      ? ((req.body as Record<string, unknown>).schoolId as string)
      : '';
  const fromHeader =
    typeof req.headers['x-school-id'] === 'string'
      ? req.headers['x-school-id']
      : typeof req.headers['x-dev-school-id'] === 'string'
        ? req.headers['x-dev-school-id']
        : '';
  const raw = fromQuery || fromBody || fromHeader || req.authSession?.schoolId || DEFAULT_SCHOOL_ID;
  return sanitizeSchoolId(raw);
}

function resolveRequestedTeacherId(req: Request): string {
  const fromQuery = typeof req.query.teacherId === 'string' ? req.query.teacherId : '';
  const fromHeader =
    typeof req.headers['x-teacher-id'] === 'string' ? req.headers['x-teacher-id'] : '';
  return sanitizeEntityId(fromQuery || fromHeader || req.authSession?.teacherId || '');
}

function resolveRequestedStudentId(req: Request): string {
  const fromQuery = typeof req.query.studentId === 'string' ? req.query.studentId : '';
  const fromHeader =
    typeof req.headers['x-student-id'] === 'string' ? req.headers['x-student-id'] : '';
  return sanitizeEntityId(fromQuery || fromHeader || req.authSession?.studentId || '');
}

/**
 * Ensures any request scoped to a student enforces strict schoolId -> teacherId -> studentId isolation.
 * Returns 403 immediately on cross-school, cross-teacher, or cross-student mismatches.
 */
async function enforceStudentScope(
  req: Request,
  res: Response
): Promise<{ schoolId: string; teacherId: string; studentId: string } | null> {
  const schoolId = resolveRequestedSchoolId(req);
  const queryStudentId = typeof req.query.studentId === 'string' ? sanitizeEntityId(req.query.studentId) : '';
  const headerStudentId =
    typeof req.headers['x-student-id'] === 'string' ? sanitizeEntityId(req.headers['x-student-id']) : '';

  // Reject attempts to pass a different studentId than the active scoped X-Student-Id header
  if (headerStudentId && queryStudentId && headerStudentId !== queryStudentId) {
    res.status(403).json({
      error: `Access denied: cannot access Student ID "${queryStudentId}" from scoped session "${headerStudentId}".`,
      code: 'CROSS_STUDENT_DENIED',
    });
    return null;
  }

  const studentId = queryStudentId || headerStudentId || req.authSession?.studentId || DEFAULT_STUDENT_ID;
  if (!studentId) {
    res.status(404).json({
      error: 'No Student ID assigned to this session yet.',
      code: 'STUDENT_ID_REQUIRED',
    });
    return null;
  }
  const student = await getStudentById(studentId);
  if (!student) {
    res.status(404).json({
      error: `Student ID "${studentId}" is not registered.`,
      code: 'STUDENT_NOT_FOUND',
    });
    return null;
  }

  if (student.schoolId !== schoolId) {
    res.status(403).json({
      error: `Tenant isolation violation: Student "${studentId}" does not belong to school "${schoolId}".`,
      code: 'CROSS_SCHOOL_DENIED',
    });
    return null;
  }

  const requestedTeacherId = resolveRequestedTeacherId(req);
  if (requestedTeacherId && student.teacherId !== requestedTeacherId) {
    res.status(403).json({
      error: `Tenant isolation violation: Student "${studentId}" is not linked to teacher "${requestedTeacherId}".`,
      code: 'CROSS_TEACHER_DENIED',
    });
    return null;
  }

  return {
    schoolId: student.schoolId,
    teacherId: student.teacherId,
    studentId: student.studentId,
  };
}

export function registerTenantHierarchyRoutes(app: Express): void {
  /**
   * GET /api/hierarchy/me
   * Returns active resolved schoolId -> teacherId -> studentId identity metadata.
   */
  app.get('/api/hierarchy/me', requireAuth, async (req: Request, res: Response) => {
    const schoolId = resolveRequestedSchoolId(req);
    const teacherId = resolveRequestedTeacherId(req) || DEFAULT_TEACHER_ID;
    const studentId = resolveRequestedStudentId(req) || DEFAULT_STUDENT_ID;

    const school = await getSchoolById(schoolId);
    const teacher = await getTeacherById(teacherId, schoolId);
    const rawStudent = await getStudentById(studentId);
    const student = rawStudent && rawStudent.schoolId === schoolId ? rawStudent : null;

    res.json({
      ok: true,
      claims: {
        schoolId,
        teacherId: student?.teacherId ?? teacher?.teacherId ?? teacherId,
        studentId: student?.studentId ?? '',
        role: req.authSession?.role ?? 'student',
      },
      school,
      teacher,
      student,
    });
  });

  /**
   * GET /api/hierarchy/schools
   */
  app.get('/api/hierarchy/schools', requireAuth, async (_req: Request, res: Response) => {
    const schools = await listSchools();
    res.json({ ok: true, schools });
  });

  /**
   * POST /api/hierarchy/schools
   * Admin-only school onboarding: creates the school tenant and establishes the root admin identity.
   */
  app.post('/api/hierarchy/schools', requireProvisioningAdmin, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawSchoolId = sanitizeString(body.schoolId, 64);
      const nameEn = sanitizeString(body.nameEn, 120);
      const nameOr = typeof body.nameOr === 'string' ? body.nameOr : undefined;
      const udiseCode = typeof body.udiseCode === 'string' ? body.udiseCode : undefined;
      const rootAdminName = sanitizeString(body.rootAdminName, 120) || 'School Principal';
      const rootAdminEmail = sanitizeString(body.rootAdminEmail, 160).toLowerCase();
      if (!rawSchoolId || !nameEn) {
        res.status(400).json({ error: 'schoolId and nameEn are required.' });
        return;
      }
      const school = await provisionSchool({
        schoolId: rawSchoolId,
        nameEn,
        nameOr,
        udiseCode,
        rootAdminName,
        rootAdminEmail,
      });

      const requestedPin = typeof body.rootAdminPin === 'string' ? body.rootAdminPin.trim() : '';
      const tempPin = /^\d{6,8}$/.test(requestedPin)
        ? requestedPin
        : generateTemporaryCredentialPin();
      const creds = hashPin(tempPin);
      const adminCode = school.rootAdminId || `ADM-${school.schoolId.slice(0, 3).toUpperCase()}-001`;

      const rootAdmin = await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, school.schoolId);
        bucket.config = {
          ...createDefaultSchoolConfig(school.schoolId),
          ...bucket.config,
          schoolId: school.schoolId,
          nameEn: school.nameEn,
          nameOr: school.nameOr,
          udiseCode: school.udiseCode || bucket.config.udiseCode,
          updatedAt: new Date().toISOString(),
          updatedBy: session.displayName,
        };
        const nowIso = new Date().toISOString();
        let adminRecord = bucket.users.find(
          (u) => u.userCode.toUpperCase() === adminCode.toUpperCase()
        );
        if (!adminRecord) {
          adminRecord = {
            uid: `uid-${adminCode.toLowerCase()}`,
            schoolId: school.schoolId,
            role: 'admin',
            displayName: rootAdminName,
            email: rootAdminEmail,
            phone: '',
            userCode: adminCode,
            grade: '',
            section: '',
            active: true,
            suspended: false,
            mustResetPin: !/^\d{6,8}$/.test(requestedPin),
            pinHash: creds.hash,
            pinSalt: creds.salt,
            failedAttempts: 0,
            lockedUntil: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          bucket.users.unshift(adminRecord);
        } else {
          adminRecord.displayName = rootAdminName;
          if (rootAdminEmail) adminRecord.email = rootAdminEmail;
          adminRecord.updatedAt = nowIso;
        }
        appendAuditLog(store, school.schoolId, {
          actorUid: session.uid,
          actorRole: 'admin',
          actorName: session.displayName,
          action: 'SCHOOL_ONBOARDED',
          target: school.schoolId,
          details: `Onboarded ${school.nameEn} with root admin ${adminCode}`,
        });
        return toPublicUser(adminRecord);
      });

      res.status(201).json({
        ok: true,
        school,
        rootAdmin,
        credential: {
          schoolId: school.schoolId,
          role: 'admin',
          userCode: adminCode,
          temporaryPin: tempPin,
          displayName: rootAdmin.displayName,
          mustResetPin: rootAdmin.mustResetPin,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not provision school.',
      });
    }
  });

  /**
   * GET /api/hierarchy/teachers?schoolId=...
   */
  app.get('/api/hierarchy/teachers', requireAuth, async (req: Request, res: Response) => {
    const schoolId = resolveRequestedSchoolId(req);
    const teachers = await listTeachersBySchool(schoolId);
    res.json({ ok: true, schoolId, teachers });
  });

  /**
   * POST /api/hierarchy/teachers
   * Admin-only teacher provisioning with unique schoolId-linked credential generation.
   */
  app.post('/api/hierarchy/teachers', requireProvisioningAdmin, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const schoolId = sanitizeSchoolId(body.schoolId || resolveRequestedSchoolId(req));
      const teacher = await provisionTeacher({
        schoolId,
        teacherId: typeof body.teacherId === 'string' ? body.teacherId : undefined,
        displayName: typeof body.displayName === 'string' ? body.displayName : '',
        email: typeof body.email === 'string' ? body.email : undefined,
        subjects: Array.isArray(body.subjects) ? (body.subjects as string[]) : undefined,
        assignedClasses: Array.isArray(body.assignedClasses)
          ? (body.assignedClasses as string[])
          : undefined,
      });

      const requestedPin = typeof body.initialPin === 'string' ? body.initialPin.trim() : '';
      const tempPin = /^\d{6,8}$/.test(requestedPin)
        ? requestedPin
        : generateTemporaryCredentialPin();
      const creds = hashPin(tempPin);

      await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, schoolId);
        const nowIso = new Date().toISOString();
        const existing = bucket.users.find(
          (u) => u.userCode.toUpperCase() === teacher.teacherId.toUpperCase()
        );
        if (!existing) {
          bucket.users.unshift({
            uid: teacher.uid,
            schoolId: teacher.schoolId,
            role: 'teacher',
            displayName: teacher.displayName,
            email: teacher.email || '',
            phone: '',
            userCode: teacher.teacherId,
            grade: '',
            section: '',
            active: true,
            suspended: false,
            mustResetPin: true,
            pinHash: creds.hash,
            pinSalt: creds.salt,
            failedAttempts: 0,
            lockedUntil: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        } else {
          existing.displayName = teacher.displayName;
          if (teacher.email) existing.email = teacher.email;
          existing.pinHash = creds.hash;
          existing.pinSalt = creds.salt;
          existing.mustResetPin = true;
          existing.updatedAt = nowIso;
        }
        appendAuditLog(store, schoolId, {
          actorUid: session.uid,
          actorRole: 'admin',
          actorName: session.displayName,
          action: 'TEACHER_CREDENTIAL_ISSUED',
          target: teacher.teacherId,
          details: `Provisioned teacher ${teacher.displayName} (${teacher.teacherId}) under ${schoolId}`,
        });
      });

      res.status(201).json({
        ok: true,
        teacher,
        credential: {
          schoolId: teacher.schoolId,
          role: 'teacher',
          userCode: teacher.teacherId,
          temporaryPin: tempPin,
          displayName: teacher.displayName,
          mustResetPin: true,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not provision teacher.',
      });
    }
  });

  /**
   * GET /api/hierarchy/students?schoolId=...&teacherId=...
   */
  app.get('/api/hierarchy/students', requireAuth, async (req: Request, res: Response) => {
    const schoolId = resolveRequestedSchoolId(req);
    const teacherId = typeof req.query.teacherId === 'string'
      ? sanitizeEntityId(req.query.teacherId)
      : undefined;

    if (teacherId) {
      const link = await verifyHierarchyLink({ schoolId, teacherId });
      if (!link.valid) {
        res.status(403).json({ error: link.reason, code: 'INVALID_HIERARCHY_LINK' });
        return;
      }
    }

    const students = await listStudents({ schoolId, teacherId });
    res.json({ ok: true, schoolId, teacherId: teacherId ?? null, students });
  });

  /**
   * POST /api/hierarchy/students
   * Admin-only student provisioning: strictly enforces schoolId -> teacherId -> studentId link
   * and issues unique schoolId-linked credentials.
   */
  app.post('/api/hierarchy/students', requireProvisioningAdmin, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const schoolId = sanitizeSchoolId(body.schoolId || resolveRequestedSchoolId(req));
      const teacherId = sanitizeEntityId(body.teacherId);
      if (!teacherId) {
        res.status(400).json({ error: 'A linked teacherId is required to provision a student.' });
        return;
      }
      const link = await verifyHierarchyLink({ schoolId, teacherId });
      if (!link.valid) {
        res.status(403).json({ error: link.reason, code: 'CROSS_TENANT_TEACHER' });
        return;
      }
      const student = await provisionStudent({
        schoolId,
        teacherId,
        studentId: typeof body.studentId === 'string' ? body.studentId : undefined,
        fullName: typeof body.fullName === 'string' ? body.fullName : '',
        grade: typeof body.grade === 'string' ? body.grade : 'Class 10',
        section: typeof body.section === 'string' ? body.section : 'A',
        rollNumber: typeof body.rollNumber === 'string' ? body.rollNumber : '01',
      });

      const tempPin = generateTemporaryCredentialPin();
      const creds = hashPin(tempPin);

      await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, schoolId);
        const nowIso = new Date().toISOString();
        const existing = bucket.users.find(
          (u) => u.userCode.toUpperCase() === student.studentId.toUpperCase()
        );
        if (!existing) {
          bucket.users.unshift({
            uid: student.uid,
            schoolId: student.schoolId,
            role: 'student',
            displayName: student.fullName,
            email: '',
            phone: '',
            userCode: student.studentId,
            grade: student.grade,
            section: student.section,
            active: true,
            suspended: false,
            mustResetPin: true,
            pinHash: creds.hash,
            pinSalt: creds.salt,
            failedAttempts: 0,
            lockedUntil: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        } else {
          existing.displayName = student.fullName;
          existing.grade = student.grade;
          existing.section = student.section;
          existing.pinHash = creds.hash;
          existing.pinSalt = creds.salt;
          existing.mustResetPin = true;
          existing.updatedAt = nowIso;
        }
        appendAuditLog(store, schoolId, {
          actorUid: session.uid,
          actorRole: 'admin',
          actorName: session.displayName,
          action: 'STUDENT_CREDENTIAL_ISSUED',
          target: student.studentId,
          details: `Provisioned student ${student.fullName} (${student.studentId}) linked to ${teacherId}`,
        });
      });

      res.status(201).json({
        ok: true,
        student,
        credential: {
          schoolId: student.schoolId,
          teacherId: student.teacherId,
          role: 'student',
          userCode: student.studentId,
          temporaryPin: tempPin,
          displayName: student.fullName,
          mustResetPin: true,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not provision student.',
      });
    }
  });

  /**
   * POST /api/hierarchy/verify-link
   * Checks whether a given schoolId -> teacherId -> studentId triple is strictly valid.
   */
  app.post('/api/hierarchy/verify-link', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await verifyHierarchyLink({
      schoolId: typeof body.schoolId === 'string' ? body.schoolId : resolveRequestedSchoolId(req),
      teacherId: typeof body.teacherId === 'string' ? body.teacherId : undefined,
      studentId: typeof body.studentId === 'string' ? body.studentId : undefined,
    });
    if (!result.valid) {
      res.status(403).json({ ok: false, error: result.reason, code: 'HIERARCHY_MISMATCH' });
      return;
    }
    res.json({ ok: true, ...result });
  });

  /**
   * GET /api/hierarchy/student-assignments?studentId=...
   */
  app.get('/api/hierarchy/student-assignments', requireAuth, async (req: Request, res: Response) => {
    const scope = await enforceStudentScope(req, res);
    if (!scope) return;
    const assignments = await listScopedAssignments(scope);
    res.json({ ok: true, scope, assignments });
  });

  /**
   * POST /api/hierarchy/student-assignments
   */
  app.post('/api/hierarchy/student-assignments', requireAuth, async (req: Request, res: Response) => {
    const scope = await enforceStudentScope(req, res);
    if (!scope) return;
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const student = await getStudentById(scope.studentId);
      const assignment = await createScopedAssignment({
        schoolId: scope.schoolId,
        teacherId: scope.teacherId,
        studentId: scope.studentId,
        grade: typeof body.grade === 'string' ? body.grade : student?.grade || 'Class 10',
        subject: typeof body.subject === 'string' ? body.subject : 'General',
        title: typeof body.title === 'string' ? body.title : '',
        dueDate: typeof body.dueDate === 'string' ? body.dueDate : '',
      });
      res.status(201).json({ ok: true, scope, assignment });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not create assignment.',
      });
    }
  });

  /**
   * PATCH /api/hierarchy/student-assignments/:id
   */
  app.patch('/api/hierarchy/student-assignments/:id', requireAuth, async (req: Request, res: Response) => {
    const scope = await enforceStudentScope(req, res);
    if (!scope) return;
    const id = sanitizeEntityId(req.params.id, 128);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = await toggleScopedAssignment({
      id,
      ...scope,
      completed: typeof body.completed === 'boolean' ? body.completed : undefined,
    });
    if (!updated) {
      res.status(404).json({
        error: 'Assignment not found for this student ID scope.',
        code: 'ASSIGNMENT_OUT_OF_SCOPE',
      });
      return;
    }
    res.json({ ok: true, scope, assignment: updated });
  });

  /**
   * DELETE /api/hierarchy/student-assignments/:id
   */
  app.delete('/api/hierarchy/student-assignments/:id', requireAuth, async (req: Request, res: Response) => {
    const scope = await enforceStudentScope(req, res);
    if (!scope) return;
    const id = sanitizeEntityId(req.params.id, 128);
    const deleted = await deleteScopedAssignment({ id, ...scope });
    if (!deleted) {
      res.status(404).json({
        error: 'Assignment not found for this student ID scope.',
        code: 'ASSIGNMENT_OUT_OF_SCOPE',
      });
      return;
    }
    res.json({ ok: true, scope });
  });

  /**
   * GET /api/hierarchy/student-progress?studentId=...
   */
  app.get('/api/hierarchy/student-progress', requireAuth, async (req: Request, res: Response) => {
    const scope = await enforceStudentScope(req, res);
    if (!scope) return;
    const progress = await getScopedStudentProgress(scope);
    if (!progress) {
      res.status(404).json({ error: 'Student progress not found.' });
      return;
    }
    res.json({ ok: true, scope, progress });
  });
}
