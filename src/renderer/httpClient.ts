// ===========================
// Frontend API Client
// Replaces window.electronAPI with standard fetch calls
// ===========================

const BASE_URL = 'http://localhost:3000/api';
const TOKEN_KEY = 'madrasa_library_token';
const LIBRARY_KEY = 'madrasa_library_library_id';

export function getAuthToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* storage unavailable */ }
}

/** Id of the library the UI is currently showing. */
export function getLibraryId(): number | null {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch { return null; }
}

export function setLibraryId(id: number | null): void {
  try {
    if (id) localStorage.setItem(LIBRARY_KEY, String(id));
    else localStorage.removeItem(LIBRARY_KEY);
  } catch { /* storage unavailable */ }
}

let onUnauthorized: (() => void) | null = null;

/** Called when the server rejects the token (401): return to the login screen. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function request<T>(method: string, endpoint: string, body?: any): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const token = getAuthToken();
    const libraryId = getLibraryId();
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(libraryId ? { 'X-Library-Id': String(libraryId) } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) {
      setAuthToken(null);
      onUnauthorized?.();
      return { success: false, error: 'Session expired. Please sign in again.' };
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (json && json.success === false && json.error) {
        return { success: false, error: String(json.error) };
      }
      return json;
    }
    const text = await res.text();
    return { success: false, error: `Server error (${res.status}): ${text.substring(0, 200)}` };
  } catch (err: any) {
    return { success: false, error: err.message ?? 'Network error' };
  }
}

const get = <T>(endpoint: string) => request<T>('GET', endpoint);
const post = <T>(endpoint: string, body?: any) => request<T>('POST', endpoint, body);
const put = <T>(endpoint: string, body?: any) => request<T>('PUT', endpoint, body);

// ===========================
// Auth
// ===========================
import type { Book, BookCopy, PaginatedResponse, Almari, Rack, Section, Student, Issue, Category, SubCategory, NameLookup } from '../shared/types';

export const api = {
  login: async (username: string, password: string) => {
    const res = await post<{ token: string }>('/auth/login', { username, password });
    if (res.success && res.data?.token) setAuthToken(res.data.token);
    return res;
  },
  logout: async () => {
    const res = await post('/auth/logout');
    setAuthToken(null);
    return res;
  },
  getSession: () => get('/auth/session'),

  // Dashboard
  getDashboardStats: () => get('/dashboard/stats'),
  getDashboardNotifications: () => get('/dashboard/notifications'),

  // Reservations (enable_reservation)
  getReservations: (params: { book_id?: number; student_id?: number; status?: string; page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => [k, String(v)])
    ).toString();
    return get(`/reservations${q ? `?${q}` : ''}`);
  },
  createReservation: (data: { book_id: number; student_id: number }) => post('/reservations/create', data),
  cancelReservation: (id: number) => post(`/reservations/${id}/cancel`),
  fulfillReservation: (id: number) => post(`/reservations/${id}/fulfill`),

  // Books
  getBooks: (params: any) => post<PaginatedResponse<Book>>('/books', params),
  getBookById: (id: number) => get<Book>(`/books/${id}`),
  createBook: (data: any) => post<Book>('/books/create', data),
  updateBook: (id: number, data: any) => put<Book>(`/books/${id}`, data),
  deleteBook: (id: number) => request<any>('DELETE', `/books/${id}`),
  searchBooks: (q: string) => get<Book[]>(`/books/search?q=${encodeURIComponent(q)}`),
  getBookVolumes: (parentId: number) => get<Book[]>(`/books/volumes/${parentId}`),
  getBookChildren: (parentId: number) => get<Book[]>(`/books/children/${parentId}`),
  getBookAncestors: (bookId: number) => get<Book[]>(`/books/ancestors/${bookId}`),
  getBookCopies: (bookId: number) => get<BookCopy[]>(`/books/${bookId}/copies`),
  getVolumeCopies: (parentId: number) => get<BookCopy[]>(`/books/volumes/${parentId}/copies`),
  updateCopyLocation: (copyId: number, data: { almari_id?: number | null; rack_id?: number | null; section_id?: number | null; position_number?: number | null }) =>
    put<BookCopy>(`/copies/${copyId}/location`, data),
  updateCopy: (copyId: number, data: { status?: string; condition?: string; notes?: string }) =>
    put<BookCopy>(`/copies/${copyId}`, data),
  checkSerial: (params: { category_id: number | null; sub_category_id?: number | null; book_number: number; exclude_id?: number | null }) =>
    get<{ duplicate: boolean; serial_top: string; book_number: number }>(
      `/books/serial-check?category_id=${params.category_id ?? ''}&sub_category_id=${params.sub_category_id ?? ''}&book_number=${params.book_number}&exclude_id=${params.exclude_id ?? ''}`
    ),
  getNextBookNumber: (categoryId: number | null) => get<{ book_number: number }>(`/books/next-book-number?category_id=${categoryId ?? ''}`),
  getNextCopyNumber: (title: string) => get<{ copy_number: number }>(`/books/next-copy-number?title=${encodeURIComponent(title)}`),
  getBookHistory: (id: number) => get<any[]>(`/books/${id}/history`),
  getRecycleBooks: (params: any) => post<PaginatedResponse<Book>>('/books/recycle', params),
  restoreBook: (id: number) => post<Book>(`/books/${id}/restore`),
  purgeBook: (id: number) => post(`/books/${id}/purge`),

  // Sections
  getAllSections: () => get<Section[]>('/sections'),
  getSectionsByRack: (rackId: number) => get<Section[]>(`/sections/rack/${rackId}`),
  createSection: (data: any) => post<Section>('/sections/create', data),
  updateSection: (id: number, data: any) => put<Section>(`/sections/${id}`, data),
  deleteSection: (id: number) => request<any>('DELETE', `/sections/${id}`),

  // Saved Names (lookups)
  searchLookups: (kind: string, q: string) => get<NameLookup[]>(`/lookups/${kind}/search?q=${encodeURIComponent(q)}`),
  getListLookups: (kind: string) => get<NameLookup[]>(`/lookups/${kind}`),
  createLookup: (kind: string, name: string) => post<NameLookup>(`/lookups/${kind}/create`, { name }),
  renameLookup: (kind: string, id: number, name: string) => put<NameLookup>(`/lookups/${kind}/${id}`, { name }),

  // Categories
  getCategories: () => get<Category[]>('/categories'),
  createCategory: (data: any) => post<Category>('/categories/create', data),
  updateCategory: (id: number, data: any) => put<Category>(`/categories/${id}`, data),
  deleteCategory: (id: number) => request<any>('DELETE', `/categories/${id}`),
  getSubCategoriesByCategory: (categoryId: number) => get<SubCategory[]>(`/subcategories/category/${categoryId}`),
  getAllSubCategories: () => get<SubCategory[]>('/subcategories'),
  createSubCategory: (data: any) => post<SubCategory>('/subcategories/create', data),
  updateSubCategory: (id: number, data: any) => put<SubCategory>(`/subcategories/${id}`, data),
  deleteSubCategory: (id: number) => request<any>('DELETE', `/subcategories/${id}`),

  // Almari & Racks
  getAlmari: () => get('/almari'),
  createAlmari: (data: any) => post('/almari/create', data),
  updateAlmari: (id: number, data: any) => put(`/almari/${id}`, data),
  getRacksByAlmari: (almariId: number) => get(`/racks/almari/${almariId}`),
  getAllRacks: () => get('/racks'),
  createRack: (data: { almari_id: number; label?: string; capacity?: number }) => post('/racks/create', data),
  updateRack: (id: number, data: any) => put(`/racks/${id}`, data),
  deleteRack: (id: number) => request<any>('DELETE', `/racks/${id}`),

  // Students
  getStudents: (params: any) => post<PaginatedResponse<Student>>('/students', params),
  createStudent: (data: any) => post<Student>('/students/create', data),
  updateStudent: (id: number, data: any) => put<Student>(`/students/${id}`, data),
  deleteStudent: (id: number) => post<Student>(`/students/${id}/delete`),
  getRecycleStudents: (params: any) => post<PaginatedResponse<Student>>('/students/recycle', params),
  restoreStudent: (id: number) => post<Student>(`/students/${id}/restore`),
  purgeStudent: (id: number) => post(`/students/${id}/purge`),

  // Issues
  getIssues: (params: any) => post<PaginatedResponse<Issue>>('/issues', params),
  getIssueItems: (issueId: number) => get<any[]>(`/issues/${issueId}/items`),
  issueBook: (data: any) => post('/issues/create', data),
  returnBook: (data: any) => post('/issues/return', data),
  renewIssue: (data: any) => post('/issues/renew', data),

  // Backup
  createBackup: (userId?: number) => post('/backup/create', { userId }),
  getBackups: () => get('/backup'),
  restoreBackup: (filepath: string) => post('/backup/restore', { filepath }),
  exportDatabase: (exportPath: string) => post('/backup/export', { exportPath }),

  // Settings
  getSettings: () => get('/settings'),
  updateSettings: (settings: { key: string; value: string }[]) => post('/settings', settings),

  // Libraries
  getLibraries: () => get<{ id: number; name: string; is_active: number }[]>('/libraries'),
  createLibrary: (data: { name: string; copy_from_id?: number | null }) => post<{ id: number; name: string }>('/libraries/create', data),
  renameLibrary: (id: number, name: string) => put<{ id: number; name: string }>(`/libraries/${id}/rename`, { name }),
  deleteLibrary: (id: number) => post(`/libraries/${id}/delete`),
};

export type Api = typeof api;
