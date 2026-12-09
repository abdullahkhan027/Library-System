// ===========================
// Migration 009: Spec schema additions (additive only, preserves all data)
// - Category numbers, subcategory sequence
// - Sections (under Rack)
// - Book serial fields (book_number, copy_number), soft delete, norm columns
// - Saved-name lookup tables (book_titles / authors / publishers)
// - issue_items (per-volume loan lines) + issue renewal columns
// - Student note + soft delete
// - Feature-toggle settings keys
// ===========================
import Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, name: string, def: string): void {
  const cols = db.prepare(`PRAGMA table_info('${table}')`).all().map((r: any) => r.name);
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

export function runMigration009(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('009_schema_additions')) return;

  console.log('[DB] Applying migration: 009_schema_additions');

  db.transaction(() => {
    // --- Categories / Subcategories numbering ---
    ensureColumn(db, 'categories', 'category_number', 'INTEGER');
    ensureColumn(db, 'sub_categories', 'seq', 'INTEGER');

    // --- Sections (belong to a Rack) ---
    db.exec(`
      CREATE TABLE IF NOT EXISTS sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rack_id INTEGER NOT NULL,
        section_number TEXT NOT NULL,
        label TEXT DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (rack_id) REFERENCES racks(id) ON DELETE CASCADE,
        UNIQUE(rack_id, section_number)
      );
    `);

    // --- Books: serial, section, norms, soft delete ---
    ensureColumn(db, 'books', 'section_id', 'INTEGER DEFAULT NULL');
    ensureColumn(db, 'books', 'book_number', 'INTEGER DEFAULT NULL');
    ensureColumn(db, 'books', 'copy_number', 'INTEGER DEFAULT 1');
    ensureColumn(db, 'books', 'title_norm', "TEXT DEFAULT ''");
    ensureColumn(db, 'books', 'author_norm', "TEXT DEFAULT ''");
    ensureColumn(db, 'books', 'publisher_norm', "TEXT DEFAULT ''");
    ensureColumn(db, 'books', 'is_deleted', 'INTEGER DEFAULT 0');
    ensureColumn(db, 'books', 'deleted_at', 'TEXT DEFAULT NULL');

    // --- Students (members): note + soft delete ---
    ensureColumn(db, 'students', 'note', "TEXT DEFAULT ''");
    ensureColumn(db, 'students', 'is_deleted', 'INTEGER DEFAULT 0');
    ensureColumn(db, 'students', 'deleted_at', 'TEXT DEFAULT NULL');

    // --- Issues: renewal tracking ---
    ensureColumn(db, 'issues', 'renew_count', 'INTEGER DEFAULT 0');
    ensureColumn(db, 'issues', 'last_renewed_at', 'TEXT DEFAULT NULL');

    // --- Issue line items: one row per volume (or per book if single-volume) ---
    db.exec(`
      CREATE TABLE IF NOT EXISTS issue_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        issue_id INTEGER NOT NULL,
        book_id INTEGER NOT NULL,
        volume_number INTEGER,
        return_date TEXT,
        condition_at_issue TEXT DEFAULT '',
        condition_at_return TEXT DEFAULT '',
        status TEXT DEFAULT 'issued' CHECK(status IN ('issued','returned','lost')),
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (book_id) REFERENCES books(id)
      );
    `);

    // --- Saved name lookups (Book Names / Authors / Publishers) ---
    for (const table of ['book_titles', 'authors', 'publishers']) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          name_norm TEXT NOT NULL,
          created_at TEXT DEFAULT (datetime('now'))
        );
      `);
      db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_norm ON ${table}(name_norm)`);
    }

    // --- Indexes ---
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_deleted ON books(is_deleted)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_book_number ON books(category_id, book_number)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_section ON books(section_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_issue_items_issue ON issue_items(issue_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_issue_items_book ON issue_items(book_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_sections_rack ON sections(rack_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_students_deleted ON students(is_deleted)');

    // --- Feature toggle settings (INSERT OR IGNORE: seed.ts skips already-seeded DBs) ---
    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value, description) VALUES (?, ?, ?)');
    insertSetting.run('enable_subcategory', '1', 'Show subcategory fields and management');
    insertSetting.run('enable_book_image', '1', 'Show book image (cover / shelf) fields');
    insertSetting.run('enable_member_status', '1', 'Show member status field');
    insertSetting.run('enable_reservation', '0', 'Enable reservations (hold on return)');
    insertSetting.run('enable_notification', '1', 'Show due-soon / overdue notifications');
    insertSetting.run('enable_change_history', '1', 'Log book field changes (change history)');
    insertSetting.run('enable_qr', '0', 'QR code support (future feature)');

    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('009_schema_additions');
  })();

  console.log('[DB] Migration 009_schema_additions applied successfully');
}
