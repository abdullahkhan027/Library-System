import { create } from 'zustand';
import { api } from '../httpClient';
import type { Almari, Rack } from '../../shared/types';

interface AlmariState {
  almaris: Almari[];
  racks: Rack[];
  loading: boolean;
  error: string | null;
  fetchAlmaris: () => Promise<void>;
  createAlmari: (data: { name: string; almari_number: string; description?: string; total_racks: number }) => Promise<boolean>;
  updateAlmari: (id: number, data: Partial<Almari>) => Promise<boolean>;
  fetchRacks: () => Promise<void>;
  createRack: (data: { almari_id: number; label?: string; capacity?: number }) => Promise<boolean>;
  updateRack: (id: number, data: Partial<Rack>) => Promise<boolean>;
  deleteRack: (id: number) => Promise<boolean>;
}

export const useAlmariStore = create<AlmariState>((set, get) => ({
  almaris: [],
  racks: [],
  loading: false,
  error: null,

  fetchAlmaris: async () => {
    set({ loading: true, error: null });
    const response = await api.getAlmari();
    if (response.success && response.data) {
      set({ almaris: response.data as Almari[], loading: false });
    } else {
      set({ error: response.error || 'Failed to load Almaris', loading: false });
    }
  },

  createAlmari: async (data) => {
    set({ loading: true, error: null });
    const response = await api.createAlmari(data);
    if (response.success) {
      await get().fetchAlmaris();
      await get().fetchRacks();
      return true;
    }
    set({ error: response.error || 'Failed to create Almari', loading: false });
    return false;
  },

  fetchRacks: async () => {
    set({ loading: true, error: null });
    const response = await api.getAllRacks();
    if (response.success && response.data) {
      set({ racks: response.data as Rack[], loading: false });
    } else {
      set({ error: response.error || 'Failed to load Racks', loading: false });
    }
  },

  updateAlmari: async (id: number, data: Partial<Almari>) => {
    set({ loading: true, error: null });
    const response = await api.updateAlmari(id, data);
    if (response.success) {
      await get().fetchAlmaris();
      return true;
    }
    set({ error: response.error || 'Failed to update Almari', loading: false });
    return false;
  },

  createRack: async (data) => {
    set({ loading: true, error: null });
    const response = await api.createRack(data);
    if (response.success) {
      await get().fetchRacks();
      await get().fetchAlmaris();
      return true;
    }
    set({ error: response.error || 'Failed to create Rack', loading: false });
    return false;
  },

  updateRack: async (id: number, data: Partial<Rack>) => {
    set({ loading: true, error: null });
    const response = await api.updateRack(id, data);
    if (response.success) {
      await get().fetchRacks();
      return true;
    }
    set({ error: response.error || 'Failed to update Rack', loading: false });
    return false;
  },

  deleteRack: async (id: number) => {
    set({ loading: true, error: null });
    const response = await api.deleteRack(id);
    if (response.success) {
      await get().fetchRacks();
      await get().fetchAlmaris();
      return true;
    }
    set({ error: response.error || 'Failed to delete Rack', loading: false });
    return false;
  }
}));
