import { create } from 'zustand';
import { api } from '../httpClient';
import type { LookupKind, NameLookup } from '../../shared/types';

interface LookupState {
  lists: Partial<Record<LookupKind, NameLookup[]>>;
  loading: boolean;
  error: string | null;
  fetchList: (kind: LookupKind) => Promise<void>;
  createEntry: (kind: LookupKind, name: string) => Promise<boolean>;
  renameEntry: (kind: LookupKind, id: number, name: string) => Promise<boolean>;
}

export const useLookupStore = create<LookupState>((set, get) => ({
  lists: {},
  loading: false,
  error: null,

  fetchList: async (kind) => {
    set({ loading: true, error: null });
    const res = await api.getListLookups(kind);
    if (res.success && res.data) {
      set({ lists: { ...get().lists, [kind]: res.data }, loading: false });
    } else {
      set({ error: res.error || 'Failed to load list', loading: false });
    }
  },

  createEntry: async (kind, name) => {
    set({ loading: true, error: null });
    const res = await api.createLookup(kind, name);
    if (res.success) {
      await get().fetchList(kind);
      return true;
    }
    set({ error: res.error || 'Failed to add entry', loading: false });
    return false;
  },

  renameEntry: async (kind, id, name) => {
    set({ loading: true, error: null });
    const res = await api.renameLookup(kind, id, name);
    if (res.success) {
      await get().fetchList(kind);
      return true;
    }
    set({ error: res.error || 'Failed to rename entry', loading: false });
    return false;
  },
}));
