import type { Language } from '../types';

export type ParentReasonInputCategory =
  | 'Health'
  | 'Agriculture'
  | 'Festival/Holiday'
  | 'Other';

export type NormalizedActionCategory =
  | 'Health'
  | 'Agriculture'
  | 'Festival'
  | 'Other';

export interface AiRoutingOutput {
  student_id: string;
  category: NormalizedActionCategory;
  action_required: string;
}

export interface BridgeLearningModule {
  title: string;
  subjectFocus: string;
  summary: string;
  homeTasks: string[];
  whatsappMessage: string;
}

export interface HealthOutreachAlert {
  recipients: string[];
  urgency: 'Normal' | 'Priority';
  alertMessage: string;
  smcNotifiedAt: string;
}

export interface AbsenteeFollowUpRecord {
  id: string;
  dateIso: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  className: string;
  parentName?: string;
  parentPhone?: string;
  schoolName: string;
  markedAbsentAt: string;
  triggeredBy: 'auto_1030_am' | 'manual_1030_demo';
  token: string;
  tokenExpiresAt: string;
  smsMessage: string;
  appNotificationMessage: string;
  status: 'PENDING_PARENT' | 'ROUTED' | 'VERIFIED_BY_TEACHER';
  parentSubmission?: {
    selectedOption: ParentReasonInputCategory;
    otherText?: string;
    submittedAt: string;
  };
  aiRouting?: AiRoutingOutput;
  healthOutreach?: HealthOutreachAlert;
  bridgeModule?: BridgeLearningModule;
  flaggedForTeacherReview: boolean;
  teacherReviewNote?: string;
  teacherVerifiedAt?: string;
}

export interface ParentTokenStudentView {
  studentId: string;
  studentName: string;
  className: string;
  rollNo: string;
  schoolName: string;
  dateIso: string;
  status: 'PENDING_PARENT' | 'ROUTED' | 'VERIFIED_BY_TEACHER';
  alreadySubmitted: boolean;
  submittedCategory: ParentReasonInputCategory | null;
  aiRouting: AiRoutingOutput | null;
}

export interface SchoolCircular {
  id: string;
  title: string;
  body: string;
  category: 'General' | 'Exam' | 'Holiday' | 'MDM' | 'Health' | 'PTM';
  targetAudience: string;
  priority: 'Normal' | 'Urgent';
  postedBy: string;
  postedAt: string;
}

export interface Run1030CheckPayload {
  dateIso?: string;
  schoolName?: string;
  triggeredBy: 'auto_1030_am' | 'manual_1030_demo';
  registeredStudents: Array<{
    studentId: string;
    studentName: string;
    rollNo?: string;
    className?: string;
    parentName?: string;
    parentPhone?: string;
  }>;
  presentStudentIds: string[];
}

export interface Run1030CheckResponse {
  ok: boolean;
  dateIso: string;
  checkedAt: string;
  totalRosterChecked: number;
  presentCount: number;
  absentCount: number;
  newlyMarkedCount: number;
  alreadyMarkedCount: number;
  records: AbsenteeFollowUpRecord[];
}

export interface SubmitParentReasonResponse extends AiRoutingOutput {
  record: AbsenteeFollowUpRecord;
}

export const PARENT_TOKEN_REGEX = /^[a-f0-9]{48}$/;

export function buildParentReasonLink(token: string): string {
  const safeOrigin =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ? window.location.origin
      : '';
  return safeOrigin
    ? `${safeOrigin}/?parent_reason=${encodeURIComponent(token)}`
    : `/?parent_reason=${encodeURIComponent(token)}`;
}

export function buildWhatsAppHref(message: string, phone?: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  const formatted = digits.length === 10 ? `91${digits}` : digits;
  const base = formatted ? `https://wa.me/${formatted}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function buildSmsHref(message: string, phone?: string): string {
  const digits = (phone || '').replace(/[^0-9+]/g, '');
  return `sms:${digits}?body=${encodeURIComponent(message)}`;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function run1030AbsenteeCheck(
  payload: Run1030CheckPayload
): Promise<Run1030CheckResponse> {
  const appOrigin =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ? window.location.origin
      : '';
  const res = await fetch('/api/absentee-ecosystem/run-1030-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, appOrigin }),
  });
  return parseApiResponse<Run1030CheckResponse>(res);
}

export async function fetchAbsenteeRecords(dateIso?: string): Promise<{
  ok: boolean;
  todayIso: string;
  records: AbsenteeFollowUpRecord[];
}> {
  const query = dateIso ? `?date=${encodeURIComponent(dateIso)}` : '';
  const res = await fetch(`/api/absentee-ecosystem/records${query}`);
  return parseApiResponse(res);
}

export async function lookupParentToken(token: string): Promise<{
  ok: boolean;
  student: ParentTokenStudentView;
}> {
  const res = await fetch(`/api/absentee-ecosystem/token/${encodeURIComponent(token)}`);
  return parseApiResponse(res);
}

export async function submitParentReason(payload: {
  token: string;
  category: ParentReasonInputCategory;
  otherText?: string;
  lang: Language;
}): Promise<SubmitParentReasonResponse> {
  const res = await fetch('/api/absentee-ecosystem/submit-reason', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<SubmitParentReasonResponse>(res);
}

export async function verifyFlaggedAbsenteeRecord(
  recordId: string,
  teacherNote: string
): Promise<{ ok: boolean; record: AbsenteeFollowUpRecord }> {
  const res = await fetch(
    `/api/absentee-ecosystem/records/${encodeURIComponent(recordId)}/review`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherNote }),
    }
  );
  return parseApiResponse(res);
}

export async function fetchSchoolCirculars(): Promise<{
  ok: boolean;
  circulars: SchoolCircular[];
}> {
  const res = await fetch('/api/circulars');
  return parseApiResponse(res);
}

export async function postSchoolCircular(payload: {
  title: string;
  body: string;
  category: SchoolCircular['category'];
  targetAudience: string;
  priority: 'Normal' | 'Urgent';
  postedBy: string;
}): Promise<{ ok: boolean; circular: SchoolCircular; circulars: SchoolCircular[] }> {
  const res = await fetch('/api/circulars', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse(res);
}

export async function deleteSchoolCircular(
  id: string
): Promise<{ ok: boolean; circulars: SchoolCircular[] }> {
  const res = await fetch(`/api/circulars/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseApiResponse(res);
}
