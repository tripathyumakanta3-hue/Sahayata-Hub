import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type AlertChannel = 'SMS' | 'WHATSAPP';
export type AlertTriggerType =
  | 'ATTENDANCE_LOW'
  | 'ACADEMIC_RISK'
  | 'HOMEWORK_MISSING'
  | 'COMBINED_RISK'
  | 'MANUAL';
export type AlertDeliveryStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'SUPPRESSED';
export type AlertDispatchMethod = 'CLOUD_GATEWAY' | 'DEVICE_HANDOFF' | 'MANUAL_LOG';

export interface AlertSenderIdentity {
  schoolName: string;
  senderName: string;
  senderRole: string;
  senderTag: string; // e.g., SAHAYATA-GHS
  replyPhone: string;
  defaultChannel: AlertChannel;
  autoQueueOnRisk: boolean;
  requireManualApproval: boolean;
}

export interface StudentParentContact {
  parentName?: string;
  parentPhone: string;
}

export interface ParentAlertLogRecord {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  classId: string;
  classLabel: string;
  recipientPhone: string;
  channel: AlertChannel;
  senderName: string;
  senderTag: string;
  schoolName: string;
  triggerType: AlertTriggerType;
  message: string;
  status: AlertDeliveryStatus;
  dispatchMethod: AlertDispatchMethod;
  providerMessageId: string;
  scheduledFor: string; // ISO or ''
  sentAt: string; // ISO or ''
  deliveredAt: string; // ISO or ''
  wasManuallyOverridden: boolean;
  manualOverrideNote: string;
  updatedAt: string;
}

const STORAGE_KEY_SENDER_IDENTITY = 'sahayata_hub_alert_sender_identity_v1';
const STORAGE_KEY_PARENT_CONTACTS = 'sahayata_hub_student_parent_contacts_v1';
const STORAGE_KEY_PARENT_ALERT_LOGS = 'sahayata_hub_parent_alert_logs_v1';

export const DEFAULT_SENDER_IDENTITY: AlertSenderIdentity = {
  schoolName: 'Govt. High School (Sahayata Hub)',
  senderName: 'Class Teacher',
  senderRole: 'Class Teacher / Academic Coordinator',
  senderTag: 'SAHAYATA-EDU',
  replyPhone: '',
  defaultChannel: 'WHATSAPP',
  autoQueueOnRisk: true,
  requireManualApproval: true,
};

export function loadAlertSenderIdentity(): AlertSenderIdentity {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SENDER_IDENTITY);
    if (!raw) return DEFAULT_SENDER_IDENTITY;
    const parsed = JSON.parse(raw) as Partial<AlertSenderIdentity>;
    return {
      ...DEFAULT_SENDER_IDENTITY,
      ...parsed,
    };
  } catch {
    return DEFAULT_SENDER_IDENTITY;
  }
}

export function saveAlertSenderIdentity(identity: AlertSenderIdentity): void {
  try {
    localStorage.setItem(STORAGE_KEY_SENDER_IDENTITY, JSON.stringify(identity));
  } catch {
    // Ignore quota overflow
  }
}

export function loadStudentParentContacts(): Record<string, StudentParentContact> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PARENT_CONTACTS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StudentParentContact>)
      : {};
  } catch {
    return {};
  }
}

export function saveStudentParentContacts(map: Record<string, StudentParentContact>): void {
  try {
    localStorage.setItem(STORAGE_KEY_PARENT_CONTACTS, JSON.stringify(map));
  } catch {
    // Ignore quota overflow
  }
}

export function loadLocalParentAlertLogs(): ParentAlertLogRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PARENT_ALERT_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ParentAlertLogRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalParentAlertLogs(logs: ParentAlertLogRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PARENT_ALERT_LOGS, JSON.stringify(logs.slice(0, 250)));
  } catch {
    // Ignore quota overflow
  }
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Strip single leading zero on 11-digit Indian mobile numbers (e.g. 09437011001 -> +919437011001)
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return `+${digits.slice(0, 15)}`;
}

export function isValidPhoneNumber(raw: string): boolean {
  const cleaned = normalizeIndianPhone(raw);
  return /^\+[0-9]{10,15}$/.test(cleaned);
}

/**
 * Stamps clear Sender Identification onto every outgoing SMS / WhatsApp alert.
 */
export function formatAlertMessageWithSender(
  body: string,
  sender: AlertSenderIdentity
): string {
  const header = `[${sender.senderTag || 'SAHAYATA-EDU'} · ${sender.schoolName}]`;
  const footer = `— Sent by ${sender.senderName} (${sender.senderRole})${
    sender.replyPhone ? ` | Contact: ${sender.replyPhone}` : ''
  }`;
  const trimmed = body.trim();
  if (trimmed.includes(header)) return trimmed;
  return `${header}\n${trimmed}\n${footer}`;
}

export function buildWhatsAppHandoffUrl(phone: string, text: string): string {
  const digits = normalizeIndianPhone(phone).replace(/\D/g, '');
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function formatWhatsAppDisplayRecipient(phone: string): string {
  const digits = normalizeIndianPhone(phone).replace(/\D/g, '');
  return digits ? `wa.me/${digits}` : '';
}

export function buildSmsHandoffUrl(phone: string, text: string): string {
  const normalized = normalizeIndianPhone(phone);
  return `sms:${encodeURIComponent(normalized)}?body=${encodeURIComponent(text)}`;
}

/**
 * Invokes an external deep link (such as https://wa.me/... or sms:...) via a
 * standard anchor element click without using window.open.
 */
export function launchExternalDeepLink(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export interface GatewayStatusInfo {
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  provider: string;
}

export async function fetchAlertGatewayStatus(): Promise<GatewayStatusInfo> {
  try {
    const resp = await fetch('/api/teacher/alerts/status');
    if (!resp.ok) {
      return { smsConfigured: false, whatsappConfigured: false, provider: 'Device SMS/WhatsApp' };
    }
    return (await resp.json()) as GatewayStatusInfo;
  } catch {
    return { smsConfigured: false, whatsappConfigured: false, provider: 'Device SMS/WhatsApp' };
  }
}

export interface AlertDispatchResponse {
  dispatchedVia: AlertDispatchMethod;
  status: AlertDeliveryStatus;
  providerMessageId: string;
  sentAt: string;
  detail: string;
}

export async function dispatchParentAlertToBackend(params: {
  recipientPhone: string;
  channel: AlertChannel;
  message: string;
  senderName: string;
  senderTag: string;
  schoolName: string;
}): Promise<AlertDispatchResponse> {
  const resp = await fetch('/api/teacher/alerts/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || 'Failed to dispatch alert.');
  }
  return data as AlertDispatchResponse;
}

/* ============================================================================
 * FIRESTORE REAL-TIME SYNC: /teachers/{teacherId}/parentAlertLogs/{alertId}
 * ========================================================================== */

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

export function subscribeTeacherParentAlertLogs(
  teacherId: string,
  onLogs: (logs: ParentAlertLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/parentAlertLogs`;
  const q = query(collection(db, path), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const logs: ParentAlertLogRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentId: String(data.studentId || ''),
            studentName: String(data.studentName || ''),
            rollNumber: String(data.rollNumber || ''),
            classId: String(data.classId || ''),
            classLabel: String(data.classLabel || ''),
            recipientPhone: String(data.recipientPhone || ''),
            channel: (data.channel as AlertChannel) || 'WHATSAPP',
            senderName: String(data.senderName || ''),
            senderTag: String(data.senderTag || ''),
            schoolName: String(data.schoolName || ''),
            triggerType: (data.triggerType as AlertTriggerType) || 'COMBINED_RISK',
            message: String(data.message || ''),
            status: (data.status as AlertDeliveryStatus) || 'DRAFT',
            dispatchMethod: (data.dispatchMethod as AlertDispatchMethod) || 'DEVICE_HANDOFF',
            providerMessageId: String(data.providerMessageId || ''),
            scheduledFor: String(data.scheduledFor || ''),
            sentAt: String(data.sentAt || ''),
            deliveredAt: String(data.deliveredAt || ''),
            wasManuallyOverridden: Boolean(data.wasManuallyOverridden),
            manualOverrideNote: String(data.manualOverrideNote || ''),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onLogs(logs);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function upsertParentAlertLogToFirestore(
  teacherId: string,
  record: ParentAlertLogRecord
): Promise<void> {
  const safeId = sanitizeId(record.id, 'alert');
  const path = `teachers/${teacherId}/parentAlertLogs/${safeId}`;
  try {
    const ref = doc(db, 'teachers', teacherId, 'parentAlertLogs', safeId);
    const existing = await getDoc(ref);

    if (existing.exists()) {
      await updateDoc(ref, {
        recipientPhone: record.recipientPhone.slice(0, 24),
        channel: record.channel,
        senderName: record.senderName.slice(0, 100),
        senderTag: record.senderTag.slice(0, 40),
        schoolName: record.schoolName.slice(0, 120),
        message: record.message.slice(0, 1400),
        status: record.status,
        dispatchMethod: record.dispatchMethod,
        providerMessageId: record.providerMessageId.slice(0, 120),
        scheduledFor: record.scheduledFor.slice(0, 40),
        sentAt: record.sentAt.slice(0, 40),
        deliveredAt: record.deliveredAt.slice(0, 40),
        wasManuallyOverridden: Boolean(record.wasManuallyOverridden),
        manualOverrideNote: record.manualOverrideNote.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        studentId: record.studentId.slice(0, 120),
        studentName: record.studentName.slice(0, 120),
        rollNumber: record.rollNumber.slice(0, 20),
        classId: record.classId.slice(0, 120),
        classLabel: record.classLabel.slice(0, 80),
        recipientPhone: record.recipientPhone.slice(0, 24),
        channel: record.channel,
        senderName: record.senderName.slice(0, 100),
        senderTag: record.senderTag.slice(0, 40),
        schoolName: record.schoolName.slice(0, 120),
        triggerType: record.triggerType,
        message: record.message.slice(0, 1400),
        status: record.status,
        dispatchMethod: record.dispatchMethod,
        providerMessageId: record.providerMessageId.slice(0, 120),
        scheduledFor: record.scheduledFor.slice(0, 40),
        sentAt: record.sentAt.slice(0, 40),
        deliveredAt: record.deliveredAt.slice(0, 40),
        wasManuallyOverridden: Boolean(record.wasManuallyOverridden),
        manualOverrideNote: record.manualOverrideNote.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteParentAlertLogFromFirestore(
  teacherId: string,
  alertId: string
): Promise<void> {
  const path = `teachers/${teacherId}/parentAlertLogs/${alertId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'parentAlertLogs', alertId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
