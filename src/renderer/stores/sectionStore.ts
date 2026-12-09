import { create } from 'zustand';
import { api } from '../httpClient';
import type { Section } from '../../shared/types';

interface SectionState {
  sections: Section[];
  loading: boolean;
  error: string | null;
  fetchAll: () => Promise<void>;
  fetchByRack: (rackId: number) => Promise<Section[]>;
  createSection: (data: { rack_id: number; section_number: string; label?: string }) => Promise<boolean>;
  updateSection: (id: number, data: Partial<Section>) => Promise<boolean>;
  deleteSection: (id: number) => Promise<boolean>;
}

export const useSectionStore = create<SectionState>((set, get) => ({
  sections: [],
  loading: false,
  error: null,

  fetchAll: async () => {
    set({ loading: true, error: null });
    const res = await api.getAllSections();
    if (res.success && res.data) {
      set({ sections: res.data as Section[], loading: false });
    } else {
      set({ error: res.error || 'Failed to load sections', loading: false });
    }
  },

  fetchByRack: async (rackId: number) => {
    try {
      const res = await api.getSectionsByRack(rackId);
      return res.success && res.data ? (res.data as Section[]) : [];
    } catch {
      return [];
    }
  },

  createSection: async (data) => {
    set({ loading: true, error: null });
    const res = await api.createSection(data);
    if (res.success) {
      await get().fetchAll();
      return true;
    }
    set({ error: res.error || 'Failed to create section', loading: false });
    return false;
  },

  updateSection: async (id, data) => {
    set({ loading: true, error: null });
    const res = await api.updateSection(id, data);
    if (res.success) {
      await get().fetchAll();
      return true;
    }
    set({ error: res.error || 'Failed to update section', loading: false });
    return false;
  },

  deleteSection: async (id) => {
    set({ loading: true, error: null });
    const res = await api.deleteSection(id);
    if (res.success) {
      await get().fetchAll();
      return true;
    }
    set({ error: res.error || 'Failed to delete section', loading: false });
    return false;
  },
}));
