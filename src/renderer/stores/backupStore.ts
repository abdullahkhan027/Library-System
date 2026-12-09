import { create } from 'zustand';
import { api } from '../httpClient';
import type { Backup } from '../../shared/types';

interface BackupState {
  backups: Backup[];
  loading: boolean;
  error: string | null;
  fetchBackups: () => Promise<void>;
  createBackup: (userId?: number) => Promise<boolean>;
  restoreBackup: (filepath: string) => Promise<boolean>;
  exportDatabase: (exportPath: string) => Promise<boolean>;
}

export const useBackupStore = create<BackupState>((set) => ({
  backups: [],
  loading: false,
  error: null,

  fetchBackups: async () => {
    set({ loading: true, error: null });
    const response = await api.getBackups();
    if (response.success && response.data) {
      set({ backups: response.data as Backup[], loading: false });
    } else {
      set({ error: response.error || 'Failed to load backups', loading: false });
    }
  },

  createBackup: async (userId) => {
    set({ loading: true, error: null });
    const response = await api.createBackup(userId);
    if (response.success) {
      const listResponse = await api.getBackups();
      if (listResponse.success && listResponse.data) {
        set({ backups: listResponse.data as Backup[], loading: false });
      }
      return true;
    }
    set({ error: response.error || 'Failed to create backup', loading: false });
    return false;
  },

  restoreBackup: async (filepath) => {
    set({ loading: true, error: null });
    const response = await api.restoreBackup(filepath);
    if (response.success) {
      set({ loading: false });
      return true;
    }
    set({ error: response.error || 'Failed to restore backup', loading: false });
    return false;
  },

  exportDatabase: async (exportPath) => {
    set({ loading: true, error: null });
    const response = await api.exportDatabase(exportPath);
    set({ loading: false });
    return !!response.success;
  },
}));
