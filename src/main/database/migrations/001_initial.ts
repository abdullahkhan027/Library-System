// ===========================
// Database Schema Migration 001
// ===========================
import Database from 'better-sqlite3';

export function runMigrations(db: Database.Database): void {
  console.log('[DB] Running migrations...');

  // Create migrations tracking table
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('001_initial')) {
    console.log('[DB] Applying migration: 001_initial');
    db.transaction(() => {
      // Users table
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL DEFAULT '',
          email TEXT DEFAULT '',
          phone TEXT DEFAULT '',
          role TEXT NOT NULL DEFAULT 'librarian' CHECK(role IN ('admin', 'librarian')),
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now'))
        );
      `);

      // Categories table
      db.exec(`
        CREATE TABLE IF NOT EXISTS categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          name_ar TEXT DEFAULT '',
          name_ur TEXT DEFAULT '',
          description TEXT DEFAULT '',
          sort_order INTEGER DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1
        );
      `);

      // Sub Categories table
      db.exec(`
        CREATE TABLE IF NOT EXISTS sub_categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          category_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          name_ar TEXT DEFAULT '',
          name_ur TEXT DEFAULT '',
          FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
        );
      `);

      // Almari table
      db.exec(`
        CREATE TABLE IF NOT EXISTS almari (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          almari_number TEXT NOT NULL UNIQUE,
          description TEXT DEFAULT '',
          total_racks INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT DEFAULT (datetime('now'))
        );
      `);

      // Racks table
      db.exec(`
        CREATE TABLE IF NOT EXISTS racks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          almari_id INTEGER NOT NULL,
          rack_number TEXT NOT NULL,
          label TEXT DEFAULT '',
          capacity INTEGER DEFAULT 50,
          current_count INTEGER DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          FOREIGN KEY (almari_id) REFERENCES almari(id) ON DELETE CASCADE,
          UNIQUE(almari_id, rack_number)
        );
      `);

      // Books table
      db.exec(`
        CREATE TABLE IF NOT EXISTS books (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          accession_number TEXT NOT NULL UNIQUE,
          isbn TEXT DEFAULT '',
          title TEXT NOT NULL,
          title_ar TEXT DEFAULT '',
          title_ur TEXT DEFAULT '',
          author TEXT DEFAULT '',
          translator TEXT DEFAULT '',
          publisher TEXT DEFAULT '',
          edition TEXT DEFAULT '',
          language TEXT DEFAULT 'Arabic',
          category_id INTEGER,
          sub_category_id INTEGER,
          volume_number INTEGER,
          part_number INTEGER,
          pages INTEGER,
          publication_year INTEGER,
          purchase_date TEXT,
          purchase_price REAL DEFAULT 0,
          condition TEXT DEFAULT 'new' CHECK(condition IN ('new','good','fair','poor','damaged')),
          description TEXT DEFAULT '',
          keywords TEXT DEFAULT '',
          almari_id INTEGER,
          rack_id INTEGER,
          position_number INTEGER,
          barcode TEXT UNIQUE,
          qr_code TEXT DEFAULT '',
          cover_image TEXT,
          pdf_path TEXT,
          status TEXT DEFAULT 'available' CHECK(status IN ('available','issued','lost','damaged','reserved')),
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (category_id) REFERENCES categories(id),
          FOREIGN KEY (sub_category_id) REFERENCES sub_categories(id),
          FOREIGN KEY (almari_id) REFERENCES almari(id),
          FOREIGN KEY (rack_id) REFERENCES racks(id)
        );
      `);

      // Students table
      db.exec(`
        CREATE TABLE IF NOT EXISTS students (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id TEXT NOT NULL UNIQUE,
          admission_number TEXT DEFAULT '',
          name TEXT NOT NULL,
          father_name TEXT DEFAULT '',
          class_name TEXT DEFAULT '',
          course TEXT DEFAULT '',
          phone TEXT DEFAULT '',
          cnic TEXT DEFAULT '',
          address TEXT DEFAULT '',
          photo TEXT,
          joining_date TEXT DEFAULT (date('now')),
          status TEXT DEFAULT 'active' CHECK(status IN ('active','inactive','graduated')),
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now'))
        );
      `);

      // Issues table
      db.exec(`
        CREATE TABLE IF NOT EXISTS issues (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          issue_id TEXT NOT NULL UNIQUE,
          student_id INTEGER NOT NULL,
          book_id INTEGER NOT NULL,
          issue_date TEXT DEFAULT (date('now')),
          expected_return_date TEXT NOT NULL,
          fine_per_day REAL DEFAULT 0,
          notes TEXT DEFAULT '',
          status TEXT DEFAULT 'issued' CHECK(status IN ('issued','returned','overdue','lost')),
          issued_by INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (student_id) REFERENCES students(id),
          FOREIGN KEY (book_id) REFERENCES books(id),
          FOREIGN KEY (issued_by) REFERENCES users(id)
        );
      `);

      // Returns table
      db.exec(`
        CREATE TABLE IF NOT EXISTS returns (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          issue_id INTEGER NOT NULL UNIQUE,
          return_date TEXT DEFAULT (date('now')),
          days_overdue INTEGER DEFAULT 0,
          condition_on_return TEXT DEFAULT 'good',
          damage_notes TEXT DEFAULT '',
          lost_notes TEXT DEFAULT '',
          fine_amount REAL DEFAULT 0,
          received_by INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (issue_id) REFERENCES issues(id),
          FOREIGN KEY (received_by) REFERENCES users(id)
        );
      `);

      // Reservations table
      db.exec(`
        CREATE TABLE IF NOT EXISTS reservations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id INTEGER NOT NULL,
          book_id INTEGER NOT NULL,
          reservation_date TEXT DEFAULT (date('now')),
          queue_position INTEGER DEFAULT 1,
          status TEXT DEFAULT 'pending' CHECK(status IN ('pending','fulfilled','cancelled')),
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (student_id) REFERENCES students(id),
          FOREIGN KEY (book_id) REFERENCES books(id)
        );
      `);

      // Fines table
      db.exec(`
        CREATE TABLE IF NOT EXISTS fines (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          issue_id INTEGER NOT NULL,
          student_id INTEGER NOT NULL,
          amount REAL NOT NULL DEFAULT 0,
          reason TEXT DEFAULT '',
          is_paid INTEGER NOT NULL DEFAULT 0,
          paid_date TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (issue_id) REFERENCES issues(id),
          FOREIGN KEY (student_id) REFERENCES students(id)
        );
      `);

      // Audit logs table
      db.exec(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER,
          old_value TEXT,
          new_value TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (user_id) REFERENCES users(id)
        );
      `);

      // Notifications table
      db.exec(`
        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          message TEXT DEFAULT '',
          is_read INTEGER NOT NULL DEFAULT 0,
          target_user_id INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (target_user_id) REFERENCES users(id)
        );
      `);

      // Settings table
      db.exec(`
        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT NOT NULL UNIQUE,
          value TEXT DEFAULT '',
          description TEXT DEFAULT ''
        );
      `);

      // Backups table
      db.exec(`
        CREATE TABLE IF NOT EXISTS backups (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          filename TEXT NOT NULL,
          filepath TEXT NOT NULL,
          file_size INTEGER DEFAULT 0,
          created_by INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (created_by) REFERENCES users(id)
        );
      `);

      // Book movements table
      db.exec(`
        CREATE TABLE IF NOT EXISTS book_movements (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          book_id INTEGER NOT NULL,
          from_almari_id INTEGER,
          from_rack_id INTEGER,
          from_position INTEGER,
          to_almari_id INTEGER NOT NULL,
          to_rack_id INTEGER NOT NULL,
          to_position INTEGER,
          moved_by INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (book_id) REFERENCES books(id),
          FOREIGN KEY (from_almari_id) REFERENCES almari(id),
          FOREIGN KEY (from_rack_id) REFERENCES racks(id),
          FOREIGN KEY (to_almari_id) REFERENCES almari(id),
          FOREIGN KEY (to_rack_id) REFERENCES racks(id),
          FOREIGN KEY (moved_by) REFERENCES users(id)
        );
      `);

      // ===========================
      // Full-Text Search (FTS5)
      // ===========================
      db.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
          title, title_ar, title_ur, author, publisher, isbn,
          accession_number, keywords, description,
          content='books',
          content_rowid='id'
        );
      `);

      // Triggers to keep FTS in sync
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS books_ai AFTER INSERT ON books BEGIN
          INSERT INTO books_fts(rowid, title, title_ar, title_ur, author, publisher, isbn, accession_number, keywords, description)
          VALUES (new.id, new.title, new.title_ar, new.title_ur, new.author, new.publisher, new.isbn, new.accession_number, new.keywords, new.description);
        END;
      `);

      db.exec(`
        CREATE TRIGGER IF NOT EXISTS books_ad AFTER DELETE ON books BEGIN
          INSERT INTO books_fts(books_fts, rowid, title, title_ar, title_ur, author, publisher, isbn, accession_number, keywords, description)
          VALUES ('delete', old.id, old.title, old.title_ar, old.title_ur, old.author, old.publisher, old.isbn, old.accession_number, old.keywords, old.description);
        END;
      `);

      db.exec(`
        CREATE TRIGGER IF NOT EXISTS books_au AFTER UPDATE ON books BEGIN
          INSERT INTO books_fts(books_fts, rowid, title, title_ar, title_ur, author, publisher, isbn, accession_number, keywords, description)
          VALUES ('delete', old.id, old.title, old.title_ar, old.title_ur, old.author, old.publisher, old.isbn, old.accession_number, old.keywords, old.description);
          INSERT INTO books_fts(rowid, title, title_ar, title_ur, author, publisher, isbn, accession_number, keywords, description)
          VALUES (new.id, new.title, new.title_ar, new.title_ur, new.author, new.publisher, new.isbn, new.accession_number, new.keywords, new.description);
        END;
      `);

      // ===========================
      // Indexes
      // ===========================
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
        CREATE INDEX IF NOT EXISTS idx_books_category ON books(category_id);
        CREATE INDEX IF NOT EXISTS idx_books_almari ON books(almari_id);
        CREATE INDEX IF NOT EXISTS idx_books_rack ON books(rack_id);
        CREATE INDEX IF NOT EXISTS idx_books_barcode ON books(barcode);
        CREATE INDEX IF NOT EXISTS idx_books_isbn ON books(isbn);
        CREATE INDEX IF NOT EXISTS idx_books_accession ON books(accession_number);
        
        CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
        CREATE INDEX IF NOT EXISTS idx_students_name ON students(name);
        CREATE INDEX IF NOT EXISTS idx_students_sid ON students(student_id);
        
        CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
        CREATE INDEX IF NOT EXISTS idx_issues_student ON issues(student_id);
        CREATE INDEX IF NOT EXISTS idx_issues_book ON issues(book_id);
        CREATE INDEX IF NOT EXISTS idx_issues_date ON issues(issue_date);
        
        CREATE INDEX IF NOT EXISTS idx_racks_almari ON racks(almari_id);
        
        CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
        
        CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(target_user_id, is_read);
        CREATE INDEX IF NOT EXISTS idx_reservations_book ON reservations(book_id, status);
        CREATE INDEX IF NOT EXISTS idx_fines_student ON fines(student_id, is_paid);
      `);

      // Record migration
      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('001_initial');
    })();

    console.log('[DB] Migration 001_initial applied successfully');
  }
}
