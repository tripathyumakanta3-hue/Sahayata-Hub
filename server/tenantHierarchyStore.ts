import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SCHOOL_ID, sanitizeSchoolId, sanitizeString } from './rbacAuth.ts';

// ============================================================================
// MULTI-TENANT HIERARCHY TYPES (schoolId -> teacherId -> studentId)
// ============================================================================

export interface SchoolTenantRecord {
  schoolId: string;
  nameEn: string;
  nameOr: string;
  udiseCode: string;
  rootAdminId?: string;
  rootAdminName?: string;
  rootAdminEmail?: string;
  onboardedAt?: string;
  createdAt: string;
}

export interface TeacherTenantRecord {
  teacherId: string;
  schoolId: string;
  uid: string;
  displayName: string;
  email: string;
  subjects: string[];
  assignedClasses: string[];
  active: boolean;
  createdAt: string;
}

export interface StudentTenantRecord {
  studentId: string;
  schoolId: string;
  teacherId: string;
  uid: string;
  fullName: string;
  grade: string;
  section: string;
  rollNumber: string;
  active: boolean;
  createdAt: string;
}

export interface ScopedAssignmentRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  studentId: string;
  grade: string;
  subject: string;
  title: string;
  dueDate: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScopedProgressSnapshot {
  schoolId: string;
  teacherId: string;
  studentId: string;
  grade: string;
  completedChapters: number;
  totalChapters: number;
  syllabusPercent: number;
  attendancePercent: number;
  assignmentsCompleted: number;
  assignmentsTotal: number;
  assignmentPercent: number;
  streakDays: number;
  updatedAt: string;
}

interface HierarchyStoreData {
  version: 1;
  schools: SchoolTenantRecord[];
  teachers: TeacherTenantRecord[];
  students: StudentTenantRecord[];
  assignments: ScopedAssignmentRecord[];
  progressByStudent: Record<
    string,
    {
      completedChapters: number;
      totalChapters: number;
      attendancePercent: number;
      streakDays: number;
      updatedAt: string;
    }
  >;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'tenant-hierarchy.json');

export const DEFAULT_TEACHER_ID = '';
export const DEFAULT_STUDENT_ID = '';

const LEGACY_DEMO_TEACHER_IDS = new Set(['TCH-ICH-001', 'TCH-ICH-002']);
const LEGACY_DEMO_STUDENT_IDS = new Set(['STU-ICH-10A-001', 'STU-ICH-10A-002', 'STU-ICH-09B-001']);
const LEGACY_DEMO_SCHOOL_NAMES = new Set(['ichhapur high school']);

let writeLock: Promise<unknown> = Promise.resolve();

export function sanitizeEntityId(raw: unknown, maxLen = 64): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, maxLen);
}

/** Generates a cryptographically random 6-digit temporary login PIN for newly issued credentials. */
export function generateTemporaryCredentialPin(): string {
  return String(crypto.randomInt(100000, 999999));
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function createEmptyStore(): HierarchyStoreData {
  return {
    version: 1,
    schools: [],
    teachers: [],
    students: [],
    assignments: [],
    progressByStudent: {},
  };
}

function purgeLegacyDemoRecords(store: HierarchyStoreData): boolean {
  let changed = false;

  const nextSchools = store.schools.filter((s) => {
    const isDemo =
      s.schoolId === DEFAULT_SCHOOL_ID &&
      LEGACY_DEMO_SCHOOL_NAMES.has((s.nameEn || '').trim().toLowerCase()) &&
      !s.rootAdminId;
    return !isDemo;
  });
  if (nextSchools.length !== store.schools.length) {
    store.schools = nextSchools;
    changed = true;
  }

  const nextTeachers = store.teachers.filter((t) => !LEGACY_DEMO_TEACHER_IDS.has(t.teacherId));
  if (nextTeachers.length !== store.teachers.length) {
    store.teachers = nextTeachers;
    changed = true;
  }

  const nextStudents = store.students.filter((s) => !LEGACY_DEMO_STUDENT_IDS.has(s.studentId));
  if (nextStudents.length !== store.students.length) {
    store.students = nextStudents;
    changed = true;
  }

  const nextAssignments = store.assignments.filter(
    (a) =>
      !a.id.startsWith('asg-seed-') &&
      !LEGACY_DEMO_STUDENT_IDS.has(a.studentId) &&
      !LEGACY_DEMO_TEACHER_IDS.has(a.teacherId)
  );
  if (nextAssignments.length !== store.assignments.length) {
    store.assignments = nextAssignments;
    changed = true;
  }

  for (const demoStuId of LEGACY_DEMO_STUDENT_IDS) {
    if (demoStuId in store.progressByStudent) {
      delete store.progressByStudent[demoStuId];
      changed = true;
    }
  }

  return changed;
}

async function readStore(): Promise<HierarchyStoreData> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as HierarchyStoreData;
    if (
      parsed &&
      Array.isArray(parsed.schools) &&
      Array.isArray(parsed.teachers) &&
      Array.isArray(parsed.students)
    ) {
      if (!Array.isArray(parsed.assignments)) parsed.assignments = [];
      if (!parsed.progressByStudent || typeof parsed.progressByStudent !== 'object') {
        parsed.progressByStudent = {};
      }
      if (purgeLegacyDemoRecords(parsed)) {
        try {
          await fs.mkdir(DATA_DIR, { recursive: true });
          const tmp = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
          await fs.writeFile(tmp, JSON.stringify(parsed, null, 2), 'utf8');
          await fs.rename(tmp, STORE_PATH);
        } catch {
          // Non-fatal
        }
      }
      return parsed;
    }
  } catch {
    // First boot — initialize clean empty hierarchy
  }
  const empty = createEmptyStore();
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(empty, null, 2), 'utf8');
    await fs.rename(tmp, STORE_PATH);
  } catch {
    // Continue in memory if disk write fails
  }
  return empty;
}

async function mutateStore<T>(
  mutator: (store: HierarchyStoreData) => T | Promise<T>
): Promise<T> {
  const exec = async (): Promise<T> => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const store = await readStore();
    const result = await mutator(store);
    const tmp = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
    await fs.rename(tmp, STORE_PATH);
    return result;
  };
  const next = writeLock.then(exec, exec);
  writeLock = next.catch(() => undefined);
  return next;
}

// ============================================================================
// READ & LINK VERIFICATION
// ============================================================================

export async function listSchools(): Promise<SchoolTenantRecord[]> {
  const store = await readStore();
  return store.schools;
}

export async function getSchoolById(schoolId: string): Promise<SchoolTenantRecord | null> {
  const safeId = sanitizeSchoolId(schoolId);
  const store = await readStore();
  return store.schools.find((s) => s.schoolId === safeId) ?? null;
}

export async function listTeachersBySchool(schoolId: string): Promise<TeacherTenantRecord[]> {
  const safeId = sanitizeSchoolId(schoolId);
  const store = await readStore();
  return store.teachers.filter((t) => t.schoolId === safeId);
}

export async function getTeacherById(
  teacherId: string,
  schoolId?: string
): Promise<TeacherTenantRecord | null> {
  const cleanId = sanitizeEntityId(teacherId);
  if (!cleanId) return null;
  const store = await readStore();
  const found = store.teachers.find((t) => t.teacherId === cleanId) ?? null;
  if (!found) return null;
  if (schoolId && found.schoolId !== sanitizeSchoolId(schoolId)) return null;
  return found;
}

export async function listStudents(filters: {
  schoolId: string;
  teacherId?: string;
}): Promise<StudentTenantRecord[]> {
  const safeSchool = sanitizeSchoolId(filters.schoolId);
  const safeTeacher = filters.teacherId ? sanitizeEntityId(filters.teacherId) : '';
  const store = await readStore();
  return store.students.filter((s) => {
    if (s.schoolId !== safeSchool) return false;
    if (safeTeacher && s.teacherId !== safeTeacher) return false;
    return true;
  });
}

export async function getStudentById(studentId: string): Promise<StudentTenantRecord | null> {
  const cleanId = sanitizeEntityId(studentId);
  if (!cleanId) return null;
  const store = await readStore();
  return store.students.find((s) => s.studentId === cleanId) ?? null;
}

export interface VerifiedLinkResult {
  valid: boolean;
  reason?: string;
  school?: SchoolTenantRecord;
  teacher?: TeacherTenantRecord;
  student?: StudentTenantRecord;
}

/**
 * Strictly validates the schoolId -> teacherId -> studentId ownership chain.
 */
export async function verifyHierarchyLink(params: {
  schoolId?: string;
  teacherId?: string;
  studentId?: string;
}): Promise<VerifiedLinkResult> {
  const store = await readStore();
  const safeSchoolId = params.schoolId ? sanitizeSchoolId(params.schoolId) : '';
  const safeTeacherId = params.teacherId ? sanitizeEntityId(params.teacherId) : '';
  const safeStudentId = params.studentId ? sanitizeEntityId(params.studentId) : '';

  if (!safeSchoolId) {
    return { valid: false, reason: 'Missing schoolId.' };
  }
  const school = store.schools.find((s) => s.schoolId === safeSchoolId);
  if (!school) {
    return { valid: false, reason: `School "${safeSchoolId}" not found.` };
  }

  let teacher: TeacherTenantRecord | undefined;
  if (safeTeacherId) {
    teacher = store.teachers.find((t) => t.teacherId === safeTeacherId);
    if (!teacher) {
      return { valid: false, reason: `Teacher "${safeTeacherId}" not found.` };
    }
    if (teacher.schoolId !== safeSchoolId) {
      return {
        valid: false,
        reason: `Tenant isolation violation: Teacher "${safeTeacherId}" does not belong to school "${safeSchoolId}".`,
      };
    }
  }

  let student: StudentTenantRecord | undefined;
  if (safeStudentId) {
    student = store.students.find((s) => s.studentId === safeStudentId);
    if (!student) {
      return { valid: false, reason: `Student "${safeStudentId}" not found.` };
    }
    if (student.schoolId !== safeSchoolId) {
      return {
        valid: false,
        reason: `Tenant isolation violation: Student "${safeStudentId}" does not belong to school "${safeSchoolId}".`,
      };
    }
    if (safeTeacherId && student.teacherId !== safeTeacherId) {
      return {
        valid: false,
        reason: `Tenant isolation violation: Student "${safeStudentId}" is not linked to teacher "${safeTeacherId}".`,
      };
    }
    if (!teacher) {
      teacher = store.teachers.find(
        (t) => t.teacherId === student!.teacherId && t.schoolId === safeSchoolId
      );
    }
  }

  return { valid: true, school, teacher, student };
}

// ============================================================================
// PROVISIONING
// ============================================================================

export async function provisionSchool(input: {
  schoolId: string;
  nameEn: string;
  nameOr?: string;
  udiseCode?: string;
  rootAdminName?: string;
  rootAdminEmail?: string;
}): Promise<SchoolTenantRecord> {
  const safeId = sanitizeSchoolId(input.schoolId);
  const nameEn = sanitizeString(input.nameEn, 120);
  if (!nameEn) throw new Error('School name is required.');
  const nameOr = sanitizeString(input.nameOr, 140) || nameEn;
  const udiseCode = sanitizeString(input.udiseCode, 24);
  const rootAdminName = sanitizeString(input.rootAdminName, 120);
  const rootAdminEmail = sanitizeString(input.rootAdminEmail, 160).toLowerCase();
  const prefix = safeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'SCH';
  const defaultAdminId = `ADM-${prefix}-001`;

  return mutateStore((store) => {
    const existing = store.schools.find((s) => s.schoolId === safeId);
    const now = new Date().toISOString();
    if (existing) {
      existing.nameEn = nameEn;
      existing.nameOr = nameOr;
      if (udiseCode) existing.udiseCode = udiseCode;
      if (!existing.rootAdminId) existing.rootAdminId = defaultAdminId;
      if (rootAdminName) existing.rootAdminName = rootAdminName;
      if (rootAdminEmail) existing.rootAdminEmail = rootAdminEmail;
      if (!existing.onboardedAt) existing.onboardedAt = now;
      return existing;
    }
    const created: SchoolTenantRecord = {
      schoolId: safeId,
      nameEn,
      nameOr,
      udiseCode,
      rootAdminId: defaultAdminId,
      rootAdminName: rootAdminName || 'School Administrator',
      rootAdminEmail: rootAdminEmail || '',
      onboardedAt: now,
      createdAt: now,
    };
    store.schools.push(created);
    return created;
  });
}

export async function provisionTeacher(input: {
  schoolId: string;
  teacherId?: string;
  displayName: string;
  email?: string;
  subjects?: string[];
  assignedClasses?: string[];
}): Promise<TeacherTenantRecord> {
  const safeSchool = sanitizeSchoolId(input.schoolId);
  const displayName = sanitizeString(input.displayName, 120);
  if (!displayName) throw new Error('Teacher full name is required.');

  return mutateStore((store) => {
    const school = store.schools.find((s) => s.schoolId === safeSchool);
    if (!school) {
      throw new Error(`School "${safeSchool}" does not exist. Provision the school first.`);
    }
    const prefix = safeSchool.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'SCH';
    const seq = store.teachers.filter((t) => t.schoolId === safeSchool).length + 1;
    const teacherId =
      sanitizeEntityId(input.teacherId) || `TCH-${prefix}-${String(seq).padStart(3, '0')}`;

    const duplicate = store.teachers.find((t) => t.teacherId === teacherId);
    if (duplicate && duplicate.schoolId !== safeSchool) {
      throw new Error(
        `Teacher ID "${teacherId}" is already assigned to another school.`
      );
    }

    const subjects = Array.isArray(input.subjects)
      ? input.subjects.map((s) => sanitizeString(s, 60)).filter(Boolean).slice(0, 10)
      : ['Science'];
    const assignedClasses = Array.isArray(input.assignedClasses)
      ? input.assignedClasses.map((c) => sanitizeString(c, 32)).filter(Boolean).slice(0, 12)
      : ['Class 10'];

    if (duplicate) {
      duplicate.displayName = displayName;
      duplicate.email = sanitizeString(input.email, 160) || duplicate.email;
      duplicate.subjects = subjects.length ? subjects : duplicate.subjects;
      duplicate.assignedClasses = assignedClasses.length
        ? assignedClasses
        : duplicate.assignedClasses;
      return duplicate;
    }

    const created: TeacherTenantRecord = {
      teacherId,
      schoolId: safeSchool,
      uid: `uid-${teacherId.toLowerCase()}`,
      displayName,
      email: sanitizeString(input.email, 160),
      subjects: subjects.length ? subjects : ['Science'],
      assignedClasses: assignedClasses.length ? assignedClasses : ['Class 10'],
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.teachers.push(created);
    return created;
  });
}

export async function provisionStudent(input: {
  schoolId: string;
  teacherId: string;
  studentId?: string;
  fullName: string;
  grade: string;
  section?: string;
  rollNumber?: string;
}): Promise<StudentTenantRecord> {
  const safeSchool = sanitizeSchoolId(input.schoolId);
  const safeTeacher = sanitizeEntityId(input.teacherId);
  const fullName = sanitizeString(input.fullName, 120);
  const grade = sanitizeString(input.grade, 32) || 'Class 10';
  const section = sanitizeString(input.section, 16).toUpperCase() || 'A';
  const rollNumber = sanitizeString(input.rollNumber, 12) || '01';

  if (!safeTeacher) throw new Error('A valid linked teacherId is required.');
  if (!fullName) throw new Error('Student full name is required.');

  return mutateStore((store) => {
    const school = store.schools.find((s) => s.schoolId === safeSchool);
    if (!school) {
      throw new Error(`School "${safeSchool}" does not exist.`);
    }
    const teacher = store.teachers.find((t) => t.teacherId === safeTeacher);
    if (!teacher || teacher.schoolId !== safeSchool) {
      throw new Error(
        `Tenant isolation error: Teacher "${safeTeacher}" does not belong to school "${safeSchool}".`
      );
    }

    const prefix = safeSchool.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'SCH';
    const classCode = `${grade.replace(/\D/g, '') || '10'}${section.slice(0, 2)}`;
    const seq =
      store.students.filter((s) => s.schoolId === safeSchool && s.grade === grade).length + 1;
    const studentId =
      sanitizeEntityId(input.studentId) ||
      `STU-${prefix}-${classCode}-${String(seq).padStart(3, '0')}`;

    const duplicate = store.students.find((s) => s.studentId === studentId);
    if (duplicate && duplicate.schoolId !== safeSchool) {
      throw new Error(
        `Student ID "${studentId}" is already registered under a different school.`
      );
    }

    const now = new Date().toISOString();
    if (duplicate) {
      duplicate.teacherId = safeTeacher;
      duplicate.fullName = fullName;
      duplicate.grade = grade;
      duplicate.section = section;
      duplicate.rollNumber = rollNumber;
      return duplicate;
    }

    const created: StudentTenantRecord = {
      studentId,
      schoolId: safeSchool,
      teacherId: safeTeacher,
      uid: `uid-${studentId.toLowerCase()}`,
      fullName,
      grade,
      section,
      rollNumber,
      active: true,
      createdAt: now,
    };
    store.students.push(created);
    store.progressByStudent[studentId] = {
      completedChapters: 0,
      totalChapters: 0,
      attendancePercent: 0,
      streakDays: 0,
      updatedAt: now,
    };
    return created;
  });
}

// ============================================================================
// STRICTLY SCOPED STUDENT ASSIGNMENTS & PROGRESS
// ============================================================================

export async function listScopedAssignments(scope: {
  schoolId: string;
  teacherId?: string;
  studentId: string;
}): Promise<ScopedAssignmentRecord[]> {
  const safeSchool = sanitizeSchoolId(scope.schoolId);
  const safeStudent = sanitizeEntityId(scope.studentId);
  const safeTeacher = scope.teacherId ? sanitizeEntityId(scope.teacherId) : '';
  const store = await readStore();
  return store.assignments.filter((a) => {
    if (a.schoolId !== safeSchool) return false;
    if (a.studentId !== safeStudent) return false;
    if (safeTeacher && a.teacherId !== safeTeacher) return false;
    return true;
  });
}

export async function createScopedAssignment(input: {
  schoolId: string;
  teacherId: string;
  studentId: string;
  grade: string;
  subject: string;
  title: string;
  dueDate: string;
}): Promise<ScopedAssignmentRecord> {
  const safeSchool = sanitizeSchoolId(input.schoolId);
  const safeTeacher = sanitizeEntityId(input.teacherId);
  const safeStudent = sanitizeEntityId(input.studentId);
  const title = sanitizeString(input.title, 200);
  const subject = sanitizeString(input.subject, 80) || 'General';
  const grade = sanitizeString(input.grade, 32) || 'Class 10';
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : addDaysIso(1);

  if (!title) throw new Error('Assignment title is required.');

  return mutateStore((store) => {
    const student = store.students.find((s) => s.studentId === safeStudent);
    if (!student || student.schoolId !== safeSchool || student.teacherId !== safeTeacher) {
      throw new Error('Cannot create assignment: invalid schoolId -> teacherId -> studentId link.');
    }
    const now = new Date().toISOString();
    const rec: ScopedAssignmentRecord = {
      id: `asg-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      schoolId: safeSchool,
      teacherId: safeTeacher,
      studentId: safeStudent,
      grade,
      subject,
      title,
      dueDate,
      completed: false,
      createdAt: now,
      updatedAt: now,
    };
    store.assignments.unshift(rec);
    return rec;
  });
}

export async function toggleScopedAssignment(scope: {
  id: string;
  schoolId: string;
  teacherId?: string;
  studentId: string;
  completed?: boolean;
}): Promise<ScopedAssignmentRecord | null> {
  const safeId = sanitizeEntityId(scope.id, 128);
  const safeSchool = sanitizeSchoolId(scope.schoolId);
  const safeStudent = sanitizeEntityId(scope.studentId);
  const safeTeacher = scope.teacherId ? sanitizeEntityId(scope.teacherId) : '';

  return mutateStore((store) => {
    const found = store.assignments.find(
      (a) =>
        a.id === safeId &&
        a.schoolId === safeSchool &&
        a.studentId === safeStudent &&
        (!safeTeacher || a.teacherId === safeTeacher)
    );
    if (!found) return null;
    found.completed = typeof scope.completed === 'boolean' ? scope.completed : !found.completed;
    found.updatedAt = new Date().toISOString();
    return found;
  });
}

export async function deleteScopedAssignment(scope: {
  id: string;
  schoolId: string;
  teacherId?: string;
  studentId: string;
}): Promise<boolean> {
  const safeId = sanitizeEntityId(scope.id, 128);
  const safeSchool = sanitizeSchoolId(scope.schoolId);
  const safeStudent = sanitizeEntityId(scope.studentId);
  const safeTeacher = scope.teacherId ? sanitizeEntityId(scope.teacherId) : '';

  return mutateStore((store) => {
    const before = store.assignments.length;
    store.assignments = store.assignments.filter(
      (a) =>
        !(
          a.id === safeId &&
          a.schoolId === safeSchool &&
          a.studentId === safeStudent &&
          (!safeTeacher || a.teacherId === safeTeacher)
        )
    );
    return store.assignments.length < before;
  });
}

export async function getScopedStudentProgress(scope: {
  schoolId: string;
  teacherId: string;
  studentId: string;
}): Promise<ScopedProgressSnapshot | null> {
  const store = await readStore();
  const safeSchool = sanitizeSchoolId(scope.schoolId);
  const safeTeacher = sanitizeEntityId(scope.teacherId);
  const safeStudent = sanitizeEntityId(scope.studentId);

  const student = store.students.find(
    (s) =>
      s.studentId === safeStudent &&
      s.schoolId === safeSchool &&
      s.teacherId === safeTeacher
  );
  if (!student) return null;

  const myAssignments = store.assignments.filter(
    (a) =>
      a.schoolId === safeSchool &&
      a.teacherId === safeTeacher &&
      a.studentId === safeStudent
  );
  const assignmentsTotal = myAssignments.length;
  const assignmentsCompleted = myAssignments.filter((a) => a.completed).length;
  const assignmentPercent =
    assignmentsTotal > 0 ? Math.round((assignmentsCompleted / assignmentsTotal) * 100) : 0;

  const base = store.progressByStudent[safeStudent] ?? {
    completedChapters: 0,
    totalChapters: 0,
    attendancePercent: 0,
    streakDays: 0,
    updatedAt: '',
  };

  const syllabusPercent =
    base.totalChapters > 0
      ? Math.min(100, Math.round((base.completedChapters / base.totalChapters) * 100))
      : 0;

  return {
    schoolId: safeSchool,
    teacherId: safeTeacher,
    studentId: safeStudent,
    grade: student.grade,
    completedChapters: base.completedChapters,
    totalChapters: base.totalChapters,
    syllabusPercent,
    attendancePercent: base.attendancePercent,
    assignmentsCompleted,
    assignmentsTotal,
    assignmentPercent,
    streakDays: base.streakDays,
    updatedAt: base.updatedAt,
  };
}
