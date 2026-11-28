import { create } from 'zustand';

export const GATE_SHIFT_OFFICERS = ['Anthony', 'Joel', 'John', 'Alex'] as const;
export type GateShiftOfficer = (typeof GATE_SHIFT_OFFICERS)[number];

const STORAGE_PREFIX = 'epa_gate_shift_officer_';

function isValidOfficer(value: string | null): value is GateShiftOfficer {
  return value !== null && (GATE_SHIFT_OFFICERS as readonly string[]).includes(value);
}

export function readStoredShiftOfficer(uid: string): GateShiftOfficer | '' {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    return isValidOfficer(raw) ? raw : '';
  } catch {
    return '';
  }
}

function writeStoredShiftOfficer(uid: string, officer: GateShiftOfficer | ''): void {
  try {
    if (officer) {
      localStorage.setItem(`${STORAGE_PREFIX}${uid}`, officer);
    } else {
      localStorage.removeItem(`${STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage quota errors
  }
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
    if (uid) writeStoredShiftOfficer(uid, officer);
    set({ uid, officer });
  },
  clearOfficer: (uid) => {
    if (uid) writeStoredShiftOfficer(uid, '');
    set({ uid, officer: '' });
  },
}));
