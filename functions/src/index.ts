import * as functions from 'firebase-functions/v1';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto-js';
import type { CallableContext } from 'firebase-functions/v1/https';

admin.initializeApp();

const db = admin.firestore();
const auth = admin.auth();

const COLLECTIONS = {
  USERS: 'users',
  VISITORS: 'visitors',
  STAFF_ITEM_REQUESTS: 'staffItemRequests',
  PERSONAL_STAFF_ITEMS: 'personalStaffItems',
  SHIFT_HANDOVERS: 'shiftHandovers',
  HANDOVER_NOTES: 'handoverNotes',
  AUDIT_LOGS: 'auditLogs',
  SETTINGS: 'settings',
  NOTIFICATIONS: 'notifications',
  DEVICES: 'devices',
} as const;

function hashPin(pin: string): string {
  return crypto.SHA256(pin).toString(crypto.enc.Hex);
}

function verifyPinHash(inputPin: string, storedHash: string): boolean {
  return hashPin(inputPin) === storedHash;
}

function getDeviceId(context: CallableContext): string {
  const header = context.rawRequest.headers['x-device-id'];
  return (Array.isArray(header) ? header[0] : header) || `unknown-${Date.now()}`;
}

export const verifyPin = functions.https.onCall(async (data: { pin: string }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { pin } = data;
  if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
    throw new functions.https.HttpsError('invalid-argument', 'PIN must be 4 digits');
  }

  const userDoc = await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).get();
  if (!userDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'User profile not found');
  }

  const userData = userDoc.data()!;
  if (!userData.pinHash) {
    throw new functions.https.HttpsError('failed-precondition', 'PIN not set for this user');
  }

  if (!verifyPinHash(pin, userData.pinHash)) {
    await logAudit(context.auth.uid, 'pin_verify_failed', COLLECTIONS.USERS, context.auth.uid, 
      { success: false }, { success: false }, getDeviceId(context));
    throw new functions.https.HttpsError('permission-denied', 'Invalid PIN');
  }

  await logAudit(context.auth.uid, 'pin_verify_success', COLLECTIONS.USERS, context.auth.uid,
    { success: false }, { success: true }, getDeviceId(context));

  return { success: true, user: { uid: userDoc.id, ...userData } };
});

export const setPin = functions.https.onCall(async (data: { pin: string }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { pin } = data;
  if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
    throw new functions.https.HttpsError('invalid-argument', 'PIN must be 4 digits');
  }

  const pinHash = hashPin(pin);
  await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).update({
    pinHash,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await logAudit(context.auth.uid, 'pin_set', COLLECTIONS.USERS, context.auth.uid,
    { pinHash: null }, { pinHash: '***' }, getDeviceId(context));

  return { success: true };
});

export const clearPin = functions.https.onCall(async (data: {}, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).update({
    pinHash: admin.firestore.FieldValue.delete(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await logAudit(context.auth.uid, 'pin_cleared', COLLECTIONS.USERS, context.auth.uid,
    { pinHash: '***' }, { pinHash: null }, getDeviceId(context));

  return { success: true };
});

export const createShiftHandover = functions.pubsub
  .schedule('0 15 * * *')
  .timeZone('Africa/Nairobi')
  .onRun(async () => {
    await createScheduledHandover('reception');
  });

export const createGateShiftHandover = functions.pubsub
  .schedule('30 17 * * *')
  .timeZone('Africa/Nairobi')
  .onRun(async () => {
    await createScheduledHandover('gate');
  });

async function createScheduledHandover(shiftType: 'reception' | 'gate') {
  const now = admin.firestore.Timestamp.now();
  const settingsDoc = await db.collection(COLLECTIONS.SETTINGS).doc('global').get();
  const settings = settingsDoc.data() || {};
  
  const snapshot = await generateShiftSnapshot(shiftType);
  
  const handoverRef = db.collection(COLLECTIONS.SHIFT_HANDOVERS).doc();
  await handoverRef.set({
    shiftType,
    outgoingUid: null,
    outgoingName: 'System',
    incomingUid: null,
    incomingName: null,
    scheduledAt: now,
    startedAt: null,
    completedAt: null,
    snapshot,
    outgoingNotes: null,
    incomingNotes: null,
    outgoingAcknowledgedAt: null,
    incomingAcknowledgedAt: null,
    status: 'pending',
    deviceId: 'system-scheduler',
    createdAt: now,
    updatedAt: now,
  });

  await sendShiftReminderNotifications(shiftType, handoverRef.id);
  
  console.log(`Created ${shiftType} shift handover: ${handoverRef.id}`);
}

async function generateShiftSnapshot(shiftType: 'reception' | 'gate') {
  const now = admin.firestore.Timestamp.now();
  
  const visitorsInside = await db.collection(COLLECTIONS.VISITORS)
    .where('status', '==', 'inside')
    .count()
    .get();
    
  const visitorsCleared = await db.collection(COLLECTIONS.VISITORS)
    .where('status', '==', 'cleared')
    .count()
    .get();
    
  const pendingStaffItems = await db.collection(COLLECTIONS.STAFF_ITEM_REQUESTS)
    .where('status', '==', 'pending')
    .count()
    .get();
    
  const authorisedStaffItems = await db.collection(COLLECTIONS.STAFF_ITEM_REQUESTS)
    .where('status', '==', 'authorised')
    .count()
    .get();
    
  const personalItemsInCustody = await db.collection(COLLECTIONS.PERSONAL_STAFF_ITEMS)
    .where('status', '==', 'in_custody')
    .count()
    .get();

  const blacklistCount = await db.collection('blacklist')
    .where('isActive', '==', true)
    .count()
    .get();

  return {
    visitsInside: visitorsInside.data().count,
    visitsCleared: visitorsCleared.data().count,
    pendingStaffItems: pendingStaffItems.data().count,
    authorisedStaffItems: authorisedStaffItems.data().count,
    personalItemsInCustody: personalItemsInCustody.data().count,
    blacklistedVisitors: blacklistCount.data().count,
    activeAlerts: [],
    generatedAt: now,
  };
}

async function sendShiftReminderNotifications(shiftType: 'reception' | 'gate', handoverId: string) {
  const targetRole = shiftType === 'reception' ? 'receptionist' : 'gate_officer';
  
  const usersSnapshot = await db.collection(COLLECTIONS.USERS)
    .where('role', '==', targetRole)
    .where('isActive', '==', true)
    .get();

  const batch = db.batch();
  const now = admin.firestore.Timestamp.now();
  const expiresAt = admin.firestore.Timestamp.fromMillis(now.toMillis() + 2 * 60 * 60 * 1000);

  usersSnapshot.docs.forEach((doc) => {
    const notificationRef = db.collection(COLLECTIONS.NOTIFICATIONS).doc();
    batch.set(notificationRef, {
      type: 'shift_reminder',
      title: `${shiftType === 'reception' ? 'Reception' : 'Gate'} Shift Handover`,
      message: `Shift handover scheduled. Please prepare for handover.`,
      targetRoles: [targetRole],
      targetUids: [doc.id],
      shiftHandoverId: handoverId,
      isRead: false,
      readBy: [],
      createdAt: now,
      expiresAt,
    });
  });

  await batch.commit();
}

export const startShiftHandover = functions.https.onCall(async (data: { handoverId: string }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { handoverId } = data;
  const handoverRef = db.collection(COLLECTIONS.SHIFT_HANDOVERS).doc(handoverId);
  const handoverDoc = await handoverRef.get();

  if (!handoverDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Handover not found');
  }

  const handover = handoverDoc.data()!;
  const userRole = context.auth.token.role;
  
  const isCorrectRole = (handover.shiftType === 'gate' && userRole === 'gate_officer') ||
    (handover.shiftType === 'reception' && userRole === 'receptionist');

  if (!isCorrectRole && userRole !== 'manager' && userRole !== 'ict_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Not authorized for this shift type');
  }

  if (handover.status !== 'pending') {
    throw new functions.https.HttpsError('failed-precondition', 'Handover already started or completed');
  }

  const userDoc = await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).get();
  const userData = userDoc.data()!;

  await handoverRef.update({
    status: 'in_progress',
    startedAt: admin.firestore.FieldValue.serverTimestamp(),
    outgoingUid: context.auth.uid,
    outgoingName: userData.displayName,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await logAudit(context.auth.uid, 'handover_started', COLLECTIONS.SHIFT_HANDOVERS, handoverId,
    { status: 'pending' }, { status: 'in_progress', outgoingUid: context.auth.uid }, getDeviceId(context));

  return { success: true };
});

export const completeShiftHandover = functions.https.onCall(async (data: { handoverId: string }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { handoverId } = data;
  const handoverRef = db.collection(COLLECTIONS.SHIFT_HANDOVERS).doc(handoverId);
  const handoverDoc = await handoverRef.get();

  if (!handoverDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Handover not found');
  }

  const handover = handoverDoc.data()!;
  const userRole = context.auth.token.role;
  
  const isIncomingRole = (handover.shiftType === 'gate' && userRole === 'gate_officer') ||
    (handover.shiftType === 'reception' && userRole === 'receptionist');

  if (!isIncomingRole && userRole !== 'manager' && userRole !== 'ict_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Not authorized to complete this handover');
  }

  if (handover.status !== 'in_progress') {
    throw new functions.https.HttpsError('failed-precondition', 'Handover not in progress');
  }

  if (!handover.incomingAcknowledgedAt) {
    throw new functions.https.HttpsError('failed-precondition', 'Incoming staff must acknowledge before completion');
  }

  const userDoc = await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).get();
  const userData = userDoc.data()!;

  await handoverRef.update({
    status: 'completed',
    completedAt: admin.firestore.FieldValue.serverTimestamp(),
    incomingUid: context.auth.uid,
    incomingName: userData.displayName,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await logAudit(context.auth.uid, 'handover_completed', COLLECTIONS.SHIFT_HANDOVERS, handoverId,
    { status: 'in_progress' }, { status: 'completed', incomingUid: context.auth.uid }, getDeviceId(context));

  return { success: true };
});

export const acknowledgeHandover = functions.https.onCall(async (data: { handoverId: string; isIncoming: boolean }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { handoverId, isIncoming } = data;
  const handoverRef = db.collection(COLLECTIONS.SHIFT_HANDOVERS).doc(handoverId);
  const handoverDoc = await handoverRef.get();

  if (!handoverDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Handover not found');
  }

  const handover = handoverDoc.data()!;
  const userRole = context.auth.token.role;
  
  const isCorrectRole = (handover.shiftType === 'gate' && userRole === 'gate_officer') ||
    (handover.shiftType === 'reception' && userRole === 'receptionist');

  if (!isCorrectRole) {
    throw new functions.https.HttpsError('permission-denied', 'Not authorized for this shift type');
  }

  const updateData: Record<string, unknown> = {
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (isIncoming) {
    updateData.incomingAcknowledgedAt = admin.firestore.FieldValue.serverTimestamp();
  } else {
    updateData.outgoingAcknowledgedAt = admin.firestore.FieldValue.serverTimestamp();
  }

  await handoverRef.update(updateData);

  await logAudit(context.auth.uid, 'handover_acknowledged', COLLECTIONS.SHIFT_HANDOVERS, handoverId,
    { incomingAcknowledgedAt: handover.incomingAcknowledgedAt, outgoingAcknowledgedAt: handover.outgoingAcknowledgedAt },
    { incomingAcknowledgedAt: isIncoming ? 'acknowledged' : handover.incomingAcknowledgedAt, outgoingAcknowledgedAt: !isIncoming ? 'acknowledged' : handover.outgoingAcknowledgedAt }, getDeviceId(context));

  return { success: true };
});

export const addHandoverNote = functions.https.onCall(async (data: { handoverId: string; content: string }, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { handoverId, content } = data;
  if (!content || content.trim().length === 0) {
    throw new functions.https.HttpsError('invalid-argument', 'Note content required');
  }

  const handoverRef = db.collection(COLLECTIONS.SHIFT_HANDOVERS).doc(handoverId);
  const handoverDoc = await handoverRef.get();

  if (!handoverDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Handover not found');
  }

  const handover = handoverDoc.data()!;
  const userRole = context.auth.token.role;
  
  const isCorrectRole = (handover.shiftType === 'gate' && userRole === 'gate_officer') ||
    (handover.shiftType === 'reception' && userRole === 'receptionist');

  if (!isCorrectRole && userRole !== 'manager' && userRole !== 'ict_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Not authorized for this shift type');
  }

  const userDoc = await db.collection(COLLECTIONS.USERS).doc(context.auth.uid).get();
  const userData = userDoc.data()!;

  const noteRef = db.collection(COLLECTIONS.HANDOVER_NOTES).doc();
  await noteRef.set({
    shiftHandoverId: handoverId,
    authorUid: context.auth.uid,
    authorName: userData.displayName,
    authorRole: userRole,
    content: content.trim(),
    isAcknowledged: false,
    acknowledgedBy: null,
    acknowledgedAt: null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await logAudit(context.auth.uid, 'handover_note_added', COLLECTIONS.HANDOVER_NOTES, noteRef.id,
    null, { content: content.trim(), shiftHandoverId: handoverId }, getDeviceId(context));

  return { success: true, noteId: noteRef.id };
});

export const overrideVisitorStatus = functions.https.onCall(async (data: { 
  visitorId: string; 
  newStatus: 'inside' | 'cleared' | 'left' | 'cancelled';
  reason: string;
}, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const userRole = context.auth.token.role;
  if (userRole !== 'manager' && userRole !== 'ict_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Only managers can override');
  }

  const { visitorId, newStatus, reason } = data;
  if (!reason || reason.trim().length < 10) {
    throw new functions.https.HttpsError('invalid-argument', 'Override reason must be at least 10 characters');
  }

  const visitorRef = db.collection(COLLECTIONS.VISITORS).doc(visitorId);
  const visitorDoc = await visitorRef.get();

  if (!visitorDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Visitor not found');
  }

  const visitor = visitorDoc.data()!;
  const oldStatus = visitor.status;

  const validOverrides: Record<string, string[]> = {
    inside: ['cleared', 'cancelled'],
    cleared: ['inside', 'left'],
    left: [],
    cancelled: [],
  };

  if (!validOverrides[oldStatus]?.includes(newStatus)) {
    throw new functions.https.HttpsError('failed-precondition', `Cannot override from ${oldStatus} to ${newStatus}`);
  }

  const updateData: Record<string, unknown> = {
    status: newStatus,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (newStatus === 'cleared') {
    updateData.clearedBy = context.auth.uid;
    updateData.clearedAt = admin.firestore.FieldValue.serverTimestamp();
  } else if (newStatus === 'left') {
    updateData.releasedBy = context.auth.uid;
    updateData.releasedAt = admin.firestore.FieldValue.serverTimestamp();
  } else if (newStatus === 'cancelled') {
    updateData.cancelledBy = context.auth.uid;
    updateData.cancelledAt = admin.firestore.FieldValue.serverTimestamp();
    updateData.cancelReason = `MANAGER OVERRIDE: ${reason.trim()}`;
  } else if (newStatus === 'inside' && oldStatus === 'cleared') {
    updateData.clearedBy = null;
    updateData.clearedAt = null;
  }

  await visitorRef.update(updateData);

  await logAudit(context.auth.uid, `visitor_override_${newStatus}`, COLLECTIONS.VISITORS, visitorId,
    { status: oldStatus }, { status: newStatus, overrideReason: reason.trim() }, getDeviceId(context));

  return { success: true };
});

export const overrideStaffItemStatus = functions.https.onCall(async (data: {
  requestId: string;
  newStatus: 'authorised' | 'rejected' | 'released';
  reason: string;
}, context: CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const userRole = context.auth.token.role;
  if (userRole !== 'manager' && userRole !== 'ict_admin') {
    throw new functions.https.HttpsError('permission-denied', 'Only managers can override');
  }

  const { requestId, newStatus, reason } = data;
  if (!reason || reason.trim().length < 10) {
    throw new functions.https.HttpsError('invalid-argument', 'Override reason must be at least 10 characters');
  }

  const requestRef = db.collection(COLLECTIONS.STAFF_ITEM_REQUESTS).doc(requestId);
  const requestDoc = await requestRef.get();

  if (!requestDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'Staff item request not found');
  }

  const request = requestDoc.data()!;
  const oldStatus = request.status;

  const validOverrides: Record<string, string[]> = {
    pending: ['authorised', 'rejected'],
    authorised: ['released', 'rejected'],
    rejected: ['authorised'],
    released: [],
  };

  if (!validOverrides[oldStatus]?.includes(newStatus)) {
    throw new functions.https.HttpsError('failed-precondition', `Cannot override from ${oldStatus} to ${newStatus}`);
  }

  const updateData: Record<string, unknown> = {
    status: newStatus,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (newStatus === 'authorised') {
    updateData.authorisedBy = context.auth.uid;
    updateData.authorisedAt = admin.firestore.FieldValue.serverTimestamp();
    updateData.authorisedNote = `MANAGER OVERRIDE: ${reason.trim()}`;
  } else if (newStatus === 'rejected') {
    updateData.rejectedBy = context.auth.uid;
    updateData.rejectedAt = admin.firestore.FieldValue.serverTimestamp();
    updateData.rejectedReason = `MANAGER OVERRIDE: ${reason.trim()}`;
  } else if (newStatus === 'released') {
    updateData.releasedBy = context.auth.uid;
    updateData.releasedAt = admin.firestore.FieldValue.serverTimestamp();
  }

  await requestRef.update(updateData);

  await logAudit(context.auth.uid, `staff_item_override_${newStatus}`, COLLECTIONS.STAFF_ITEM_REQUESTS, requestId,
    { status: oldStatus }, { status: newStatus, overrideReason: reason.trim() }, getDeviceId(context));

  return { success: true };
});

export const cleanupOldData = functions.pubsub
  .schedule('0 3 * * *')
  .timeZone('Africa/Nairobi')
  .onRun(async () => {
    const settingsDoc = await db.collection(COLLECTIONS.SETTINGS).doc('global').get();
    const settings = settingsDoc.data() || {};
    
    const visitorRetentionDays = settings.visitorRetentionDays || 365;
    const staffItemRetentionDays = settings.staffItemRetentionDays || 730;
    const auditLogRetentionDays = settings.auditLogRetentionDays || 2555;

    const visitorCutoff = admin.firestore.Timestamp.fromMillis(Date.now() - visitorRetentionDays * 24 * 60 * 60 * 1000);
    const staffItemCutoff = admin.firestore.Timestamp.fromMillis(Date.now() - staffItemRetentionDays * 24 * 60 * 60 * 1000);
    const auditLogCutoff = admin.firestore.Timestamp.fromMillis(Date.now() - auditLogRetentionDays * 24 * 60 * 60 * 1000);

    await deleteOldDocuments(COLLECTIONS.VISITORS, 'checkedInAt', visitorCutoff, ['left', 'cancelled']);
    await deleteOldDocuments(COLLECTIONS.STAFF_ITEM_REQUESTS, 'requestedAt', staffItemCutoff, ['released', 'rejected']);
    await deleteOldDocuments(COLLECTIONS.PERSONAL_STAFF_ITEMS, 'loggedInAt', staffItemCutoff, ['handed_back']);
    await deleteOldDocuments(COLLECTIONS.AUDIT_LOGS, 'timestamp', auditLogCutoff, null);

    console.log('Cleanup completed');
  });

async function deleteOldDocuments(collection: string, dateField: string, cutoff: admin.firestore.Timestamp, allowedStatuses: string[] | null) {
  let query = db.collection(collection).where(dateField, '<', cutoff).limit(500);
  
  if (allowedStatuses) {
    query = query.where('status', 'in', allowedStatuses);
  }

  const snapshot = await query.get();
  if (snapshot.empty) return;

  const batch = db.batch();
  snapshot.docs.forEach((doc) => {
    batch.delete(doc.ref);
  });
  
  await batch.commit();
  console.log(`Deleted ${snapshot.size} documents from ${collection}`);
}

async function logAudit(
  actorUid: string,
  action: string,
  targetCollection: string,
  targetDocId: string,
  beforeSnapshot: Record<string, unknown> | null,
  afterSnapshot: Record<string, unknown> | null,
  deviceId: string
) {
  await db.collection(COLLECTIONS.AUDIT_LOGS).add({
    actorUid,
    actorRole: 'system',
    actorName: 'System Function',
    action,
    targetCollection,
    targetDocId,
    beforeSnapshot,
    afterSnapshot,
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
    deviceId,
  });
}