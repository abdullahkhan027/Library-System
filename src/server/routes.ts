import { Express, Request, Response } from 'express';
import { libraryContext } from '../main/database/connection';
import { AuthService } from '../main/services/AuthService';
import { LibraryService } from '../main/services/LibraryService';
import { BookService } from '../main/services/BookService';
import { CopyService } from '../main/services/CopyService';
import { AlmariService } from '../main/services/AlmariService';
import { SectionService } from '../main/services/SectionService';
import { LookupService } from '../main/services/LookupService';
import { StudentService } from '../main/services/StudentService';
import { IssueService } from '../main/services/IssueService';
import { ReservationService } from '../main/services/ReservationService';
import { DashboardService } from '../main/services/DashboardService';
import { BackupService } from '../main/services/BackupService';
import { SettingsService } from '../main/services/SettingsService';
import { CategoryService } from '../main/services/CategoryService';

export function registerRoutes(app: Express) {
  console.log('[Server] Registering API routes...');

  const handleRequest = async (req: Request, res: Response, serviceCall: () => any) => {
    try {
      const data = await serviceCall();
      res.json({ success: true, data });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  };

  // Public: login only
  app.post('/api/auth/login', (req, res) => handleRequest(req, res, () => AuthService.login(req.body.username, req.body.password)));

  // Everything below requires a valid bearer token. The token is validated on
  // every request; the user context is scoped to the request lifecycle.
  const requireAuth = (req: Request, res: Response, next: any) => {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const session = token ? AuthService.validateToken(token) : null;
    if (!session) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }
    AuthService.enterRequest(session.user.id);
    res.on('finish', () => AuthService.exitRequest());
    (req as any).authToken = token;
    (req as any).authUser = session.user;
    next();
  };

  // Library context: tenant requests run against the library selected by the
  // X-Library-Id header (falling back to the default library). The registry
  // endpoints (/libraries) are served from the master database instead.
  const resolveLibrary = (req: Request, res: Response, next: any) => {
    if (req.path === '/libraries' || req.path.startsWith('/libraries/')) {
      next();
      return;
    }
    const headerId = Number(req.headers['x-library-id']);
    const libraryId = Number.isFinite(headerId) && headerId > 0 ? headerId : LibraryService.getDefaultId();
    const library = LibraryService.resolve(libraryId);
    if (!library) {
      res.status(400).json({ success: false, error: 'Unknown library' });
      return;
    }
    libraryContext.run({ libraryId: library.id }, next);
  };

  const requireAdmin = (req: Request, res: Response, next: any) => {
    if ((req as any).authUser?.role !== 'admin') {
      res.status(403).json({ success: false, error: 'Admin access required' });
      return;
    }
    next();
  };

  app.use('/api', requireAuth, resolveLibrary);

  // Auth (token-scoped)
  app.post('/api/auth/logout', (req, res) => handleRequest(req, res, () => AuthService.logout((req as any).authToken)));
  app.get('/api/auth/session', (req, res) => handleRequest(req, res, () => AuthService.getSession((req as any).authToken)));

  // Libraries (registry in the master database; admin-only management)
  app.get('/api/libraries', (req, res) => handleRequest(req, res, () => LibraryService.list()));
  app.post('/api/libraries/create', requireAdmin, (req, res) => handleRequest(req, res, () =>
    LibraryService.create(req.body.name, req.body.copy_from_id ?? null)));
  app.put('/api/libraries/:id/rename', requireAdmin, (req, res) => handleRequest(req, res, () =>
    LibraryService.rename(Number(req.params.id), req.body.name)));
  app.post('/api/libraries/:id/delete', requireAdmin, (req, res) => handleRequest(req, res, () =>
    LibraryService.remove(Number(req.params.id), AuthService.getCurrentUserId())));

  // Dashboard
  app.get('/api/dashboard/stats', (req, res) => handleRequest(req, res, () => DashboardService.getStats()));
  app.get('/api/dashboard/notifications', (req, res) => handleRequest(req, res, () => DashboardService.getNotifications()));

  // Books — search/volumes/children MUST come before /:id to avoid Express treating them as IDs
  app.get('/api/books/search', (req, res) => handleRequest(req, res, () => BookService.search(req.query.q as string)));
  app.get('/api/books/volumes/:parentId', (req, res) => handleRequest(req, res, () => BookService.getVolumesByParent(Number(req.params.parentId))));
  app.get('/api/books/volumes/:parentId/copies', (req, res) => handleRequest(req, res, () => CopyService.getCopiesForVolumes(Number(req.params.parentId))));
  app.get('/api/books/children/:parentId', (req, res) => handleRequest(req, res, () => BookService.getChildren(Number(req.params.parentId))));
  app.get('/api/books/ancestors/:bookId', (req, res) => handleRequest(req, res, () => BookService.getAncestors(Number(req.params.bookId))));
  app.get('/api/books/serial-check', (req, res) => handleRequest(req, res, () => BookService.serialCheck({
    category_id: req.query.category_id !== undefined && req.query.category_id !== '' ? Number(req.query.category_id) : null,
    sub_category_id: req.query.sub_category_id !== undefined && req.query.sub_category_id !== '' ? Number(req.query.sub_category_id) : null,
    book_number: Number(req.query.book_number),
    exclude_id: req.query.exclude_id ? Number(req.query.exclude_id) : null,
  })));
  app.get('/api/books/next-book-number', (req, res) => handleRequest(req, res, () => ({
    book_number: BookService.getNextBookNumber(
      req.query.category_id !== undefined && req.query.category_id !== '' ? Number(req.query.category_id) : null
    ),
  })));
  app.get('/api/books/next-copy-number', (req, res) => handleRequest(req, res, () => ({
    copy_number: BookService.getNextCopyNumber(String(req.query.title || '')),
  })));
  app.get('/api/books/:id/history', (req, res) => handleRequest(req, res, () => BookService.getHistory(Number(req.params.id))));
  app.get('/api/books/:id/copies', (req, res) => handleRequest(req, res, () => CopyService.getCopies(Number(req.params.id))));
  app.get('/api/books/:id', (req, res) => handleRequest(req, res, () => BookService.getById(Number(req.params.id))));
  app.post('/api/books', (req, res) => handleRequest(req, res, () => BookService.getAll(req.body)));
  app.post('/api/books/create', (req, res) => handleRequest(req, res, () => BookService.create(req.body)));
  app.post('/api/books/recycle', (req, res) => handleRequest(req, res, () => BookService.recycleList(req.body)));
  app.post('/api/books/:id/restore', (req, res) => handleRequest(req, res, () => BookService.restore(Number(req.params.id))));
  app.post('/api/books/:id/purge', (req, res) => handleRequest(req, res, () => {
    BookService.purge(Number(req.params.id));
    return true;
  }));
  app.put('/api/books/:id', (req, res) => handleRequest(req, res, () => BookService.update(Number(req.params.id), req.body)));
  app.delete('/api/books/:id', (req, res) => handleRequest(req, res, () => BookService.delete(Number(req.params.id))));

  // Physical copies (per-copy shelf + inventory corrections)
  app.put('/api/copies/:id/location', (req, res) => handleRequest(req, res, () => CopyService.updateCopyLocation(Number(req.params.id), req.body)));
  app.put('/api/copies/:id', (req, res) => handleRequest(req, res, () => CopyService.updateCopy(Number(req.params.id), req.body)));

  // Almari
  app.get('/api/almari', (req, res) => handleRequest(req, res, () => AlmariService.getAll()));
  app.post('/api/almari/create', (req, res) => handleRequest(req, res, () => AlmariService.create(req.body)));
  app.put('/api/almari/:id', (req, res) => handleRequest(req, res, () => AlmariService.updateAlmari(Number(req.params.id), req.body)));
  app.get('/api/racks/almari/:almariId', (req, res) => handleRequest(req, res, () => AlmariService.getRacks(Number(req.params.almariId))));
  app.get('/api/racks', (req, res) => handleRequest(req, res, () => AlmariService.getAllRacks()));
  app.post('/api/racks/create', (req, res) => handleRequest(req, res, () => AlmariService.createRack(req.body)));
  app.put('/api/racks/:id', (req, res) => handleRequest(req, res, () => AlmariService.updateRack(Number(req.params.id), req.body)));
  app.delete('/api/racks/:id', (req, res) => handleRequest(req, res, () => {
    AlmariService.deleteRack(Number(req.params.id));
    return true;
  }));

  // Sections (belong to Rack)
  app.get('/api/sections', (req, res) => handleRequest(req, res, () => SectionService.getAll()));
  app.get('/api/sections/rack/:rackId', (req, res) => handleRequest(req, res, () => SectionService.getByRack(Number(req.params.rackId))));
  app.post('/api/sections/create', (req, res) => handleRequest(req, res, () => SectionService.create(req.body)));
  app.put('/api/sections/:id', (req, res) => handleRequest(req, res, () => SectionService.update(Number(req.params.id), req.body)));
  app.delete('/api/sections/:id', (req, res) => handleRequest(req, res, () => SectionService.delete(Number(req.params.id))));

  // Saved Names (lookups)
  app.get('/api/lookups/:kind/search', (req, res) => handleRequest(req, res, () => LookupService.search(req.params.kind, String(req.query.q || ''))));
  app.get('/api/lookups/:kind', (req, res) => handleRequest(req, res, () => LookupService.list(req.params.kind)));
  app.post('/api/lookups/:kind/create', (req, res) => handleRequest(req, res, () => LookupService.create(req.params.kind, req.body.name)));
  app.put('/api/lookups/:kind/:id', (req, res) => handleRequest(req, res, () => LookupService.rename(req.params.kind, Number(req.params.id), req.body.name)));

  // Categories
  app.get('/api/categories', (req, res) => handleRequest(req, res, () => CategoryService.getAllCategories()));
  app.post('/api/categories/create', (req, res) => handleRequest(req, res, () => CategoryService.createCategory(req.body)));
  app.put('/api/categories/:id', (req, res) => handleRequest(req, res, () => CategoryService.updateCategory(Number(req.params.id), req.body)));
  app.delete('/api/categories/:id', (req, res) => handleRequest(req, res, () => CategoryService.deleteCategory(Number(req.params.id))));
  app.get('/api/subcategories/category/:categoryId', (req, res) => handleRequest(req, res, () => CategoryService.getSubCategoriesByCategory(Number(req.params.categoryId))));
  app.get('/api/subcategories', (req, res) => handleRequest(req, res, () => CategoryService.getAllSubCategories()));
  app.post('/api/subcategories/create', (req, res) => handleRequest(req, res, () => CategoryService.createSubCategory(req.body)));
  app.put('/api/subcategories/:id', (req, res) => handleRequest(req, res, () => CategoryService.updateSubCategory(Number(req.params.id), req.body)));
  app.delete('/api/subcategories/:id', (req, res) => handleRequest(req, res, () => CategoryService.deleteSubCategory(Number(req.params.id))));

  // Students
  app.post('/api/students', (req, res) => handleRequest(req, res, () => StudentService.getAll(req.body)));
  app.post('/api/students/create', (req, res) => handleRequest(req, res, () => StudentService.create(req.body)));
  app.post('/api/students/recycle', (req, res) => handleRequest(req, res, () => StudentService.recycleList(req.body)));
  app.post('/api/students/:id/delete', (req, res) => handleRequest(req, res, () => StudentService.delete(Number(req.params.id))));
  app.post('/api/students/:id/restore', (req, res) => handleRequest(req, res, () => StudentService.restore(Number(req.params.id))));
  app.post('/api/students/:id/purge', (req, res) => handleRequest(req, res, () => {
    StudentService.purge(Number(req.params.id));
    return true;
  }));
  app.put('/api/students/:id', (req, res) => handleRequest(req, res, () => StudentService.update(Number(req.params.id), req.body)));

  // Issues
  app.get('/api/issues/:id/items', (req, res) => handleRequest(req, res, () => IssueService.getIssueItems(Number(req.params.id))));
  app.post('/api/issues', (req, res) => handleRequest(req, res, () => IssueService.getAll(req.body)));
  app.post('/api/issues/create', (req, res) => handleRequest(req, res, () => IssueService.issueBook(req.body)));
  app.post('/api/issues/return', (req, res) => handleRequest(req, res, () => IssueService.returnBook(req.body)));
  app.post('/api/issues/renew', (req, res) => handleRequest(req, res, () => IssueService.renewIssue(req.body)));

  // Reservations (spec toggle: enable_reservation — hold on return)
  app.get('/api/reservations', (req, res) => handleRequest(req, res, () => ReservationService.getAll({
    book_id: req.query.book_id ? Number(req.query.book_id) : undefined,
    student_id: req.query.student_id ? Number(req.query.student_id) : undefined,
    status: (req.query.status as string) || 'pending',
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 50,
  })));
  app.post('/api/reservations/create', (req, res) => handleRequest(req, res, () => ReservationService.create(req.body)));
  app.post('/api/reservations/:id/cancel', (req, res) => handleRequest(req, res, () => ReservationService.cancel(Number(req.params.id))));
  app.post('/api/reservations/:id/fulfill', (req, res) => handleRequest(req, res, () => ReservationService.fulfill(Number(req.params.id))));

  // Backup
  app.post('/api/backup/create', (req, res) => handleRequest(req, res, () => BackupService.createBackup(AuthService.getCurrentUserId() ?? undefined)));
  app.get('/api/backup', (req, res) => handleRequest(req, res, () => BackupService.getAll()));
  app.post('/api/backup/restore', (req, res) => handleRequest(req, res, () => BackupService.restoreBackup(req.body.filepath)));
  app.post('/api/backup/export', (req, res) => handleRequest(req, res, () => BackupService.exportDatabase(req.body.exportPath)));

  // Settings
  app.get('/api/settings', (req, res) => handleRequest(req, res, () => SettingsService.getAll()));
  app.post('/api/settings', (req, res) => handleRequest(req, res, () => {
    SettingsService.updateMultiple(req.body);
    return true;
  }));

  console.log('[Server] Routes registered successfully');
}
