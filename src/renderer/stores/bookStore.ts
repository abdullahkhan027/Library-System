import { create } from 'zustand';
import { api } from '../httpClient';
import type { PaginatedRequest, PaginatedResponse, Book } from '../../shared/types';

interface BookState {
  books: Book[];
  recycleBooks: Book[];
  recycleTotal: number;
  total: number;
  loading: boolean;
  error: string | null;
  filters: PaginatedRequest;
  
  fetchBooks: (params?: Partial<PaginatedRequest>) => Promise<void>;
  getBookById: (id: number) => Promise<Book | null>;
  searchBooks: (query: string) => Promise<Book[]>;
  createBook: (data: any) => Promise<boolean>;
  updateBook: (id: number, data: any) => Promise<boolean>;
  deleteBook: (id: number) => Promise<boolean>;
  getVolumes: (parentId: number) => Promise<Book[]>;
  getChildren: (parentId: number) => Promise<Book[]>;
  getAncestors: (bookId: number) => Promise<Book[]>;
  fetchRecycleBooks: (params?: Partial<PaginatedRequest>) => Promise<void>;
  restoreBook: (id: number) => Promise<boolean>;
  purgeBook: (id: number) => Promise<boolean>;
}

export const useBookStore = create<BookState>((set, get) => ({
  books: [],
  recycleBooks: [],
  recycleTotal: 0,
  total: 0,
  loading: false,
  error: null,
  filters: { page: 1, limit: 20 },

  fetchBooks: async (params) => {
    set({ loading: true, error: null });
    try {
      const newFilters = { ...get().filters, ...params };
      const response = await api.getBooks(newFilters);
      if (response.success && response.data) {
        set({ 
          books: response.data.items, 
          total: response.data.total,
          filters: newFilters,
          loading: false 
        });
      } else {
        set({ error: response.error || 'Failed to fetch books', loading: false });
      }
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  getBookById: async (id: number) => {
    try {
      const res = await api.getBookById(id);
      return res.success && res.data ? res.data : null;
    } catch {
      return null;
    }
  },

  searchBooks: async (query: string) => {
    try {
      const res = await api.searchBooks(query);
      return res.success && res.data ? res.data : [];
    } catch {
      return [];
    }
  },

  createBook: async (data: any) => {
    set({ loading: true, error: null });
    try {
      const response = await api.createBook(data);
      if (response.success) {
        await get().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to create book', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  updateBook: async (id: number, data: any) => {
    set({ loading: true, error: null });
    try {
      const response = await api.updateBook(id, data);
      if (response.success) {
        await get().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to update book', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  deleteBook: async (id: number) => {
    set({ loading: true, error: null });
    try {
      const response = await api.deleteBook(id);
      if (response.success) {
        await get().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to delete book', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  getVolumes: async (parentId: number) => {
    try {
      const res = await api.getBookVolumes(parentId);
      return res.success && res.data ? res.data : [];
    } catch {
      return [];
    }
  },

  getChildren: async (parentId: number) => {
    try {
      const res = await api.getBookChildren(parentId);
      return res.success && res.data ? res.data : [];
    } catch {
      return [];
    }
  },

  getAncestors: async (bookId: number) => {
    try {
      const res = await api.getBookAncestors(bookId);
      return res.success && res.data ? res.data : [];
    } catch {
      return [];
    }
  },

  fetchRecycleBooks: async (params) => {
    set({ loading: true, error: null });
    try {
      const response = await api.getRecycleBooks({ page: 1, limit: 50, ...params });
      if (response.success && response.data) {
        set({
          recycleBooks: response.data.items,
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

  restoreBook: async (id: number) => {
    set({ error: null });
    try {
      const response = await api.restoreBook(id);
      if (response.success) {
        await get().fetchRecycleBooks();
        await get().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to restore book' });
      return false;
    } catch (err: any) {
      set({ error: err.message });
      return false;
    }
  },

  purgeBook: async (id: number) => {
    set({ error: null });
    try {
      const response = await api.purgeBook(id);
      if (response.success) {
        await get().fetchRecycleBooks();
        return true;
      }
      set({ error: response.error || 'Failed to purge book' });
      return false;
    } catch (err: any) {
      set({ error: err.message });
      return false;
    }
  }
}));
