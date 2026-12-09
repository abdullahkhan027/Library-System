// ===========================
// Madrasa Library Management System
// Shared Type Definitions
// ===========================

// --- User & Auth ---
export interface User {
  id: number;
  username: string;
  password_hash?: string;
  full_name: string;
  email: string;
  phone: string;
  role: 'admin' | 'librarian';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthSession {
  user: Omit<User, 'password_hash'>;
  token: string;
  loginTime: string;
}

// --- Category ---
export interface Category {
  id: number;
  name: string;
  name_ar: string;
  name_ur: string;
  description: string;
  sort_order: number;
  category_number: number | null;
  is_active: boolean;
}

export interface SubCategory {
  id: number;
  category_id: number;
  name: string;
  name_ar: string;
  name_ur: string;
  seq: number | null;
  // Joined
  category_number?: number;
  sub_code?: string;
}

// --- Saved Names (Book Titles / Authors / Publishers) ---
export type LookupKind = 'title' | 'author' | 'publisher';

export interface NameLookup {
  id: number;
  name: string;
  name_norm: string;
  created_at: string;
}

// --- Almari & Rack ---
export interface Almari {
  id: number;
  name: string;
  almari_number: string;
  description: string;
  total_racks: number;
  is_active: boolean;
  created_at: string;
}

export interface Rack {
  id: number;
  almari_id: number;
  rack_number: string;
  label: string;
  capacity: number;
  current_count: number;
  is_active: boolean;
  // Joined fields
  almari_name?: string;
  almari_number?: string;
}

// --- Section (belongs to a Rack) ---
export interface Section {
  id: number;
  rack_id: number;
  section_number: string;
  label: string;
  is_active: boolean;
  created_at: string;
  // Joined fields
  rack_number?: string;
  almari_name?: string;
  almari_number?: string;
}

// --- Book ---
export type BookStatus = 'available' | 'issued' | 'lost' | 'damaged' | 'reserved' | 'unavailable';
export type BookCondition = 'good' | 'acceptable' | 'bad';
export type BookType = 'single' | 'collection' | 'jild' | 'kitaab';

export interface Book {
  id: number;
  accession_number: string;
  isbn: string;
  title: string;
  title_ar: string;
  title_ur: string;
  author: string;
  translator: string;
  publisher: string;
  edition: string;
  language: string;
  category_id: number;
  sub_category_id: number | null;
  volume_number: number | null;
  part_number: number | null;
  parent_book_id: number | null;
  is_multi_volume: number;
  total_volumes: number;
  book_type: BookType;
  is_borrowable: number;
  section_number: number | null;
  pages: number | null;
  publication_year: number | null;
  total_copies: number;
  available_copies: number;
  good_copies: number;
  bad_copies: number;
  is_verified: number;
  verified_by: string;
  purchase_date: string | null;
  purchase_price: number | null;
  condition: BookCondition;
  description: string;
  keywords: string;
  almari_id: number;
  rack_id: number;
  section_id: number | null;
  position_number: number | null;
  barcode: string;
  qr_code: string;
  cover_image: string | null;
  placement_image: string | null;
  pdf_path: string | null;
  status: BookStatus;
  book_number: number | null;
  copy_number: number;
  title_norm: string;
  author_norm: string;
  publisher_norm: string;
  is_deleted: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  category_name?: string;
  sub_category_name?: string;
  category_number?: number | null;
  sub_seq?: number | null;
  almari_name?: string;
  almari_number?: string;
  rack_number?: string;
  section_label?: string;
  parent_book_title?: string;
  // Hierarchy
  children?: Book[];
  ancestor_titles?: string;
}

// --- Student ---
export type StudentStatus = 'active' | 'inactive' | 'graduated';

export interface Student {
  id: number;
  student_id: string;
  admission_number: string;
  name: string;
  father_name: string;
  class_name: string;
  course: string;
  phone: string;
  cnic: string;
  address: string;
  note: string;
  photo: string | null;
  joining_date: string;
  status: StudentStatus;
  is_deleted: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

// --- Physical Copy (one row per copy of a book/Jild) ---
export interface BookCopy {
  id: number;
  book_id: number;
  copy_number: number;
  almari_id: number | null;
  rack_id: number | null;
  section_id: number | null;
  position_number: number | null;
  status: BookStatus;
  condition: BookCondition;
  notes: string;
  created_at: string;
  updated_at: string;
  // Joined fields
  book_title?: string;
  book_accession?: string;
  volume_number?: number | null;
  almari_name?: string;
  almari_number?: string;
  rack_number?: string;
  section_label?: string;
  issued_to?: string;
  issued_at?: string;
  due_date?: string;
}

// --- Issue ---
export type IssueStatus = 'issued' | 'returned' | 'overdue' | 'lost';

export interface Issue {
  id: number;
  issue_id: string;
  student_id: number;
  book_id: number;
  issue_date: string;
  expected_return_date: string;
  fine_per_day: number;
  notes: string;
  status: IssueStatus;
  issued_by: number;
  renew_count: number;
  last_renewed_at: string | null;
  created_at: string;
  // Joined fields
  student_name?: string;
  student_sid?: string;
  book_title?: string;
  book_accession?: string;
  issued_by_name?: string;
  days_overdue?: number;
  items?: IssueItem[];
}

// --- Issue Item (one line per volume, or per book if single-volume) ---
export type IssueItemStatus = 'issued' | 'returned' | 'lost';

export interface IssueItem {
  id: number;
  issue_id: number;
  book_id: number;
  copy_id: number | null;
  copy_number?: number | null;
  volume_number: number | null;
  return_date: string | null;
  condition_at_issue: string;
  condition_at_return: string;
  status: IssueItemStatus;
  created_at: string;
  // Joined fields
  book_title?: string;
  book_accession?: string;
  book_condition?: string;
  volume_label?: string;
  copy_label?: string;
  rack_number?: string;
  section_label?: string;
  almari_name?: string;
}

// --- Return ---
export interface Return {
  id: number;
  issue_id: number;
  return_date: string;
  days_overdue: number;
  condition_on_return: string;
  damage_notes: string;
  lost_notes: string;
  fine_amount: number;
  received_by: number;
  created_at: string;
}

// --- Reservation ---
export type ReservationStatus = 'pending' | 'fulfilled' | 'cancelled';

export interface Reservation {
  id: number;
  student_id: number;
  book_id: number;
  reservation_date: string;
  queue_position: number;
  status: ReservationStatus;
  created_at: string;
  // Joined
  student_name?: string;
  book_title?: string;
}

// --- Fine ---
export interface Fine {
  id: number;
  issue_id: number;
  student_id: number;
  amount: number;
  reason: string;
  is_paid: boolean;
  paid_date: string | null;
  created_at: string;
  // Joined
  student_name?: string;
  book_title?: string;
}

// --- Audit Log ---
export interface AuditLog {
  id: number;
  user_id: number;
  action: string;
  entity_type: string;
  entity_id: number;
  field: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  // Joined
  user_name?: string;
}

// --- Notification ---
export interface Notification {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  target_user_id: number | null;
  created_at: string;
}

// --- Settings ---
export interface Setting {
  id: number;
  key: string;
  value: string;
  description: string;
}

// --- Backup ---
export interface Backup {
  id: number;
  filename: string;
  filepath: string;
  file_size: number;
  created_by: number;
  created_at: string;
}

// --- Book Movement ---
export interface BookMovement {
  id: number;
  book_id: number;
  from_almari_id: number | null;
  from_rack_id: number | null;
  from_position: number | null;
  to_almari_id: number;
  to_rack_id: number;
  to_position: number | null;
  moved_by: number;
  created_at: string;
}

// --- Dashboard Stats ---
export interface DashboardStats {
  totalBooks: number;
  totalCopies: number;
  totalVolumes: number;
  issuedCurrently: number;
  availableCopies: number;
  availableBooks: number;
  issuedBooks: number;
  issuedToday: number;
  overdueBooks: number;
  totalStudents: number;
  totalAlmari: number;
  totalRacks: number;
  booksReturnedToday: number;
  recentlyAddedBooks: Book[];
  recentlyIssuedBooks: Issue[];
  categoryDistribution: { name: string; count: number }[];
  monthlyIssues: { month: string; issues: number; returns: number }[];
}

export interface DashboardNotification {
  type: 'overdue' | 'due_soon';
  issue_id: number;
  member_name: string;
  member_number?: string | null;
  book_title: string;
  accession_number?: string | null;
  due_date: string;
  days: number;
}

// --- API Response ---
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// --- Pagination ---
export interface PaginatedRequest {
  page: number;
  limit: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filters?: Record<string, string | number | boolean>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
