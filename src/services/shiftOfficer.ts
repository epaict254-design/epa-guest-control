import { create } from 'zustand';

export const GATE_SHIFT_OFFICERS = ['Anthony', 'Joel', 'John', 'Alex'] as const;
export type GateShiftOfficer = (typeof GATE_SHIFT_OFFICERS)[number];

export const RECEPTION_SHIFT_OFFICERS = ['Esther', 'Sarena', 'Maryann', 'Monicah'] as const;
export type ReceptionShiftOfficer = (typeof RECEPTION_SHIFT_OFFICERS)[number];

export const SUPERVISOR_HOD_OFFICES = [
  'HOD-kitchen',
  'HOD-restaurant',
  'HOD-banqueting',
  'HOD-store',
  'HOD-security',
  'HOD-housekeeping',
  'HOD-front office',
  'Admin Office',
] as const;
export type SupervisorHodOffice = (typeof SUPERVISOR_HOD_OFFICES)[number];

const GATE_STORAGE_PREFIX = 'epa_gate_shift_officer_';
const RECEPTION_STORAGE_PREFIX = 'epa_reception_shift_officer_';
const SUPERVISOR_STORAGE_PREFIX = 'epa_supervisor_hod_office_';

function isValidFromList<T extends string>(value: string | null, list: readonly T[]): value is T {
  return value !== null && (list as readonly string[]).includes(value);
}

function readStoredValue<T extends string>(prefix: string, uid: string, list: readonly T[]): T | '' {
  try {
    const raw = localStorage.getItem(`${prefix}${uid}`);
    return isValidFromList(raw, list) ? raw : '';
  } catch {
    return '';
  }
}

function writeStoredValue(prefix: string, uid: string, value: string): void {
  try {
    if (value) {
      localStorage.setItem(`${prefix}${uid}`, value);
    } else {
      localStorage.removeItem(`${prefix}${uid}`);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readStoredShiftOfficer(uid: string): GateShiftOfficer | '' {
  return readStoredValue(GATE_STORAGE_PREFIX, uid, GATE_SHIFT_OFFICERS);
}

interface ShiftOfficerState {
  uid: string | null;
  officer: GateShiftOfficer | '';
  hydrateForUser: (uid: string | null) => void;
  setOfficer: (uid: string | null, officer: GateShiftOfficer | '') => void;
  clearOfficer: (uid: string | null) => void;
}

export const useShiftOfficerStore = create<ShiftOfficerState>((set, get) => ({
  uid: null,
  officer: '',
  hydrateForUser: (uid) => {
    if (!uid) {
      set({ uid: null, officer: '' });
      return;
    }
    if (get().uid === uid) return;
    set({ uid, officer: readStoredShiftOfficer(uid) });
  },
  setOfficer: (uid, officer) => {
    if (uid) writeStoredValue(GATE_STORAGE_PREFIX, uid, officer);
    set({ uid, officer });
  },
  clearOfficer: (uid) => {
    if (uid) writeStoredValue(GATE_STORAGE_PREFIX, uid, '');
    set({ uid, officer: '' });
  },
}));

interface ReceptionistState {
  uid: string | null;
  receptionist: ReceptionShiftOfficer | '';
  hydrateForUser: (uid: string | null) => void;
  setReceptionist: (uid: string | null, receptionist: ReceptionShiftOfficer | '') => void;
  clearReceptionist: (uid: string | null) => void;
}

export const useReceptionistStore = create<ReceptionistState>((set, get) => ({
  uid: null,
  receptionist: '',
  hydrateForUser: (uid) => {
    if (!uid) {
      set({ uid: null, receptionist: '' });
      return;
    }
    if (get().uid === uid) return;
    set({
      uid,
      receptionist: readStoredValue(RECEPTION_STORAGE_PREFIX, uid, RECEPTION_SHIFT_OFFICERS),
    });
  },
  setReceptionist: (uid, receptionist) => {
    if (uid) writeStoredValue(RECEPTION_STORAGE_PREFIX, uid, receptionist);
    set({ uid, receptionist });
  },
  clearReceptionist: (uid) => {
    if (uid) writeStoredValue(RECEPTION_STORAGE_PREFIX, uid, '');
    set({ uid, receptionist: '' });
  },
}));

interface SupervisorHodState {
  uid: string | null;
  hodOffice: SupervisorHodOffice | '';
  hydrateForUser: (uid: string | null) => void;
  setHodOffice: (uid: string | null, hodOffice: SupervisorHodOffice | '') => void;
  clearHodOffice: (uid: string | null) => void;
}

export const useSupervisorHodStore = create<SupervisorHodState>((set, get) => ({
  uid: null,
  hodOffice: '',
  hydrateForUser: (uid) => {
    if (!uid) {
      set({ uid: null, hodOffice: '' });
      return;
    }
    if (get().uid === uid) return;
    set({
      uid,
      hodOffice: readStoredValue(SUPERVISOR_STORAGE_PREFIX, uid, SUPERVISOR_HOD_OFFICES),
    });
  },
  setHodOffice: (uid, hodOffice) => {
    if (uid) writeStoredValue(SUPERVISOR_STORAGE_PREFIX, uid, hodOffice);
    set({ uid, hodOffice });
  },
  clearHodOffice: (uid) => {
    if (uid) writeStoredValue(SUPERVISOR_STORAGE_PREFIX, uid, '');
    set({ uid, hodOffice: '' });
  },
}));
