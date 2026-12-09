import { create } from 'zustand';
import { api } from '../httpClient';
import type { Setting } from '../../shared/types';

interface SettingsState {
  settings: Record<string, string>;
  loading: boolean;
  error: string | null;
  fetchSettings: () => Promise<void>;
  updateSettings: (newSettings: Record<string, string>) => Promise<boolean>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: {},
  loading: false,
  error: null,

  fetchSettings: async () => {
    set({ loading: true, error: null });
    const response = await api.getSettings();
    if (response.success && response.data) {
      const settingsMap: Record<string, string> = {};
      (response.data as Setting[]).forEach((s) => { settingsMap[s.key] = s.value; });
      set({ settings: settingsMap, loading: false });
    } else {
      set({ error: response.error || 'Failed to load settings', loading: false });
    }
  },

  updateSettings: async (newSettings) => {
    set({ loading: true, error: null });
    const settingsArray = Object.keys(newSettings).map(key => ({ key, value: newSettings[key] }));
    const response = await api.updateSettings(settingsArray);
    if (response.success) {
      set({ settings: { ...get().settings, ...newSettings }, loading: false });
      return true;
    }
    set({ error: response.error || 'Failed to update settings', loading: false });
    return false;
  },
}));
