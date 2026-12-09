import { create } from 'zustand';
import { api } from '../httpClient';
import type { PaginatedRequest, PaginatedResponse, Student } from '../../shared/types';

interface StudentState {
  students: Student[];
  recycleStudents: Student[];
  recycleTotal: number;
  total: number;
  loading: boolean;
  error: string | null;
  filters: PaginatedRequest;
  
  fetchStudents: (params?: Partial<PaginatedRequest>) => Promise<void>;
  fetchAllStudents: () => Promise<Student[]>;
  resetFilters: () => void;
  createStudent: (data: any) => Promise<boolean>;
  updateStudent: (id: number, data: any) => Promise<boolean>;
  deleteStudent: (id: number) => Promise<boolean>;
  fetchRecycleStudents: (params?: Partial<PaginatedRequest>) => Promise<void>;
  restoreStudent: (id: number) => Promise<boolean>;
  purgeStudent: (id: number) => Promise<boolean>;
}

// Guards against out-of-order responses when the user types quickly.
let requestSeq = 0;

export const useStudentStore = create<StudentState>((set, get) => ({
  students: [],
  total: 0,
  loading: false,
  error: null,
  filters: { page: 1, limit: 20 },
  recycleStudents: [],
  recycleTotal: 0,

  fetchStudents: async (params) => {
    const seq = ++requestSeq;
    set({ loading: true, error: null });
    try {
      const newFilters = { ...get().filters, ...params };
      const response = await api.getStudents(newFilters);
      if (seq !== requestSeq) return; // a newer request superseded this one
      if (response.success && response.data) {
        set({ 
          students: response.data.items, 
          total: response.data.total,
          filters: newFilters,
          loading: false 
        });
      } else {
        set({ error: response.error || 'Failed to fetch students', loading: false });
      }
    } catch (err: any) {
      if (seq !== requestSeq) return;
      set({ error: err.message, loading: false });
    }
  },

  /** All rows matching the active search/filters — used by Export so it is
   *  not limited to the current page. */
  fetchAllStudents: async () => {
    const filters = { ...get().filters, page: 1, limit: 100000 };
    const response = await api.getStudents(filters);
    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch students');
    }
    return response.data.items;
  },

  /** Clear persisted search/filters (called when the page unmounts) so the
   *  next visit starts from a clean, visible state. */
  resetFilters: () => {
    set({ filters: { page: 1, limit: 20 } });
  },

  createStudent: async (data: any) => {
    set({ loading: true, error: null });
    try {
      const response = await api.createStudent(data);
      if (response.success) {
        await get().fetchStudents();
        return true;
      }
      set({ error: response.error || 'Failed to create student', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  updateStudent: async (id: number, data: any) => {
    set({ loading: true, error: null });
    try {
      const response = await api.updateStudent(id, data);
      if (response.success) {
        await get().fetchStudents();
        return true;
      }
      set({ error: response.error || 'Failed to update student', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  deleteStudent: async (id: number) => {
    set({ error: null });
    try {
      const response = await api.deleteStudent(id);
      if (response.success) {
        await get().fetchStudents();
        return true;
      }
      set({ error: response.error || 'Failed to delete student' });
      return false;
    } catch (err: any) {
      set({ error: err.message });
      return false;
    }
  },

  fetchRecycleStudents: async (params) => {
    set({ loading: true, error: null });
    try {
      const response = await api.getRecycleStudents({ page: 1, limit: 50, ...params });
      if (response.success && response.data) {
        set({
          recycleStudents: response.data.items,
          recycleTotal: response.data.total,
          loading: false
        });
      } else {
        set({ error: response.error || 'Failed to fetch recycle bin', loading: false });
      }
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  restoreStudent: async (id: number) => {
    set({ error: null });
    try {
      const response = await api.restoreStudent(id);
      if (response.success) {
        await get().fetchRecycleStudents();
        await get().fetchStudents();
        return true;
      }
      set({ error: response.error || 'Failed to restore student' });
      return false;
    } catch (err: any) {
      set({ error: err.message });
      return false;
    }
  },

  purgeStudent: async (id: number) => {
    set({ error: null });
    try {
      const response = await api.purgeStudent(id);
      if (response.success) {
        await get().fetchRecycleStudents();
        return true;
      }
      set({ error: response.error || 'Failed to purge student' });
      return false;
    } catch (err: any) {
      set({ error: err.message });
      return false;
    }
  }
}));
