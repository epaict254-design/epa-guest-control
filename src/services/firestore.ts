import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  Timestamp,
  runTransaction,
  DocumentSnapshot,
  QueryDocumentSnapshot,
  onSnapshot,
  Unsubscribe,
  Query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type {
  UserProfile,
  Department,
  VisitPurpose,
  ArrivalMode,
  ItemCategory,
  Visitor,
  StaffItemRequest,
  PersonalStaffItem,
  ShiftHandover,
  HandoverNote,
  AuditLog,
  BlacklistEntry,
  Device,
  Settings,
  Notification,
  VisitorReportRow,
  StaffItemReportRow,
  PersonalItemReportRow,
  ReportFilters,
} from '@/types';
import { generateId, getDeviceId } from '@/utils/helpers';

const COLLECTIONS = {
  USERS: 'users',
  DEPARTMENTS: 'departments',
  VISIT_PURPOSES: 'visitPurposes',
  ARRIVAL_MODES: 'arrivalModes',
  ITEM_CATEGORIES: 'itemCategories',
  VISITORS: 'visitors',
  STAFF_ITEM_REQUESTS: 'staffItemRequests',
  PERSONAL_STAFF_ITEMS: 'personalStaffItems',
  SHIFT_HANDOVERS: 'shiftHandovers',
  HANDOVER_NOTES: 'handoverNotes',
  AUDIT_LOGS: 'auditLogs',
  BLACKLIST: 'blacklist',
  DEVICES: 'devices',
  SETTINGS: 'settings',
  NOTIFICATIONS: 'notifications',
} as const;

function toDate(timestamp: Timestamp | Date | string | number | undefined): Date | undefined {
  if (!timestamp) return undefined;
  if (timestamp instanceof Timestamp) return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  return new Date(timestamp);
}

function fromDate(date: Date | undefined): Timestamp | undefined {
  if (!date) return undefined;
  return Timestamp.fromDate(date);
}

function docToVisitor(doc: DocumentSnapshot | QueryDocumentSnapshot): Visitor {
  const data = doc.data()!;
  return {
    id: doc.id,
    fullName: data.fullName,
    phoneNumber: data.phoneNumber,
    idType: data.idType,
    idNumber: data.idNumber,
    idPhotoUrl: data.idPhotoUrl,
    photoUrl: data.photoUrl,
    purposeId: data.purposeId,
    arrivalModeId: data.arrivalModeId,
    vehiclePlate: data.vehiclePlate,
    vehiclePhotoUrl: data.vehiclePhotoUrl,
    groupSize: data.groupSize,
    hostName: data.hostName,
    hostRoom: data.hostRoom,
    hostDepartmentId: data.hostDepartmentId,
    itemsCarriedIn: (data.itemsCarriedIn || []).map((item: Record<string, unknown>) => ({
      ...item,
      returnedAt: toDate(item.returnedAt as Timestamp),
    })),
    status: data.status,
    checkedInBy: data.checkedInBy,
    checkedInAt: toDate(data.checkedInAt)!,
    clearedBy: data.clearedBy,
    clearedAt: toDate(data.clearedAt),
    releasedBy: data.releasedBy,
    releasedAt: toDate(data.releasedAt),
    cancelledBy: data.cancelledBy,
    cancelledAt: toDate(data.cancelledAt),
    cancelReason: data.cancelReason,
    visitNotes: data.visitNotes,
    isResident: data.isResident,
    residentRoom: data.residentRoom,
    deviceId: data.deviceId,
    createdAt: toDate(data.createdAt)!,
    updatedAt: toDate(data.updatedAt)!,
  };
}

function docToStaffItemRequest(doc: DocumentSnapshot | QueryDocumentSnapshot): StaffItemRequest {
  const data = doc.data()!;
  return {
    id: doc.id,
    requesterUid: data.requesterUid,
    requesterName: data.requesterName,
    departmentId: data.departmentId,
    categoryId: data.categoryId,
    itemName: data.itemName,
    description: data.description,
    serialNumber: data.serialNumber,
    quantity: data.quantity,
    photoUrl: data.photoUrl,
    purpose: data.purpose,
    expectedReturnDate: toDate(data.expectedReturnDate),
    status: data.status,
    requestedAt: toDate(data.requestedAt)!,
    authorisedBy: data.authorisedBy,
    authorisedAt: toDate(data.authorisedAt),
    authorisedNote: data.authorisedNote,
    rejectedBy: data.rejectedBy,
    rejectedAt: toDate(data.rejectedAt),
    rejectedReason: data.rejectedReason,
    releasedBy: data.releasedBy,
    releasedAt: toDate(data.releasedAt),
    deviceId: data.deviceId,
    createdAt: toDate(data.createdAt)!,
    updatedAt: toDate(data.updatedAt)!,
  };
}

function docToPersonalStaffItem(doc: DocumentSnapshot | QueryDocumentSnapshot): PersonalStaffItem {
  const data = doc.data()!;
  return {
    id: doc.id,
    staffUid: data.staffUid,
    staffName: data.staffName,
    staffNumber: data.staffNumber,
    departmentId: data.departmentId,
    categoryId: data.categoryId,
    itemName: data.itemName,
    description: data.description,
    serialNumber: data.serialNumber,
    photoUrl: data.photoUrl,
    status: data.status,
    loggedInBy: data.loggedInBy,
    loggedInAt: toDate(data.loggedInAt)!,
    handedBackBy: data.handedBackBy,
    handedBackAt: toDate(data.handedBackAt),
    deviceId: data.deviceId,
    createdAt: toDate(data.createdAt)!,
    updatedAt: toDate(data.updatedAt)!,
  };
}

function docToShiftHandover(doc: DocumentSnapshot | QueryDocumentSnapshot): ShiftHandover {
  const data = doc.data()!;
  return {
    id: doc.id,
    shiftType: data.shiftType,
    outgoingUid: data.outgoingUid,
    outgoingName: data.outgoingName,
    incomingUid: data.incomingUid,
    incomingName: data.incomingName,
    scheduledAt: toDate(data.scheduledAt)!,
    startedAt: toDate(data.startedAt),
    completedAt: toDate(data.completedAt),
    snapshot: {
      ...data.snapshot,
      generatedAt: toDate(data.snapshot.generatedAt)!,
    },
    outgoingNotes: data.outgoingNotes,
    incomingNotes: data.incomingNotes,
    outgoingAcknowledgedAt: toDate(data.outgoingAcknowledgedAt),
    incomingAcknowledgedAt: toDate(data.incomingAcknowledgedAt),
    status: data.status,
    deviceId: data.deviceId,
    createdAt: toDate(data.createdAt)!,
    updatedAt: toDate(data.updatedAt)!,
  };
}

function docToHandoverNote(doc: DocumentSnapshot | QueryDocumentSnapshot): HandoverNote {
  const data = doc.data()!;
  return {
    id: doc.id,
    shiftHandoverId: data.shiftHandoverId,
    authorUid: data.authorUid,
    authorName: data.authorName,
    authorRole: data.authorRole,
    content: data.content,
    isAcknowledged: data.isAcknowledged,
    acknowledgedBy: data.acknowledgedBy,
    acknowledgedAt: toDate(data.acknowledgedAt),
    createdAt: toDate(data.createdAt)!,
  };
}

function docToAuditLog(doc: DocumentSnapshot | QueryDocumentSnapshot): AuditLog {
  const data = doc.data()!;
  return {
    id: doc.id,
    actorUid: data.actorUid,
    actorRole: data.actorRole,
    actorName: data.actorName,
    action: data.action,
    targetCollection: data.targetCollection,
    targetDocId: data.targetDocId,
    beforeSnapshot: data.beforeSnapshot,
    afterSnapshot: data.afterSnapshot,
    timestamp: toDate(data.timestamp)!,
    deviceId: data.deviceId,
    ipAddress: data.ipAddress,
    userAgent: data.userAgent,
  };
}

function docToNotification(doc: DocumentSnapshot | QueryDocumentSnapshot): Notification {
  const data = doc.data()!;
  return {
    id: doc.id,
    type: data.type,
    title: data.title,
    message: data.message,
    targetRoles: data.targetRoles,
    targetUids: data.targetUids,
    visitId: data.visitId,
    itemRequestId: data.itemRequestId,
    shiftHandoverId: data.shiftHandoverId,
    isRead: data.isRead,
    readBy: data.readBy,
    createdAt: toDate(data.createdAt)!,
    expiresAt: toDate(data.expiresAt),
  };
}

export const firestoreService = {
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const docRef = doc(db, COLLECTIONS.USERS, uid);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: snap.id,
      email: data.email,
      displayName: data.displayName,
      role: data.role,
      departmentId: data.departmentId,
      phoneNumber: data.phoneNumber,
      pinHash: data.pinHash,
      isActive: data.isActive,
      createdAt: toDate(data.createdAt)!,
      updatedAt: toDate(data.updatedAt)!,
      lastLoginAt: toDate(data.lastLoginAt),
      deviceIds: data.deviceIds,
    };
  },

  async getUserByPin(pinHash: string): Promise<UserProfile | null> {
    const q = query(collection(db, COLLECTIONS.USERS), where('pinHash', '==', pinHash), where('isActive', '==', true), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return this.getUserProfile(snap.docs[0].id);
  },

  async createUserProfile(profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> & { uid: string }): Promise<void> {
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.USERS, profile.uid), {
      ...profile,
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
  },

  async updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
      ...data,
      updatedAt: fromDate(new Date()),
    });
  },

  async getDepartments(): Promise<Department[]> {
    const q = query(collection(db, COLLECTIONS.DEPARTMENTS), where('isActive', '==', true), orderBy('name'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data()!;
      return {
        id: d.id,
        name: data.name,
        code: data.code,
        description: data.description,
        isActive: data.isActive,
        createdAt: toDate(data.createdAt)!,
        updatedAt: toDate(data.updatedAt)!,
      };
    });
  },

  async getVisitPurposes(): Promise<VisitPurpose[]> {
    const q = query(collection(db, COLLECTIONS.VISIT_PURPOSES), where('isActive', '==', true), orderBy('sortOrder'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data()!;
      return {
        id: d.id,
        name: data.name,
        nameSw: data.nameSw,
        category: data.category,
        requiresHost: data.requiresHost,
        requiresBadge: data.requiresBadge,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
        createdAt: toDate(data.createdAt)!,
        updatedAt: toDate(data.updatedAt)!,
      };
    });
  },

  async getArrivalModes(): Promise<ArrivalMode[]> {
    const q = query(collection(db, COLLECTIONS.ARRIVAL_MODES), where('isActive', '==', true), orderBy('sortOrder'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data()!;
      return {
        id: d.id,
        name: data.name,
        nameSw: data.nameSw,
        category: data.category,
        requiresPlate: data.requiresPlate,
        requiresHeadcount: data.requiresHeadcount,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
        createdAt: toDate(data.createdAt)!,
        updatedAt: toDate(data.updatedAt)!,
      };
    });
  },

  async getItemCategories(): Promise<ItemCategory[]> {
    const q = query(collection(db, COLLECTIONS.ITEM_CATEGORIES), where('isActive', '==', true), orderBy('sortOrder'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data()!;
      return {
        id: d.id,
        name: data.name,
        nameSw: data.nameSw,
        description: data.description,
        requiresSerialNumber: data.requiresSerialNumber,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
        createdAt: toDate(data.createdAt)!,
        updatedAt: toDate(data.updatedAt)!,
      };
    });
  },

  async checkBlacklist(idNumber: string, idType: string): Promise<BlacklistEntry | null> {
    const q = query(
      collection(db, COLLECTIONS.BLACKLIST),
      where('idNumber', '==', idNumber),
      where('idType', '==', idType),
      where('isActive', '==', true),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const data = snap.docs[0].data();
    return { id: snap.docs[0].id, ...data, addedAt: toDate(data.addedAt)!, expiresAt: toDate(data.expiresAt) } as BlacklistEntry;
  },

  async createVisitor(visitor: Omit<Visitor, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.VISITORS, id), {
      ...visitor,
      checkedInAt: fromDate(visitor.checkedInAt),
      clearedAt: fromDate(visitor.clearedAt),
      releasedAt: fromDate(visitor.releasedAt),
      cancelledAt: fromDate(visitor.cancelledAt),
      itemsCarriedIn: visitor.itemsCarriedIn.map((item) => ({
        ...item,
        returnedAt: fromDate(item.returnedAt),
      })),
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
    return id;
  },

  async getVisitor(id: string): Promise<Visitor | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.VISITORS, id));
    if (!snap.exists()) return null;
    return docToVisitor(snap);
  },

  async getVisitors(filters?: { status?: Visitor['status']; limit?: number; startAfter?: DocumentSnapshot }): Promise<Visitor[]> {
    let q: Query = query(collection(db, COLLECTIONS.VISITORS), orderBy('checkedInAt', 'desc'));
    if (filters?.status) {
      q = query(q, where('status', '==', filters.status));
    }
    if (filters?.limit) {
      q = query(q, limit(filters.limit));
    }
    if (filters?.startAfter) {
      q = query(q, startAfter(filters.startAfter));
    }
    const snap = await getDocs(q);
    return snap.docs.map(docToVisitor);
  },

  async getVisitorsByStatus(status: Visitor['status']): Promise<Visitor[]> {
    const q = query(collection(db, COLLECTIONS.VISITORS), where('status', '==', status), orderBy('checkedInAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(docToVisitor);
  },

  async updateVisitor(id: string, data: Partial<Visitor>): Promise<void> {
    const updateData = { ...data, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
    if (data.checkedInAt) updateData.checkedInAt = fromDate(data.checkedInAt);
    if (data.clearedAt) updateData.clearedAt = fromDate(data.clearedAt);
    if (data.releasedAt) updateData.releasedAt = fromDate(data.releasedAt);
    if (data.cancelledAt) updateData.cancelledAt = fromDate(data.cancelledAt);
    if (data.itemsCarriedIn) {
      updateData.itemsCarriedIn = data.itemsCarriedIn.map((item) => ({
        ...item,
        returnedAt: fromDate(item.returnedAt),
      }));
    }
    await updateDoc(doc(db, COLLECTIONS.VISITORS, id), updateData as any);
  },

  async transitionVisitorStatus(
    id: string,
    newStatus: Visitor['status'],
    actorUid: string,
    actorName: string,
    actorRole: string,
    additionalData: Record<string, unknown> = {}
  ): Promise<void> {
    await runTransaction(db, async (transaction) => {
      const visitorRef = doc(db, COLLECTIONS.VISITORS, id);
      const visitorSnap = await transaction.get(visitorRef);
      if (!visitorSnap.exists()) throw new Error('Visitor not found');
      
      const visitor = docToVisitor(visitorSnap);
      const validTransitions: Record<Visitor['status'], Visitor['status'][]> = {
        inside: ['cleared', 'cancelled'],
        cleared: ['inside', 'left'],
        left: [],
        cancelled: [],
      };
      
      if (!validTransitions[visitor.status].includes(newStatus)) {
        throw new Error(`Invalid status transition from ${visitor.status} to ${newStatus}`);
      }

      const updateData = { status: newStatus, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
      if (newStatus === 'cleared') {
        updateData.clearedBy = actorUid;
        updateData.clearedAt = fromDate(new Date());
      } else if (newStatus === 'left') {
        updateData.releasedBy = actorUid;
        updateData.releasedAt = fromDate(new Date());
      } else if (newStatus === 'cancelled') {
        updateData.cancelledBy = actorUid;
        updateData.cancelledAt = fromDate(new Date());
      } else if (newStatus === 'inside' && visitor.status === 'cleared') {
        updateData.clearedBy = null;
        updateData.clearedAt = null;
      }
      
      Object.assign(updateData, additionalData);
      transaction.update(visitorRef, updateData as any);

      const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
      transaction.set(auditRef, {
        actorUid,
        actorRole,
        actorName,
        action: `visitor_${newStatus}`,
        targetCollection: COLLECTIONS.VISITORS,
        targetDocId: id,
        beforeSnapshot: { status: visitor.status },
        afterSnapshot: { status: newStatus, ...additionalData },
        timestamp: fromDate(new Date()),
        deviceId: getDeviceId(),
      });
    });
  },

  async createStaffItemRequest(request: Omit<StaffItemRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.STAFF_ITEM_REQUESTS, id), {
      ...request,
      requestedAt: fromDate(request.requestedAt),
      expectedReturnDate: fromDate(request.expectedReturnDate),
      authorisedAt: fromDate(request.authorisedAt),
      rejectedAt: fromDate(request.rejectedAt),
      releasedAt: fromDate(request.releasedAt),
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
    return id;
  },

  async getStaffItemRequest(id: string): Promise<StaffItemRequest | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.STAFF_ITEM_REQUESTS, id));
    if (!snap.exists()) return null;
    return docToStaffItemRequest(snap);
  },

  async getStaffItemRequests(filters?: { status?: StaffItemRequest['status']; departmentId?: string; requesterUid?: string }): Promise<StaffItemRequest[]> {
    let q: Query = query(collection(db, COLLECTIONS.STAFF_ITEM_REQUESTS), orderBy('requestedAt', 'desc'));
    if (filters?.status) q = query(q, where('status', '==', filters.status));
    if (filters?.departmentId) q = query(q, where('departmentId', '==', filters.departmentId));
    if (filters?.requesterUid) q = query(q, where('requesterUid', '==', filters.requesterUid));
    const snap = await getDocs(q);
    return snap.docs.map(docToStaffItemRequest);
  },

  async updateStaffItemRequest(id: string, data: Partial<StaffItemRequest>): Promise<void> {
    const updateData = { ...data, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
    if (data.requestedAt) updateData.requestedAt = fromDate(data.requestedAt);
    if (data.expectedReturnDate) updateData.expectedReturnDate = fromDate(data.expectedReturnDate);
    if (data.authorisedAt) updateData.authorisedAt = fromDate(data.authorisedAt);
    if (data.rejectedAt) updateData.rejectedAt = fromDate(data.rejectedAt);
    if (data.releasedAt) updateData.releasedAt = fromDate(data.releasedAt);
    await updateDoc(doc(db, COLLECTIONS.STAFF_ITEM_REQUESTS, id), updateData as any);
  },

  async transitionStaffItemStatus(
    id: string,
    newStatus: StaffItemRequest['status'],
    actorUid: string,
    actorName: string,
    actorRole: string,
    additionalData: Record<string, unknown> = {}
  ): Promise<void> {
    await runTransaction(db, async (transaction) => {
      const requestRef = doc(db, COLLECTIONS.STAFF_ITEM_REQUESTS, id);
      const requestSnap = await transaction.get(requestRef);
      if (!requestSnap.exists()) throw new Error('Staff item request not found');
      
      const request = docToStaffItemRequest(requestSnap);
      const validTransitions: Record<StaffItemRequest['status'], StaffItemRequest['status'][]> = {
        pending: ['authorised', 'rejected'],
        authorised: ['released'],
        rejected: [],
        released: [],
      };
      
      if (!validTransitions[request.status].includes(newStatus)) {
        throw new Error(`Invalid status transition from ${request.status} to ${newStatus}`);
      }

      if (newStatus === 'authorised' && request.requesterUid === actorUid) {
        throw new Error('Cannot authorise your own request');
      }

      const updateData = { status: newStatus, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
      if (newStatus === 'authorised') {
        updateData.authorisedBy = actorUid;
        updateData.authorisedAt = fromDate(new Date());
      } else if (newStatus === 'rejected') {
        updateData.rejectedBy = actorUid;
        updateData.rejectedAt = fromDate(new Date());
      } else if (newStatus === 'released') {
        updateData.releasedBy = actorUid;
        updateData.releasedAt = fromDate(new Date());
      }
      
      Object.assign(updateData, additionalData);
      transaction.update(requestRef, updateData as any);

      const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
      transaction.set(auditRef, {
        actorUid,
        actorRole,
        actorName,
        action: `staff_item_${newStatus}`,
        targetCollection: COLLECTIONS.STAFF_ITEM_REQUESTS,
        targetDocId: id,
        beforeSnapshot: { status: request.status },
        afterSnapshot: { status: newStatus, ...additionalData },
        timestamp: fromDate(new Date()),
        deviceId: getDeviceId(),
      });
    });
  },

  async createPersonalStaffItem(item: Omit<PersonalStaffItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.PERSONAL_STAFF_ITEMS, id), {
      ...item,
      loggedInAt: fromDate(item.loggedInAt),
      handedBackAt: fromDate(item.handedBackAt),
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
    return id;
  },

  async getPersonalStaffItems(filters?: { status?: PersonalStaffItem['status']; staffUid?: string }): Promise<PersonalStaffItem[]> {
    let q: Query = query(collection(db, COLLECTIONS.PERSONAL_STAFF_ITEMS), orderBy('loggedInAt', 'desc'));
    if (filters?.status) q = query(q, where('status', '==', filters.status));
    if (filters?.staffUid) q = query(q, where('staffUid', '==', filters.staffUid));
    const snap = await getDocs(q);
    return snap.docs.map(docToPersonalStaffItem);
  },

  async updatePersonalStaffItem(id: string, data: Partial<PersonalStaffItem>): Promise<void> {
    const updateData = { ...data, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
    if (data.loggedInAt) updateData.loggedInAt = fromDate(data.loggedInAt);
    if (data.handedBackAt) updateData.handedBackAt = fromDate(data.handedBackAt);
    await updateDoc(doc(db, COLLECTIONS.PERSONAL_STAFF_ITEMS, id), updateData as any);
  },

  async transitionPersonalItemStatus(
    id: string,
    newStatus: PersonalStaffItem['status'],
    actorUid: string,
    actorName: string,
    actorRole: string
  ): Promise<void> {
    await runTransaction(db, async (transaction) => {
      const itemRef = doc(db, COLLECTIONS.PERSONAL_STAFF_ITEMS, id);
      const itemSnap = await transaction.get(itemRef);
      if (!itemSnap.exists()) throw new Error('Personal staff item not found');
      
      const item = docToPersonalStaffItem(itemSnap);
      if (item.status !== 'in_custody' || newStatus !== 'handed_back') {
        throw new Error('Invalid status transition');
      }

      const updateData = { status: newStatus, handedBackBy: actorUid, handedBackAt: fromDate(new Date()), updatedAt: fromDate(new Date()) };
      transaction.update(itemRef, updateData);

      const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
      transaction.set(auditRef, {
        actorUid,
        actorRole,
        actorName,
        action: `personal_item_${newStatus}`,
        targetCollection: COLLECTIONS.PERSONAL_STAFF_ITEMS,
        targetDocId: id,
        beforeSnapshot: { status: item.status },
        afterSnapshot: { status: newStatus },
        timestamp: fromDate(new Date()),
        deviceId: getDeviceId(),
      });
    });
  },

  async createShiftHandover(handover: Omit<ShiftHandover, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.SHIFT_HANDOVERS, id), {
      ...handover,
      scheduledAt: fromDate(handover.scheduledAt),
      startedAt: fromDate(handover.startedAt),
      completedAt: fromDate(handover.completedAt),
      snapshot: { ...handover.snapshot, generatedAt: fromDate(handover.snapshot.generatedAt) },
      outgoingAcknowledgedAt: fromDate(handover.outgoingAcknowledgedAt),
      incomingAcknowledgedAt: fromDate(handover.incomingAcknowledgedAt),
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
    return id;
  },

  async getShiftHandover(id: string): Promise<ShiftHandover | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.SHIFT_HANDOVERS, id));
    if (!snap.exists()) return null;
    return docToShiftHandover(snap);
  },

  async getActiveShiftHandover(shiftType: ShiftHandover['shiftType']): Promise<ShiftHandover | null> {
    const q = query(
      collection(db, COLLECTIONS.SHIFT_HANDOVERS),
      where('shiftType', '==', shiftType),
      where('status', 'in', ['pending', 'in_progress']),
      orderBy('scheduledAt', 'desc'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return docToShiftHandover(snap.docs[0]);
  },

  async getShiftHandovers(shiftType: ShiftHandover['shiftType'], limitCount = 20): Promise<ShiftHandover[]> {
    const q = query(
      collection(db, COLLECTIONS.SHIFT_HANDOVERS),
      where('shiftType', '==', shiftType),
      orderBy('scheduledAt', 'desc'),
      limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map(docToShiftHandover);
  },

  async updateShiftHandover(id: string, data: Partial<ShiftHandover>): Promise<void> {
    const updateData = { ...data, updatedAt: fromDate(new Date()) } as Record<string, unknown>;
    if (data.scheduledAt) updateData.scheduledAt = fromDate(data.scheduledAt);
    if (data.startedAt) updateData.startedAt = fromDate(data.startedAt);
    if (data.completedAt) updateData.completedAt = fromDate(data.completedAt);
    if (data.snapshot) updateData.snapshot = { ...data.snapshot, generatedAt: fromDate(data.snapshot.generatedAt) };
    if (data.outgoingAcknowledgedAt) updateData.outgoingAcknowledgedAt = fromDate(data.outgoingAcknowledgedAt);
    if (data.incomingAcknowledgedAt) updateData.incomingAcknowledgedAt = fromDate(data.incomingAcknowledgedAt);
    await updateDoc(doc(db, COLLECTIONS.SHIFT_HANDOVERS, id), updateData as any);
  },

  async createHandoverNote(note: Omit<HandoverNote, 'id' | 'createdAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.HANDOVER_NOTES, id), {
      ...note,
      acknowledgedAt: fromDate(note.acknowledgedAt),
      createdAt: fromDate(now),
    });
    return id;
  },

  async getHandoverNotes(shiftHandoverId: string): Promise<HandoverNote[]> {
    const q = query(collection(db, COLLECTIONS.HANDOVER_NOTES), where('shiftHandoverId', '==', shiftHandoverId), orderBy('createdAt', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(docToHandoverNote);
  },

  async acknowledgeHandoverNote(id: string, actorUid: string): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.HANDOVER_NOTES, id), {
      isAcknowledged: true,
      acknowledgedBy: actorUid,
      acknowledgedAt: fromDate(new Date()),
    });
  },

  async createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
    const id = generateId();
    await setDoc(doc(db, COLLECTIONS.AUDIT_LOGS, id), {
      ...log,
      timestamp: fromDate(new Date()),
    });
  },

  async getAuditLogs(filters?: { actorUid?: string; targetCollection?: string; limit?: number }): Promise<AuditLog[]> {
    let q: Query = query(collection(db, COLLECTIONS.AUDIT_LOGS), orderBy('timestamp', 'desc'));
    if (filters?.actorUid) q = query(q, where('actorUid', '==', filters.actorUid));
    if (filters?.targetCollection) q = query(q, where('targetCollection', '==', filters.targetCollection));
    if (filters?.limit) q = query(q, limit(filters.limit));
    const snap = await getDocs(q);
    return snap.docs.map(docToAuditLog);
  },

  async createNotification(notification: Omit<Notification, 'id' | 'createdAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.NOTIFICATIONS, id), {
      ...notification,
      createdAt: fromDate(now),
      expiresAt: fromDate(notification.expiresAt),
    });
    return id;
  },

  async getNotifications(targetUid: string, _targetRoles: string[], limitCount = 50): Promise<Notification[]> {
    const q = query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      where('targetUids', 'array-contains', targetUid),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map(docToNotification);
  },

  async markNotificationRead(id: string, uid: string): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, id), {
      isRead: true,
      readBy: { [uid]: true },
    });
  },

  async getSettings(): Promise<Settings | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'global'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { id: 'global', ...data, updatedAt: toDate(data.updatedAt)! } as Settings;
  },

  async updateSettings(data: Partial<Settings>): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.SETTINGS, 'global'), {
      ...data,
      updatedAt: fromDate(new Date()),
    });
  },

  subscribeToVisitors(callback: (visitors: Visitor[]) => void, status?: Visitor['status']): Unsubscribe {
    let q: Query = query(collection(db, COLLECTIONS.VISITORS), orderBy('checkedInAt', 'desc'));
    if (status) q = query(q, where('status', '==', status));
    return onSnapshot(q, (snap) => callback(snap.docs.map(docToVisitor)));
  },

  subscribeToStaffItemRequests(callback: (requests: StaffItemRequest[]) => void, status?: StaffItemRequest['status']): Unsubscribe {
    let q: Query = query(collection(db, COLLECTIONS.STAFF_ITEM_REQUESTS), orderBy('requestedAt', 'desc'));
    if (status) q = query(q, where('status', '==', status));
    return onSnapshot(q, (snap) => callback(snap.docs.map(docToStaffItemRequest)));
  },

  subscribeToPersonalStaffItems(callback: (items: PersonalStaffItem[]) => void, status?: PersonalStaffItem['status']): Unsubscribe {
    let q: Query = query(collection(db, COLLECTIONS.PERSONAL_STAFF_ITEMS), orderBy('loggedInAt', 'desc'));
    if (status) q = query(q, where('status', '==', status));
    return onSnapshot(q, (snap) => callback(snap.docs.map(docToPersonalStaffItem)));
  },

  subscribeToShiftHandovers(callback: (handovers: ShiftHandover[]) => void, shiftType: ShiftHandover['shiftType']): Unsubscribe {
    const q = query(collection(db, COLLECTIONS.SHIFT_HANDOVERS), where('shiftType', '==', shiftType), orderBy('scheduledAt', 'desc'), limit(5));
    return onSnapshot(q, (snap) => callback(snap.docs.map(docToShiftHandover)));
  },

  async generateVisitorReport(filters: ReportFilters): Promise<VisitorReportRow[]> {
    let q: Query = query(
      collection(db, COLLECTIONS.VISITORS),
      where('checkedInAt', '>=', fromDate(filters.dateFrom)!),
      where('checkedInAt', '<=', fromDate(filters.dateTo)!),
      orderBy('checkedInAt', 'desc')
    );
    if (filters.status) q = query(q, where('status', '==', filters.status));
    if (filters.purposeId) q = query(q, where('purposeId', '==', filters.purposeId));
    if (filters.arrivalModeId) q = query(q, where('arrivalModeId', '==', filters.arrivalModeId));
    
    const snap = await getDocs(q);
    const purposes = await this.getVisitPurposes();
    const arrivalModes = await this.getArrivalModes();
    const users = await this.getAllUsers();
    
    return snap.docs.map((doc) => {
      const v = docToVisitor(doc);
      const purpose = purposes.find((p) => p.id === v.purposeId);
      const arrivalMode = arrivalModes.find((a) => a.id === v.arrivalModeId);
      const checkedInBy = users.find((u) => u.uid === v.checkedInBy);
      const clearedBy = v.clearedBy ? users.find((u) => u.uid === v.clearedBy) : null;
      const releasedBy = v.releasedBy ? users.find((u) => u.uid === v.releasedBy) : null;
      
      return {
        id: v.id,
        fullName: v.fullName,
        phoneNumber: v.phoneNumber,
        idNumber: v.idNumber,
        purpose: purpose?.name || v.purposeId,
        arrivalMode: arrivalMode?.name || v.arrivalModeId,
        vehiclePlate: v.vehiclePlate,
        groupSize: v.groupSize,
        hostName: v.hostName,
        status: v.status,
        checkedInAt: v.checkedInAt,
        clearedAt: v.clearedAt,
        releasedAt: v.releasedAt,
        checkedInBy: checkedInBy?.displayName || v.checkedInBy,
        clearedBy: clearedBy?.displayName || v.clearedBy,
        releasedBy: releasedBy?.displayName || v.releasedBy,
        visitNotes: v.visitNotes,
      };
    });
  },

  async generateStaffItemReport(filters: ReportFilters): Promise<StaffItemReportRow[]> {
    let q: Query = query(
      collection(db, COLLECTIONS.STAFF_ITEM_REQUESTS),
      where('requestedAt', '>=', fromDate(filters.dateFrom)!),
      where('requestedAt', '<=', fromDate(filters.dateTo)!),
      orderBy('requestedAt', 'desc')
    );
    if (filters.status) q = query(q, where('status', '==', filters.status));
    if (filters.departmentId) q = query(q, where('departmentId', '==', filters.departmentId));
    if (filters.staffUid) q = query(q, where('requesterUid', '==', filters.staffUid));
    
    const snap = await getDocs(q);
    const departments = await this.getDepartments();
    const categories = await this.getItemCategories();
    const users = await this.getAllUsers();
    
    return snap.docs.map((doc) => {
      const r = docToStaffItemRequest(doc);
      const dept = departments.find((d) => d.id === r.departmentId);
      const cat = categories.find((c) => c.id === r.categoryId);
      const authBy = r.authorisedBy ? users.find((u) => u.uid === r.authorisedBy) : null;
      const relBy = r.releasedBy ? users.find((u) => u.uid === r.releasedBy) : null;
      
      return {
        id: r.id,
        itemName: r.itemName,
        requesterName: r.requesterName,
        department: dept?.name || r.departmentId,
        category: cat?.name || r.categoryId,
        status: r.status,
        requestedAt: r.requestedAt,
        authorisedAt: r.authorisedAt,
        releasedAt: r.releasedAt,
        authorisedBy: authBy?.displayName || r.authorisedBy,
        releasedBy: relBy?.displayName || r.releasedBy,
      };
    });
  },

  async generatePersonalItemReport(filters: ReportFilters): Promise<PersonalItemReportRow[]> {
    let q: Query = query(
      collection(db, COLLECTIONS.PERSONAL_STAFF_ITEMS),
      where('loggedInAt', '>=', fromDate(filters.dateFrom)!),
      where('loggedInAt', '<=', fromDate(filters.dateTo)!),
      orderBy('loggedInAt', 'desc')
    );
    if (filters.status) q = query(q, where('status', '==', filters.status));
    if (filters.staffUid) q = query(q, where('staffUid', '==', filters.staffUid));
    
    const snap = await getDocs(q);
    const departments = await this.getDepartments();
    const users = await this.getAllUsers();
    
    return snap.docs.map((doc) => {
      const i = docToPersonalStaffItem(doc);
      const dept = departments.find((d) => d.id === i.departmentId);
      const loggedBy = users.find((u) => u.uid === i.loggedInBy);
      const handedBy = i.handedBackBy ? users.find((u) => u.uid === i.handedBackBy) : null;
      
      return {
        id: i.id,
        itemName: i.itemName,
        staffName: i.staffName,
        staffNumber: i.staffNumber,
        department: dept?.name || i.departmentId,
        loggedInAt: i.loggedInAt,
        handedBackAt: i.handedBackAt,
        loggedInBy: loggedBy?.displayName || i.loggedInBy,
        handedBackBy: handedBy?.displayName || i.handedBackBy,
      };
    });
  },

  async getAllUsers(): Promise<UserProfile[]> {
    const snap = await getDocs(collection(db, COLLECTIONS.USERS));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        departmentId: data.departmentId,
        phoneNumber: data.phoneNumber,
        pinHash: data.pinHash,
        isActive: data.isActive,
        createdAt: toDate(data.createdAt)!,
        updatedAt: toDate(data.updatedAt)!,
        lastLoginAt: toDate(data.lastLoginAt),
        deviceIds: data.deviceIds,
      };
    });
  },

  async getDevice(deviceId: string): Promise<Device | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.DEVICES, deviceId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { id: snap.id, ...data, createdAt: toDate(data.createdAt)!, updatedAt: toDate(data.updatedAt)!, lastSeenAt: toDate(data.lastSeenAt) } as Device;
  },

  async registerDevice(device: Omit<Device, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = generateId();
    const now = new Date();
    await setDoc(doc(db, COLLECTIONS.DEVICES, id), {
      ...device,
      createdAt: fromDate(now),
      updatedAt: fromDate(now),
    });
    return id;
  },

  async updateDevice(deviceId: string, data: Partial<Device>): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.DEVICES, deviceId), {
      ...data,
      updatedAt: fromDate(new Date()),
    });
  },
};

export default firestoreService;