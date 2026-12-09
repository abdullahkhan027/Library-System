import { create } from 'zustand';
import { api } from '../httpClient';
import type { Category, SubCategory } from '../../shared/types';

interface CategoryState {
  categories: Category[];
  subCategories: SubCategory[];
  loading: boolean;
  error: string | null;
  fetchCategories: () => Promise<void>;
  fetchAllSubCategories: () => Promise<void>;
  createCategory: (data: { name: string; name_ar?: string; name_ur?: string; description?: string; sort_order?: number; category_number?: number | null }) => Promise<boolean>;
  updateCategory: (id: number, data: Partial<Category>) => Promise<boolean>;
  deleteCategory: (id: number) => Promise<boolean>;
  createSubCategory: (data: { category_id: number; name: string; name_ar?: string; name_ur?: string }) => Promise<boolean>;
  updateSubCategory: (id: number, data: Partial<SubCategory>) => Promise<boolean>;
  deleteSubCategory: (id: number) => Promise<boolean>;
}

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: [],
  subCategories: [],
  loading: false,
  error: null,

  fetchCategories: async () => {
    set({ loading: true, error: null });
    const response = await api.getCategories();
    if (response.success && response.data) {
      set({ categories: response.data as Category[], loading: false });
    } else {
      set({ error: response.error || 'Failed to load categories', loading: false });
    }
  },

  fetchAllSubCategories: async () => {
    set({ loading: true, error: null });
    const response = await api.getAllSubCategories();
    if (response.success && response.data) {
      set({ subCategories: response.data as SubCategory[], loading: false });
    } else {
      set({ error: response.error || 'Failed to load sub-categories', loading: false });
    }
  },

  createCategory: async (data) => {
    set({ loading: true, error: null });
    const response = await api.createCategory(data);
    if (response.success) {
      await get().fetchCategories();
      return true;
    }
    set({ error: response.error || 'Failed to create category', loading: false });
    return false;
  },

  updateCategory: async (id, data) => {
    set({ loading: true, error: null });
    const response = await api.updateCategory(id, data);
    if (response.success) {
      await get().fetchCategories();
      return true;
    }
    set({ error: response.error || 'Failed to update category', loading: false });
    return false;
  },

  deleteCategory: async (id) => {
    set({ loading: true, error: null });
    const response = await api.deleteCategory(id);
    if (response.success) {
      await get().fetchCategories();
      await get().fetchAllSubCategories();
      return true;
    }
    set({ error: response.error || 'Failed to delete category', loading: false });
    return false;
  },

  createSubCategory: async (data) => {
    set({ loading: true, error: null });
    const response = await api.createSubCategory(data);
    if (response.success) {
      await get().fetchAllSubCategories();
      return true;
    }
    set({ error: response.error || 'Failed to create sub-category', loading: false });
    return false;
  },

  updateSubCategory: async (id, data) => {
    set({ loading: true, error: null });
    const response = await api.updateSubCategory(id, data);
    if (response.success) {
      await get().fetchAllSubCategories();
      return true;
    }
    set({ error: response.error || 'Failed to update sub-category', loading: false });
    return false;
  },

  deleteSubCategory: async (id) => {
    set({ loading: true, error: null });
    const response = await api.deleteSubCategory(id);
    if (response.success) {
      await get().fetchAllSubCategories();
      return true;
    }
    set({ error: response.error || 'Failed to delete sub-category', loading: false });
    return false;
  }
}));