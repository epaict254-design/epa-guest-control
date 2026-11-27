export type UserRole = 'gate_officer' | 'receptionist' | 'supervisor' | 'manager' | 'ict_admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId?: string;
  phoneNumber?: string;
  pinHash?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
  deviceIds?: string[];
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VisitPurpose {
  id: string;
  name: string;
  nameSw?: string;
  category: 'guest' | 'business' | 'delivery' | 'service' | 'staff' | 'other';
  requiresHost: boolean;
  requiresBadge: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface ArrivalMode {
  id: string;
  name: string;
  nameSw?: string;
  category: 'walk' | 'vehicle' | 'bus' | 'lorry' | 'motorcycle' | 'bicycle';
  requiresPlate: boolean;
  requiresHeadcount: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface ItemCategory {
  id: string;
  name: string;
  nameSw?: string;
  description?: string;
  requiresSerialNumber: boolean;
  isActive: boolean;
  sortOrder: number;
}

export type VisitStatus = 'inside' | 'cleared' | 'left' | 'cancelled';

export interface Visitor {
  id: string;
  fullName: string;
  phoneNumber?: string;
  idType?: 'national_id' | 'passport' | 'driving_license' | 'work_permit' | 'other';
  idNumber?: string;
  idPhotoUrl?: string;
  photoUrl?: string;
  purposeId: string;
  arrivalModeId: string;
  vehiclePlate?: string;
  vehiclePhotoUrl?: string;
  groupSize?: number;
  hostName?: string;
  hostRoom?: string;
  hostDepartmentId?: string;
  itemsCarriedIn: CarriedItem[];
  status: VisitStatus;
  checkedInBy: string;
  checkedInAt: Date;
  clearedBy?: string;
  clearedAt?: Date;
  releasedBy?: string;
  releasedAt?: Date;
  cancelledBy?: string;
  cancelledAt?: Date;
  cancelReason?: string;
  visitNotes?: string;
  isResident: boolean;
  residentRoom?: string;
  deviceId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CarriedItem {
  id: string;
  categoryId: string;
  description: string;
  serialNumber?: string;
  quantity: number;
  photoUrl?: string;
  isReturned: boolean;
  returnedAt?: Date;
  returnedBy?: string;
}

export interface StaffItemRequest {
  id: string;
  requesterUid: string;
  requesterName: string;
  departmentId: string;
  categoryId: string;
  itemName: string;
  description: string;
  serialNumber?: string;
  quantity: number;
  photoUrl?: string;
  purpose: string;
  expectedReturnDate?: Date;
  status: 'pending' | 'authorised' | 'rejected' | 'released';
  requestedAt: Date;
  authorisedBy?: string;
  authorisedAt?: Date;
  authorisedNote?: string;
  rejectedBy?: string;
  rejectedAt?: Date;
  rejectedReason?: string;
  releasedBy?: string;
  releasedAt?: Date;
  deviceId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PersonalStaffItem {
  id: string;
  staffUid: string;
  staffName: string;
  staffNumber: string;
  departmentId: string;
  categoryId: string;
  itemName: string;
  description: string;
  serialNumber?: string;
  photoUrl?: string;
  status: 'in_custody' | 'handed_back';
  loggedInBy: string;
  loggedInAt: Date;
  handedBackBy?: string;
  handedBackAt?: Date;
  deviceId: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ShiftType = 'reception' | 'gate';

export interface ShiftHandover {
  id: string;
  shiftType: ShiftType;
  outgoingUid: string;
  outgoingName: string;
  incomingUid?: string;
  incomingName?: string;
  scheduledAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  snapshot: ShiftSnapshot;
  outgoingNotes?: string;
  incomingNotes?: string;
  outgoingAcknowledgedAt?: Date;
  incomingAcknowledgedAt?: Date;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  deviceId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShiftSnapshot {
  visitsInside: number;
  visitsCleared: number;
  pendingStaffItems: number;
  personalItemsInCustody: number;
  blacklistedVisitors: number;
  activeAlerts: string[];
  generatedAt: Date;
}

export interface HandoverNote {
  id: string;
  shiftHandoverId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  content: string;
  isAcknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  createdAt: Date;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  targetCollection: string;
  targetDocId: string;
  beforeSnapshot?: Record<string, unknown>;
  afterSnapshot?: Record<string, unknown>;
  timestamp: Date;
  deviceId: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface BlacklistEntry {
  id: string;
  fullName: string;
  idNumber?: string;
  idType?: string;
  phoneNumber?: string;
  reason: string;
  addedBy: string;
  addedAt: Date;
  expiresAt?: Date;
  isActive: boolean;
}

export interface Device {
  id: string;
  name: string;
  type: 'tablet' | 'desktop' | 'mobile' | 'kiosk';
  location: 'main_gate' | 'reception' | 'back_office' | 'other';
  assignedRole?: UserRole;
  isActive: boolean;
  lastSeenAt?: Date;
  fcmToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Settings {
  id: 'global';
  hotelName: string;
  hotelNameSw: string;
  timezone: string;
  receptionShiftTime: string;
  gateShiftTime: string;
  preShiftReminderMinutes: number;
  visitorRetentionDays: number;
  staffItemRetentionDays: number;
  auditLogRetentionDays: number;
  enablePinQuickSwitch: boolean;
  pinIdleTimeoutMinutes: number;
  maxGroupSizeForBus: number;
  requiredChecklistItems: string[];
  privacyNoticeEn: string;
  privacyNoticeSw: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface Notification {
  id: string;
  type: 'arrival' | 'clearance' | 'handover' | 'shift_reminder' | 'item_request' | 'item_authorised' | 'item_rejected' | 'alert';
  title: string;
  message: string;
  targetRoles: UserRole[];
  targetUids?: string[];
  visitId?: string;
  itemRequestId?: string;
  shiftHandoverId?: string;
  isRead: boolean;
  readBy?: string[];
  createdAt: Date;
  expiresAt?: Date;
}

export interface ReportFilters {
  dateFrom: Date;
  dateTo: Date;
  status?: VisitStatus;
  purposeId?: string;
  arrivalModeId?: string;
  departmentId?: string;
  staffUid?: string;
}

export interface VisitorReportRow {
  id: string;
  fullName: string;
  phoneNumber?: string;
  idNumber?: string;
  purpose: string;
  arrivalMode: string;
  vehiclePlate?: string;
  groupSize?: number;
  hostName?: string;
  status: VisitStatus;
  checkedInAt: Date;
  clearedAt?: Date;
  releasedAt?: Date;
  checkedInBy: string;
  clearedBy?: string;
  releasedBy?: string;
  visitNotes?: string;
}

export interface StaffItemReportRow {
  id: string;
  itemName: string;
  requesterName: string;
  department: string;
  category: string;
  status: string;
  requestedAt: Date;
  authorisedAt?: Date;
  releasedAt?: Date;
  authorisedBy?: string;
  releasedBy?: string;
}

export interface PersonalItemReportRow {
  id: string;
  itemName: string;
  staffName: string;
  staffNumber: string;
  department: string;
  loggedInAt: Date;
  handedBackAt?: Date;
  loggedInBy: string;
  handedBackBy?: string;
}