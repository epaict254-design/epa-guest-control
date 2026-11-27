import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { firestoreService } from '@/services/firestore';
import type { Visitor, StaffItemRequest, PersonalStaffItem, ShiftHandover, HandoverNote, AuditLog } from '@/types';
import { generateId, getDeviceId } from '@/utils/helpers';

interface OfflineQueueDB extends DBSchema {
  pendingWrites: {
    key: string;
    value: {
      id: string;
      collection: string;
      operation: 'create' | 'update' | 'delete' | 'transition';
      data: Record<string, unknown>;
      timestamp: number;
      retries: number;
      deviceId: string;
    };
    indexes: { 'by-timestamp': number; 'by-collection': string };
  };
  cachedVisitors: {
    key: string;
    value: Visitor;
    indexes: { 'by-status': string; 'by-checkedInAt': number };
  };
  cachedStaffItems: {
    key: string;
    value: StaffItemRequest;
    indexes: { 'by-status': string; 'by-requestedAt': number };
  };
  cachedPersonalItems: {
    key: string;
    value: PersonalStaffItem;
    indexes: { 'by-status': string; 'by-loggedInAt': number };
  };
  cachedHandovers: {
    key: string;
    value: ShiftHandover;
    indexes: { 'by-shiftType': string; 'by-scheduledAt': number };
  };
  cachedNotes: {
    key: string;
    value: HandoverNote;
    indexes: { 'by-handoverId': string };
  };
  settings: {
    key: string;
    value: { key: string; value: unknown };
  };
}

let dbInstance: IDBPDatabase<OfflineQueueDB> | null = null;

async function getDB(): Promise<IDBPDatabase<OfflineQueueDB>> {
  if (dbInstance) return dbInstance;
  
  dbInstance = await openDB<OfflineQueueDB>('epa-gate-reception-offline', 1, {
    upgrade(db) {
      const writesStore = db.createObjectStore('pendingWrites', { keyPath: 'id' });
      writesStore.createIndex('by-timestamp', 'timestamp');
      writesStore.createIndex('by-collection', 'collection');
      
      const visitorsStore = db.createObjectStore('cachedVisitors', { keyPath: 'id' });
      visitorsStore.createIndex('by-status', 'status');
      visitorsStore.createIndex('by-checkedInAt', 'checkedInAt');
      
      const staffItemsStore = db.createObjectStore('cachedStaffItems', { keyPath: 'id' });
      staffItemsStore.createIndex('by-status', 'status');
      staffItemsStore.createIndex('by-requestedAt', 'requestedAt');
      
      const personalItemsStore = db.createObjectStore('cachedPersonalItems', { keyPath: 'id' });
      personalItemsStore.createIndex('by-status', 'status');
      personalItemsStore.createIndex('by-loggedInAt', 'loggedInAt');
      
      const handoversStore = db.createObjectStore('cachedHandovers', { keyPath: 'id' });
      handoversStore.createIndex('by-shiftType', 'shiftType');
      handoversStore.createIndex('by-scheduledAt', 'scheduledAt');
      
      const notesStore = db.createObjectStore('cachedNotes', { keyPath: 'id' });
      notesStore.createIndex('by-handoverId', 'shiftHandoverId');
      
      db.createObjectStore('settings', { keyPath: 'key' });
    },
  });
  
  return dbInstance;
}

export async function queueWrite(
  collection: string,
  operation: 'create' | 'update' | 'delete' | 'transition',
  data: Record<string, unknown>
): Promise<string> {
  const db = await getDB();
  const id = generateId();
  await db.add('pendingWrites', {
    id,
    collection,
    operation,
    data,
    timestamp: Date.now(),
    retries: 0,
    deviceId: getDeviceId(),
  });
  return id;
}

export async function getPendingWrites(): Promise<Array<{
  id: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'transition';
  data: Record<string, unknown>;
  timestamp: number;
  retries: number;
  deviceId: string;
}>> {
  const db = await getDB();
  return db.getAllFromIndex('pendingWrites', 'by-timestamp');
}

export async function removePendingWrite(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('pendingWrites', id);
}

export async function incrementRetry(id: string): Promise<void> {
  const db = await getDB();
  const write = await db.get('pendingWrites', id);
  if (write) {
    write.retries += 1;
    await db.put('pendingWrites', write);
  }
}

export async function cacheVisitors(visitors: Visitor[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('cachedVisitors', 'readwrite');
  await Promise.all(visitors.map((v) => tx.store.put(v)));
  await tx.done;
}

export async function getCachedVisitors(status?: Visitor['status']): Promise<Visitor[]> {
  const db = await getDB();
  if (status) {
    return db.getAllFromIndex('cachedVisitors', 'by-status', status);
  }
  return db.getAll('cachedVisitors');
}

export async function cacheStaffItems(items: StaffItemRequest[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('cachedStaffItems', 'readwrite');
  await Promise.all(items.map((i) => tx.store.put(i)));
  await tx.done;
}

export async function getCachedStaffItems(status?: StaffItemRequest['status']): Promise<StaffItemRequest[]> {
  const db = await getDB();
  if (status) {
    return db.getAllFromIndex('cachedStaffItems', 'by-status', status);
  }
  return db.getAll('cachedStaffItems');
}

export async function cachePersonalItems(items: PersonalStaffItem[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('cachedPersonalItems', 'readwrite');
  await Promise.all(items.map((i) => tx.store.put(i)));
  await tx.done;
}

export async function getCachedPersonalItems(status?: PersonalStaffItem['status']): Promise<PersonalStaffItem[]> {
  const db = await getDB();
  if (status) {
    return db.getAllFromIndex('cachedPersonalItems', 'by-status', status);
  }
  return db.getAll('cachedPersonalItems');
}

export async function cacheHandovers(handovers: ShiftHandover[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('cachedHandovers', 'readwrite');
  await Promise.all(handovers.map((h) => tx.store.put(h)));
  await tx.done;
}

export async function getCachedHandovers(shiftType: ShiftHandover['shiftType']): Promise<ShiftHandover[]> {
  const db = await getDB();
  return db.getAllFromIndex('cachedHandovers', 'by-shiftType', shiftType);
}

export async function cacheNotes(notes: HandoverNote[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('cachedNotes', 'readwrite');
  await Promise.all(notes.map((n) => tx.store.put(n)));
  await tx.done;
}

export async function getCachedNotes(handoverId: string): Promise<HandoverNote[]> {
  const db = await getDB();
  return db.getAllFromIndex('cachedNotes', 'by-handoverId', handoverId);
}

export async function getSetting(key: string): Promise<unknown> {
  const db = await getDB();
  const setting = await db.get('settings', key);
  return setting?.value;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('settings', { key, value });
}

export async function syncPendingWrites(): Promise<{ success: number; failed: number }> {
  const writes = await getPendingWrites();
  let success = 0;
  let failed = 0;
  
  for (const write of writes) {
    try {
      await processWrite(write);
      await removePendingWrite(write.id);
      success++;
    } catch (error) {
      console.error('Sync failed for write:', write.id, error);
      if (write.retries >= 5) {
        await removePendingWrite(write.id);
        failed++;
      } else {
        await incrementRetry(write.id);
        failed++;
      }
    }
  }
  
  return { success, failed };
}

async function processWrite(write: {
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'transition';
  data: Record<string, unknown>;
}): Promise<void> {
  const { collection, operation, data } = write;
  
  switch (collection) {
    case 'visitors':
      if (operation === 'create') {
        await firestoreService.createVisitor(data as Omit<Visitor, 'id' | 'createdAt' | 'updatedAt'>);
      } else if (operation === 'update') {
        await firestoreService.updateVisitor(data.id as string, data);
      } else if (operation === 'transition') {
        await firestoreService.transitionVisitorStatus(
          data.id as string,
          data.newStatus as Visitor['status'],
          data.actorUid as string,
          data.actorName as string,
          data.actorRole as string,
          data.additionalData as Record<string, unknown>
        );
      }
      break;
      
    case 'staffItemRequests':
      if (operation === 'create') {
        await firestoreService.createStaffItemRequest(data as Omit<StaffItemRequest, 'id' | 'createdAt' | 'updatedAt'>);
      } else if (operation === 'update') {
        await firestoreService.updateStaffItemRequest(data.id as string, data);
      } else if (operation === 'transition') {
        await firestoreService.transitionStaffItemStatus(
          data.id as string,
          data.newStatus as StaffItemRequest['status'],
          data.actorUid as string,
          data.actorName as string,
          data.actorRole as string,
          data.additionalData as Record<string, unknown>
        );
      }
      break;
      
    case 'personalStaffItems':
      if (operation === 'create') {
        await firestoreService.createPersonalStaffItem(data as Omit<PersonalStaffItem, 'id' | 'createdAt' | 'updatedAt'>);
      } else if (operation === 'update') {
        await firestoreService.updatePersonalStaffItem(data.id as string, data);
      } else if (operation === 'transition') {
        await firestoreService.transitionPersonalItemStatus(
          data.id as string,
          data.newStatus as PersonalStaffItem['status'],
          data.actorUid as string,
          data.actorName as string,
          data.actorRole as string
        );
      }
      break;
      
    case 'shiftHandovers':
      if (operation === 'create') {
        await firestoreService.createShiftHandover(data as Omit<ShiftHandover, 'id' | 'createdAt' | 'updatedAt'>);
      } else if (operation === 'update') {
        await firestoreService.updateShiftHandover(data.id as string, data);
      }
      break;
      
    case 'handoverNotes':
      if (operation === 'create') {
        await firestoreService.createHandoverNote(data as Omit<HandoverNote, 'id' | 'createdAt'>);
      }
      break;
      
    case 'auditLogs':
      if (operation === 'create') {
        await firestoreService.createAuditLog(data as Omit<AuditLog, 'id' | 'timestamp'>);
      }
      break;
      
    default:
      console.warn('Unknown collection for sync:', collection);
  }
}

export async function clearCache(): Promise<void> {
  const db = await getDB();
  await Promise.all([
    db.clear('cachedVisitors'),
    db.clear('cachedStaffItems'),
    db.clear('cachedPersonalItems'),
    db.clear('cachedHandovers'),
    db.clear('cachedNotes'),
  ]);
}

export async function isOnline(): Promise<boolean> {
  try {
    await fetch('/', { method: 'HEAD', cache: 'no-cache' });
    return true;
  } catch {
    return false;
  }
}

export { getDB };