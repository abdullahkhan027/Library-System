// ===========================
// Library Store (multi-library switcher)
// ===========================
import { create } from 'zustand';
import { api, getLibraryId, setLibraryId } from '../httpClient';

export interface LibraryInfo {
  id: number;
  name: string;
  is_active: number;
}

interface LibraryState {
  libraries: LibraryInfo[];
  activeId: number | null;
  loading: boolean;
  error: string | null;

  fetchLibraries: () => Promise<LibraryInfo[]>;
  selectLibrary: (id: number) => void;
  createLibrary: (name: string, copyFromId?: number | null) => Promise<boolean>;
  renameLibrary: (id: number, name: string) => Promise<boolean>;
  deleteLibrary: (id: number) => Promise<boolean>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  libraries: [],
  activeId: getLibraryId(),
  loading: false,
  error: null,

  fetchLibraries: async () => {
    set({ loading: true, error: null });
    const res = await api.getLibraries();
    if (!res.success || !res.data) {
      set({ loading: false, error: res.error || 'Failed to load libraries' });
      return [];
    }
    const libraries = res.data;
    // Validate the stored selection; fall back to the first library
    let activeId = getLibraryId();
    if (!activeId || !libraries.some(l => l.id === activeId)) {
      activeId = libraries[0]?.id ?? null;
      setLibraryId(activeId);
    }
    set({ libraries, activeId, loading: false });
    return libraries;
  },

  /** Switch library: persist the choice and reload so every cache is rebuilt. */
  selectLibrary: (id: number) => {
    if (id === get().activeId) return;
    setLibraryId(id);
    set({ activeId: id });
    window.location.reload();
  },

  /** Create a library and switch to it. */
  createLibrary: async (name, copyFromId) => {
    set({ error: null });
    const res = await api.createLibrary({ name, copy_from_id: copyFromId ?? null });
    if (res.success && res.data) {
      setLibraryId(res.data.id);
      window.location.reload();
      return true;
    }
    set({ error: res.error || 'Failed to create library' });
    return false;
  },

  renameLibrary: async (id, name) => {
    set({ error: null });
    const res = await api.renameLibrary(id, name);
    if (res.success) {
      await get().fetchLibraries();
      return true;
    }
    set({ error: res.error || 'Failed to rename library' });
    return false;
  },

  /** Delete a library (admin only). If it was active, fall back to the first. */
  deleteLibrary: async (id) => {
    set({ error: null });
    const res = await api.deleteLibrary(id);
    if (res.success) {
      const wasActive = get().activeId === id;
      await get().fetchLibraries();
      if (wasActive) {
        const fallback = get().libraries[0]?.id ?? null;
        if (fallback) {
          setLibraryId(fallback);
          window.location.reload();
        }
      }
      return true;
    }
    set({ error: res.error || 'Failed to delete library' });
    return false;
  },
}));
