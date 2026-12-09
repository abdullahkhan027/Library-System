import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from './shared/constants';
import type { PaginatedRequest } from './shared/types';

// Define the API exposed to the renderer
const electronAPI = {
  // Auth
  login: (username: string, password: string) => ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGIN, { username, password }),
  logout: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGOUT),
  getSession: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_SESSION),

  // Dashboard
  getDashboardStats: () => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_GET_STATS),

  // Books
  getBooks: (params: PaginatedRequest) => ipcRenderer.invoke(IPC_CHANNELS.BOOKS_GET_ALL, params),
  getBookById: (id: number) => ipcRenderer.invoke(IPC_CHANNELS.BOOKS_GET_BY_ID, id),
  createBook: (data: any) => ipcRenderer.invoke(IPC_CHANNELS.BOOKS_CREATE, data),
  searchBooks: (query: string) => ipcRenderer.invoke(IPC_CHANNELS.BOOKS_SEARCH, query),

  // Almari
  getAlmari: () => ipcRenderer.invoke(IPC_CHANNELS.ALMARI_GET_ALL),
  createAlmari: (data: any) => ipcRenderer.invoke(IPC_CHANNELS.ALMARI_CREATE, data),
  getRacks: () => ipcRenderer.invoke(IPC_CHANNELS.RACKS_GET_ALL),
  getRacksByAlmari: (almariId: number) => ipcRenderer.invoke(IPC_CHANNELS.RACKS_GET_BY_ALMARI, almariId),

  // Students
  getStudents: (params: PaginatedRequest) => ipcRenderer.invoke(IPC_CHANNELS.STUDENTS_GET_ALL, params),
  createStudent: (data: any) => ipcRenderer.invoke(IPC_CHANNELS.STUDENTS_CREATE, data),

  // Issues
  getIssues: (params: PaginatedRequest) => ipcRenderer.invoke(IPC_CHANNELS.ISSUES_GET_ALL, params),
  issueBook: (data: any) => ipcRenderer.invoke(IPC_CHANNELS.ISSUES_CREATE, data),
  returnBook: (data: any) => ipcRenderer.invoke(IPC_CHANNELS.ISSUES_RETURN, data),

  // Backup
  createBackup: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_CREATE),
  getBackups: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_GET_ALL),
  restoreBackup: (filepath: string) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_RESTORE, filepath),
  exportDatabase: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_EXPORT),

  // Settings
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_ALL),
  updateSettings: (settings: { key: string; value: string }[]) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, settings),

  // PDF export (rendered by Chromium so Urdu/Arabic text is shaped correctly)
  exportPdf: (payload: { html: string; defaultFilename: string }) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PDF, payload),
};

export type ElectronAPI = typeof electronAPI;

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
