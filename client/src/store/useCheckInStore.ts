import { create } from 'zustand';
import { duckReact } from './useMascotStore';
import { api, errorText, type CheckIn } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';

interface CheckInState {
  today: CheckIn | null;
  loading: boolean;
  /** Plain text for the member, never a code. */
  error: string | null;
  load: () => Promise<void>;
  /** Save today's check. Rejects when it was not saved. Tells the plan its inputs changed. */
  submit: (input: { energyLevel: number; availableMinutes: number | null }) => Promise<CheckIn>;
}

export const useCheckInStore = create<CheckInState>((set) => ({
  today: null,
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const today = await api.checkin.today();
      set({ today, loading: false });
    } catch (err) {
      set({ error: errorText(err), loading: false });
    }
  },

  submit: async (input) => {
    const today = await api.checkin.submit(input);
    set({ today });
    duckReact('checkIn');
    // Energy and the time available both shape the plan.
    planInputsChanged('check-in');
    return today;
  },
}));
