import { create } from 'zustand';
import { api } from '../httpClient';
import { useBookStore } from './bookStore';
import type { Issue, PaginatedRequest } from '../../shared/types';

interface IssueState {
  issues: Issue[];
  total: number;
  loading: boolean;
  error: string | null;
  filters: PaginatedRequest;
  
  fetchIssues: (params?: Partial<PaginatedRequest>) => Promise<void>;
  issueBook: (data: { student_id: number; book_id: number; volume_book_ids?: number[]; copy_ids?: number[]; issue_date?: string; expected_return_date: string; condition_at_issue?: string; notes?: string }) => Promise<boolean>;
  returnBook: (data: { issue_id: number; item_ids?: number[]; condition_on_return: string; damage_notes?: string; lost_notes?: string; is_lost?: boolean }) => Promise<boolean>;
  renewIssue: (data: { issue_id: number; days?: number }) => Promise<boolean>;
}

export const useIssueStore = create<IssueState>((set, get) => ({
  issues: [],
  total: 0,
  loading: false,
  error: null,
  filters: { page: 1, limit: 20 },

  fetchIssues: async (params) => {
    set({ loading: true, error: null });
    try {
      const newFilters = { ...get().filters, ...params };
      const response = await api.getIssues(newFilters);
      if (response.success && response.data) {
        set({ 
          issues: response.data.items, 
          total: response.data.total,
          filters: newFilters,
          loading: false 
        });
      } else {
        set({ error: response.error || 'Failed to fetch issues', loading: false });
      }
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  issueBook: async (data) => {
    set({ loading: true, error: null });
    try {
      const response = await api.issueBook(data);
      if (response.success) {
        await get().fetchIssues();
        useBookStore.getState().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to issue book', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  returnBook: async (data) => {
    set({ loading: true, error: null });
    try {
      const response = await api.returnBook(data);
      if (response.success) {
        await get().fetchIssues();
        useBookStore.getState().fetchBooks();
        return true;
      }
      set({ error: response.error || 'Failed to return book', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  renewIssue: async (data) => {
    set({ loading: true, error: null });
    try {
      const response = await api.renewIssue(data);
      if (response.success) {
        await get().fetchIssues();
        return true;
      }
      set({ error: response.error || 'Failed to renew issue', loading: false });
      return false;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  }
}));
