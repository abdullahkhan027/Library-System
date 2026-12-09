// ===========================
// IPC Channel Constants
// ===========================

export const IPC_CHANNELS = {
  // Auth
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_GET_SESSION: 'auth:get-session',

  // Dashboard
  DASHBOARD_GET_STATS: 'dashboard:get-stats',

  // Books
  BOOKS_GET_ALL: 'books:get-all',
  BOOKS_GET_BY_ID: 'books:get-by-id',
  BOOKS_CREATE: 'books:create',
  BOOKS_UPDATE: 'books:update',
  BOOKS_DELETE: 'books:delete',
  BOOKS_SEARCH: 'books:search',
  BOOKS_GET_BARCODE: 'books:get-barcode',
  BOOKS_GET_CHILDREN: 'books:get-children',
  BOOKS_GET_ANCESTORS: 'books:get-ancestors',

  // Categories
  CATEGORIES_GET_ALL: 'categories:get-all',
  CATEGORIES_CREATE: 'categories:create',
  CATEGORIES_UPDATE: 'categories:update',
  CATEGORIES_DELETE: 'categories:delete',
  SUBCATEGORIES_GET_ALL: 'subcategories:get-all',
  SUBCATEGORIES_CREATE: 'subcategories:create',

  // Almari
  ALMARI_GET_ALL: 'almari:get-all',
  ALMARI_GET_BY_ID: 'almari:get-by-id',
  ALMARI_CREATE: 'almari:create',
  ALMARI_UPDATE: 'almari:update',
  ALMARI_DELETE: 'almari:delete',

  // Racks
  RACKS_GET_ALL: 'racks:get-all',
  RACKS_GET_BY_ALMARI: 'racks:get-by-almari',
  RACKS_UPDATE: 'racks:update',

  // Sections
  SECTIONS_GET_ALL: 'sections:get-all',
  SECTIONS_GET_BY_RACK: 'sections:get-by-rack',
  SECTIONS_CREATE: 'sections:create',
  SECTIONS_UPDATE: 'sections:update',
  SECTIONS_DELETE: 'sections:delete',

  // Saved Names (lookups)
  LOOKUPS_SEARCH: 'lookups:search',
  LOOKUPS_GET_ALL: 'lookups:get-all',
  LOOKUPS_CREATE: 'lookups:create',
  LOOKUPS_RENAME: 'lookups:rename',

  // Export
  EXPORT_PDF: 'export:pdf',

  // Serial number
  BOOKS_SERIAL_CHECK: 'books:serial-check',
  BOOKS_NEXT_BOOK_NUMBER: 'books:next-book-number',
  BOOKS_NEXT_COPY_NUMBER: 'books:next-copy-number',
  BOOKS_RECYCLE_LIST: 'books:recycle-list',
  BOOKS_RESTORE: 'books:restore',
  BOOKS_PURGE: 'books:purge',
  BOOKS_HISTORY: 'books:history',

  // Students
  STUDENTS_GET_ALL: 'students:get-all',
  STUDENTS_GET_BY_ID: 'students:get-by-id',
  STUDENTS_CREATE: 'students:create',
  STUDENTS_UPDATE: 'students:update',
  STUDENTS_DELETE: 'students:delete',
  STUDENTS_SEARCH: 'students:search',

  // Issues
  ISSUES_GET_ALL: 'issues:get-all',
  ISSUES_CREATE: 'issues:create',
  ISSUES_RETURN: 'issues:return',
  ISSUES_RENEW: 'issues:renew',
  ISSUES_GET_ITEMS: 'issues:get-items',
  ISSUES_GET_OVERDUE: 'issues:get-overdue',
  ISSUES_GET_BY_STUDENT: 'issues:get-by-student',

  // Reservations
  RESERVATIONS_GET_ALL: 'reservations:get-all',
  RESERVATIONS_CREATE: 'reservations:create',
  RESERVATIONS_CANCEL: 'reservations:cancel',
  RESERVATIONS_FULFILL: 'reservations:fulfill',

  // Students recycle
  STUDENTS_RECYCLE_LIST: 'students:recycle-list',
  STUDENTS_RESTORE: 'students:restore',
  STUDENTS_PURGE: 'students:purge',

  // Fines
  FINES_GET_ALL: 'fines:get-all',
  FINES_PAY: 'fines:pay',

  // Reports
  REPORTS_GENERATE: 'reports:generate',
  REPORTS_EXPORT: 'reports:export',

  // Users
  USERS_GET_ALL: 'users:get-all',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_RESET_PASSWORD: 'users:reset-password',

  // Backup
  BACKUP_CREATE: 'backup:create',
  BACKUP_RESTORE: 'backup:restore',
  BACKUP_GET_ALL: 'backup:get-all',
  BACKUP_EXPORT: 'backup:export-db',

  // Settings
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE: 'settings:update',

  // Notifications
  NOTIFICATIONS_GET_ALL: 'notifications:get-all',
  NOTIFICATIONS_MARK_READ: 'notifications:mark-read',
  NOTIFICATIONS_CLEAR: 'notifications:clear',

  // Audit Logs
  AUDIT_LOGS_GET_ALL: 'audit-logs:get-all',

  // Inventory
  INVENTORY_AUDIT: 'inventory:audit',
  INVENTORY_VERIFY_SHELF: 'inventory:verify-shelf',
} as const;

// Islamic Book Categories (preloaded)
export const ISLAMIC_CATEGORIES = [
  { name: 'Quran', name_ar: 'القرآن الكريم', name_ur: 'قرآن کریم' },
  { name: 'Tafsir', name_ar: 'التفسير', name_ur: 'تفسیر' },
  { name: 'Hadith', name_ar: 'الحديث', name_ur: 'حدیث' },
  { name: 'Usool Hadith', name_ar: 'أصول الحديث', name_ur: 'اصول حدیث' },
  { name: 'Fiqh', name_ar: 'الفقه', name_ur: 'فقہ' },
  { name: 'Usool Fiqh', name_ar: 'أصول الفقه', name_ur: 'اصول فقہ' },
  { name: 'Aqeedah', name_ar: 'العقيدة', name_ur: 'عقیدہ' },
  { name: 'Seerat', name_ar: 'السيرة', name_ur: 'سیرت' },
  { name: 'Tarikh', name_ar: 'التاريخ', name_ur: 'تاریخ' },
  { name: 'Arabic Grammar', name_ar: 'النحو والصرف', name_ur: 'عربی گرامر' },
  { name: 'Nahw', name_ar: 'النحو', name_ur: 'نحو' },
  { name: 'Sarf', name_ar: 'الصرف', name_ur: 'صرف' },
  { name: 'Balagha', name_ar: 'البلاغة', name_ur: 'بلاغت' },
  { name: 'Islamic Economics', name_ar: 'الاقتصاد الإسلامي', name_ur: 'اسلامی معاشیات' },
  { name: 'Comparative Religion', name_ar: 'مقارنة الأديان', name_ur: 'تقابل ادیان' },
  { name: 'Fatwa', name_ar: 'الفتاوى', name_ur: 'فتاویٰ' },
  { name: 'Tasawwuf', name_ar: 'التصوف', name_ur: 'تصوف' },
  { name: 'Logic', name_ar: 'المنطق', name_ur: 'منطق' },
  { name: 'Philosophy', name_ar: 'الفلسفة', name_ur: 'فلسفہ' },
  { name: 'Research', name_ar: 'البحث العلمي', name_ur: 'تحقیق' },
  { name: 'General Books', name_ar: 'كتب عامة', name_ur: 'عام کتب' },
] as const;

export const BOOK_TYPES: { value: string; label: string; label_ur?: string; icon?: string }[] = [
  { value: 'single', label: 'Single Book', label_ur: 'واحد کتاب' },
  { value: 'collection', label: 'Collection', label_ur: 'مجموعہ' },
  { value: 'jild', label: 'Jild / Volume', label_ur: 'جلد' },
  { value: 'kitaab', label: 'Kitaab / Internal Book', label_ur: 'اندرونی کتاب' },
];

export const BOOK_STATUSES: { value: string; label: string; label_ur?: string; color: string }[] = [
  { value: 'available', label: 'Available', label_ur: 'دستیاب', color: 'emerald' },
  { value: 'issued', label: 'Issued', label_ur: 'ادا شدہ', color: 'blue' },
  { value: 'unavailable', label: 'Unavailable', label_ur: 'غیر دستیاب', color: 'red' },
  { value: 'lost', label: 'Lost', label_ur: 'گم شدہ', color: 'red' },
  { value: 'damaged', label: 'Damaged', label_ur: 'خراب', color: 'amber' },
  { value: 'reserved', label: 'Reserved', label_ur: 'مخصوص', color: 'purple' },
];

export const BOOK_CONDITIONS: { value: string; label: string; label_ur?: string }[] = [
  { value: 'good', label: 'Good', label_ur: 'اچھی' },
  { value: 'acceptable', label: 'Acceptable', label_ur: 'قابل قبول' },
  { value: 'bad', label: 'Bad', label_ur: 'خراب' },
];

export const RESEARCH_STATUSES: { value: string; label: string; label_ur?: string }[] = [
  { value: '1', label: 'Verified', label_ur: 'مُحَقَّق — تصدیق شدہ' },
  { value: '0', label: 'Not Verified', label_ur: 'غیر مُحَقَّق — غیر تصدیق شدہ' },
];

/** Returns the English label (Urdu labels are no longer rendered in the UI). */
export const biLabel = (o: { label: string; label_ur?: string }) => o.label;

export const LANGUAGES = [
  'Arabic', 'Urdu', 'English', 'Persian', 'Turkish', 'Malay', 'Bengali', 'Other'
] as const;

export const STUDENT_STATUSES = [
  { value: 'active', label: 'Active', label_ur: 'فعال', color: 'emerald' },
  { value: 'inactive', label: 'Inactive', label_ur: 'غیر فعال', color: 'gray' },
  { value: 'graduated', label: 'Graduated', label_ur: 'فارغ التحصیل', color: 'blue' },
] as const;
