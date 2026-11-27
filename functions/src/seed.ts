import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as crypto from 'crypto-js';

const serviceAccount = require('./service-account.json');

if (getApps().length === 0) {
  initializeApp({
    credential: cert(serviceAccount),
  });
}

const db = getFirestore();

const COLLECTIONS = {
  USERS: 'users',
  DEPARTMENTS: 'departments',
  VISIT_PURPOSES: 'visitPurposes',
  ARRIVAL_MODES: 'arrivalModes',
  ITEM_CATEGORIES: 'itemCategories',
  SETTINGS: 'settings',
  BLACKLIST: 'blacklist',
} as const;

function hashPin(pin: string): string {
  return crypto.SHA256(pin).toString(crypto.enc.Hex);
}

async function seed() {
  console.log('Starting seed...');
  const batch = db.batch();
  const now = new Date();

  // Departments
  const departments = [
    { id: 'dept-front-office', name: 'Front Office', code: 'FO', description: 'Reception and guest services', isActive: true },
    { id: 'dept-housekeeping', name: 'Housekeeping', code: 'HK', description: 'Room cleaning and maintenance', isActive: true },
    { id: 'dept-fnb', name: 'Food & Beverage', code: 'FNB', description: 'Restaurant, bar, and catering', isActive: true },
    { id: 'dept-maintenance', name: 'Maintenance', code: 'MT', description: 'Engineering and repairs', isActive: true },
    { id: 'dept-security', name: 'Security', code: 'SEC', description: 'Gate and perimeter security', isActive: true },
    { id: 'dept-spa', name: 'Spa & Wellness', code: 'SPA', description: 'Spa treatments and wellness', isActive: true },
    { id: 'dept-admin', name: 'Administration', code: 'ADM', description: 'Management and back office', isActive: true },
    { id: 'dept-hr', name: 'Human Resources', code: 'HR', description: 'Personnel and training', isActive: true },
    { id: 'dept-finance', name: 'Finance', code: 'FIN', description: 'Accounting and finance', isActive: true },
    { id: 'dept-it', name: 'ICT', code: 'ICT', description: 'Information technology', isActive: true },
  ];

  departments.forEach((dept) => {
    batch.set(db.collection(COLLECTIONS.DEPARTMENTS).doc(dept.id), {
      ...dept,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Visit Purposes
  const visitPurposes = [
    { id: 'purpose-stay', name: 'Hotel Stay', nameSw: 'Kulala Hoteli', category: 'guest', requiresHost: false, requiresBadge: true, isActive: true, sortOrder: 1 },
    { id: 'purpose-meeting', name: 'Business Meeting', nameSw: 'Mkutano wa Biashara', category: 'business', requiresHost: true, requiresBadge: true, isActive: true, sortOrder: 2 },
    { id: 'purpose-conference', name: 'Conference/Event', nameSw: 'Mkutano/Mkutano', category: 'business', requiresHost: true, requiresBadge: true, isActive: true, sortOrder: 3 },
    { id: 'purpose-delivery', name: 'Delivery', nameSw: 'Utoaji', category: 'delivery', requiresHost: false, requiresBadge: false, isActive: true, sortOrder: 4 },
    { id: 'purpose-service', name: 'Service/Repair', nameSw: 'Huduma/Urekebisho', category: 'service', requiresHost: true, requiresBadge: true, isActive: true, sortOrder: 5 },
    { id: 'purpose-staff', name: 'Staff Reporting', nameSw: 'Wafanyakazi', category: 'staff', requiresHost: false, requiresBadge: false, isActive: true, sortOrder: 6 },
    { id: 'purpose-spa', name: 'Spa Appointment', nameSw: 'Miadi ya Spa', category: 'guest', requiresHost: false, requiresBadge: true, isActive: true, sortOrder: 7 },
    { id: 'purpose-dining', name: 'Restaurant/Bar', nameSw: 'Mgahawa/Ba', category: 'guest', requiresHost: false, requiresBadge: true, isActive: true, sortOrder: 8 },
    { id: 'purpose-visitor', name: 'Visiting Guest', nameSw: 'Mgeni Anayetembelea', category: 'guest', requiresHost: true, requiresBadge: true, isActive: true, sortOrder: 9 },
    { id: 'purpose-other', name: 'Other', nameSw: 'Nyingine', category: 'other', requiresHost: true, requiresBadge: true, isActive: true, sortOrder: 10 },
  ];

  visitPurposes.forEach((purpose) => {
    batch.set(db.collection(COLLECTIONS.VISIT_PURPOSES).doc(purpose.id), {
      ...purpose,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Arrival Modes
  const arrivalModes = [
    { id: 'mode-walk', name: 'Walk-in', nameSw: 'Kuja kwa Mguu', category: 'walk', requiresPlate: false, requiresHeadcount: false, isActive: true, sortOrder: 1 },
    { id: 'mode-car', name: 'Private Car', nameSw: 'Gari Binafsi', category: 'vehicle', requiresPlate: true, requiresHeadcount: false, isActive: true, sortOrder: 2 },
    { id: 'mode-taxi', name: 'Taxi/Ride-hail', nameSw: 'Teksi/Uber/Bolt', category: 'vehicle', requiresPlate: true, requiresHeadcount: false, isActive: true, sortOrder: 3 },
    { id: 'mode-bus', name: 'Tour Bus', nameSw: 'Basi la Utalii', category: 'bus', requiresPlate: true, requiresHeadcount: true, isActive: true, sortOrder: 4 },
    { id: 'mode-lorry', name: 'Delivery Lorry', nameSw: 'Lori ya Utoaji', category: 'lorry', requiresPlate: true, requiresHeadcount: true, isActive: true, sortOrder: 5 },
    { id: 'mode-motorcycle', name: 'Motorcycle', nameSw: 'Pikipiki', category: 'motorcycle', requiresPlate: true, requiresHeadcount: false, isActive: true, sortOrder: 6 },
    { id: 'mode-bicycle', name: 'Bicycle', nameSw: 'Baiskeli', category: 'bicycle', requiresPlate: false, requiresHeadcount: false, isActive: true, sortOrder: 7 },
  ];

  arrivalModes.forEach((mode) => {
    batch.set(db.collection(COLLECTIONS.ARRIVAL_MODES).doc(mode.id), {
      ...mode,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Item Categories
  const itemCategories = [
    { id: 'cat-electronics', name: 'Electronics', nameSw: 'Elektroniki', description: 'Laptops, phones, tablets, cameras', requiresSerialNumber: true, isActive: true, sortOrder: 1 },
    { id: 'cat-tools', name: 'Tools & Equipment', nameSw: 'Vifaa na Zana', description: 'Hand tools, power tools, testing equipment', requiresSerialNumber: true, isActive: true, sortOrder: 2 },
    { id: 'cat-documents', name: 'Documents', nameSw: 'Hati', description: 'Files, contracts, certificates, IDs', requiresSerialNumber: false, isActive: true, sortOrder: 3 },
    { id: 'cat-keys', name: 'Keys & Access Cards', nameSw: 'Vifunguo na Kadi', description: 'Room keys, master keys, access cards', requiresSerialNumber: true, isActive: true, sortOrder: 4 },
    { id: 'cat-uniforms', name: 'Uniforms & PPE', nameSw: 'Nguo za Kazi na Kinga', description: 'Work uniforms, safety gear, PPE', requiresSerialNumber: false, isActive: true, sortOrder: 5 },
    { id: 'cat-medical', name: 'Medical Supplies', nameSw: 'Vifaa vya Tiba', description: 'First aid, medications, medical equipment', requiresSerialNumber: false, isActive: true, sortOrder: 6 },
    { id: 'cat-cleaning', name: 'Cleaning Supplies', nameSw: 'Vifaa vya Usafi', description: 'Chemicals, equipment, consumables', requiresSerialNumber: false, isActive: true, sortOrder: 7 },
    { id: 'cat-luggage', name: 'Luggage & Bags', nameSw: 'Mizigo na Mifuko', description: 'Guest luggage, staff bags', requiresSerialNumber: false, isActive: true, sortOrder: 8 },
    { id: 'cat-other', name: 'Other', nameSw: 'Nyingine', description: 'Miscellaneous items', requiresSerialNumber: false, isActive: true, sortOrder: 9 },
  ];

  itemCategories.forEach((cat) => {
    batch.set(db.collection(COLLECTIONS.ITEM_CATEGORIES).doc(cat.id), {
      ...cat,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Settings
  batch.set(db.collection(COLLECTIONS.SETTINGS).doc('global'), {
    hotelName: 'Epashikino Resort & Spa',
    hotelNameSw: 'Epashikino Resort & Spa',
    timezone: 'Africa/Nairobi',
    receptionShiftTime: '15:00',
    gateShiftTime: '17:30',
    preShiftReminderMinutes: 30,
    visitorRetentionDays: 365,
    staffItemRetentionDays: 730,
    auditLogRetentionDays: 2555,
    enablePinQuickSwitch: true,
    pinIdleTimeoutMinutes: 15,
    maxGroupSizeForBus: 60,
    requiredChecklistItems: ['items_returned', 'badge_returned', 'plate_check'],
    privacyNoticeEn: 'Your personal data is collected for security and operational purposes at Epashikino Resort & Spa. Data is stored securely and retained per Kenya Data Protection Act (2019). You have the right to access, correct, or request deletion of your data. Contact our Data Protection Officer for inquiries.',
    privacyNoticeSw: 'Data yako ya kibinafsi inakusanywa kwa ajili ya usalama na shughuli za Epashikino Resort & Spa. Data inahifadhiwa kwa usalama na kuhifadhiwa kulingana na Sera ya Ulinzi wa Data ya Kenya (2019). Una haki ya kupata, kurekebisha, au kuomba kufutwa kwa data yako. Wasiliana na Afisa Ulinzi wa Data kwa maswali.',
    updatedAt: now,
    updatedBy: 'system-seed',
  });

  // Blacklist (empty initially)
  // User provisioning is managed separately through Supabase.

  await batch.commit();
  console.log('Seed data committed');

}

seed().catch(console.error);