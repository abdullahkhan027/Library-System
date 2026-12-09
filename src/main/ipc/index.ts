// ===========================
// IPC Handlers Registration
// ===========================
import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants';
import { AuthService } from '../services/AuthService';
import { BookService } from '../services/BookService';
import { AlmariService } from '../services/AlmariService';
import { SectionService } from '../services/SectionService';
import { LookupService } from '../services/LookupService';
import { StudentService } from '../services/StudentService';
import { IssueService } from '../services/IssueService';
import { DashboardService } from '../services/DashboardService';
import { BackupService } from '../services/BackupService';
import { SettingsService } from '../services/SettingsService';
import { exportPdfHandler } from './pdfExport';

export function registerIpcHandlers() {
  console.log('[IPC] Registering handlers...');

  // Auth
  ipcMain.handle(IPC_CHANNELS.AUTH_LOGIN, (_, { username, password }) => {
    try { return { success: true, data: AuthService.login(username, password) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGOUT, () => {
    try { AuthService.logout(); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_GET_SESSION, () => {
    try { return { success: true, data: AuthService.getSession() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Dashboard
  ipcMain.handle(IPC_CHANNELS.DASHBOARD_GET_STATS, () => {
    try { return { success: true, data: DashboardService.getStats() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Books
  ipcMain.handle(IPC_CHANNELS.BOOKS_GET_ALL, (_, params) => {
    try { return { success: true, data: BookService.getAll(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_GET_BY_ID, (_, id) => {
    try { return { success: true, data: BookService.getById(id) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_CREATE, (_, data) => {
    try { return { success: true, data: BookService.create(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_SEARCH, (_, query) => {
    try { return { success: true, data: BookService.search(query) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Books — hierarchy
  ipcMain.handle(IPC_CHANNELS.BOOKS_GET_CHILDREN, (_, parentId) => {
    try { return { success: true, data: BookService.getChildren(parentId) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_GET_ANCESTORS, (_, bookId) => {
    try { return { success: true, data: BookService.getAncestors(bookId) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Almari
  ipcMain.handle(IPC_CHANNELS.ALMARI_GET_ALL, () => {
    try { return { success: true, data: AlmariService.getAll() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.ALMARI_CREATE, (_, data) => {
    try { return { success: true, data: AlmariService.create(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.RACKS_GET_BY_ALMARI, (_, almariId) => {
    try { return { success: true, data: AlmariService.getRacks(almariId) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.RACKS_GET_ALL, () => {
    try { return { success: true, data: AlmariService.getAllRacks() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Sections
  ipcMain.handle(IPC_CHANNELS.SECTIONS_GET_ALL, () => {
    try { return { success: true, data: SectionService.getAll() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.SECTIONS_GET_BY_RACK, (_, rackId) => {
    try { return { success: true, data: SectionService.getByRack(rackId) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.SECTIONS_CREATE, (_, data) => {
    try { return { success: true, data: SectionService.create(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.SECTIONS_DELETE, (_, id) => {
    try { SectionService.delete(id); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Saved Names (lookups)
  ipcMain.handle(IPC_CHANNELS.LOOKUPS_SEARCH, (_, kind, q) => {
    try { return { success: true, data: LookupService.search(kind, q) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.LOOKUPS_CREATE, (_, kind, name) => {
    try { return { success: true, data: LookupService.create(kind, name) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.LOOKUPS_RENAME, (_, kind, id, name) => {
    try { return { success: true, data: LookupService.rename(kind, id, name) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Serial number
  ipcMain.handle(IPC_CHANNELS.BOOKS_SERIAL_CHECK, (_, params) => {
    try { return { success: true, data: BookService.serialCheck(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_NEXT_BOOK_NUMBER, (_, categoryId) => {
    try { return { success: true, data: { book_number: BookService.getNextBookNumber(categoryId) } }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_RECYCLE_LIST, (_, params) => {
    try { return { success: true, data: BookService.recycleList(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_RESTORE, (_, id) => {
    try { return { success: true, data: BookService.restore(id) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_PURGE, (_, id) => {
    try { BookService.purge(id); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BOOKS_HISTORY, (_, id) => {
    try { return { success: true, data: BookService.getHistory(id) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Students
  ipcMain.handle(IPC_CHANNELS.STUDENTS_GET_ALL, (_, params) => {
    try { return { success: true, data: StudentService.getAll(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.STUDENTS_CREATE, (_, data) => {
    try { return { success: true, data: StudentService.create(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Issues
  ipcMain.handle(IPC_CHANNELS.ISSUES_GET_ALL, (_, params) => {
    try { return { success: true, data: IssueService.getAll(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.ISSUES_CREATE, (_, data) => {
    try { return { success: true, data: IssueService.issueBook(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.ISSUES_RETURN, (_, data) => {
    try { return { success: true, data: IssueService.returnBook(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.ISSUES_RENEW, (_, data) => {
    try { return { success: true, data: IssueService.renewIssue(data) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.ISSUES_GET_ITEMS, (_, issueId) => {
    try { return { success: true, data: IssueService.getIssueItems(issueId) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.STUDENTS_DELETE, (_, id) => {
    try { return { success: true, data: StudentService.delete(id) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.STUDENTS_RECYCLE_LIST, (_, params) => {
    try { return { success: true, data: StudentService.recycleList(params) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.STUDENTS_RESTORE, (_, id) => {
    try { return { success: true, data: StudentService.restore(id) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.STUDENTS_PURGE, (_, id) => {
    try { StudentService.purge(id); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Backup
  ipcMain.handle(IPC_CHANNELS.BACKUP_CREATE, async () => {
    try { return { success: true, data: await BackupService.createBackup() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_GET_ALL, () => {
    try { return { success: true, data: BackupService.getAll() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_RESTORE, async (_, filepath) => {
    try { await BackupService.restoreBackup(filepath); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_EXPORT, async (_, exportPath: string) => {
    try { return { success: true, data: await BackupService.exportDatabase(exportPath) }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // Settings
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, () => {
    try { return { success: true, data: SettingsService.getAll() }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_, settings) => {
    try { SettingsService.updateMultiple(settings); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
  });

  // PDF export (Chromium printToPDF — correct Urdu/Arabic shaping)
  ipcMain.handle(IPC_CHANNELS.EXPORT_PDF, (_, payload) => exportPdfHandler(payload));

  console.log('[IPC] Handlers registered successfully');
}
