// ===========================
// Migration 012: Serial integrity + lost indexes + change-history field
// - 010 rebuilt `books` and only recreated the 001-era indexes, so the 009
//   indexes (deleted / book_number / section) are missing everywhere.
// - Serial numbers must be unique per MAIN CATEGORY (book numbers run
//   continuously across a category's subcategories), so back the rule with a
//   partial unique index after defensively renumbering any collision.
// - audit_logs gained a `field` column so change history can name the field
//   that changed (serial number, category, rack, section, condition).
// Additive only: no rows dropped, no columns removed.
// ===========================
import Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, name: string, def: string): void {
  const cols = db.prepare(`PRAGMA table_info('${table}')`).all().map((r: any) => r.name);
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

export function runMigration012(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('012_serial_integrity')) return;

  console.log('[DB] Applying migration: 012_serial_integrity...');

  db.transaction(() => {
    // ===========================
    // 1. Change history: which field changed
    // ===========================
    ensureColumn(db, 'audit_logs', 'field', "TEXT DEFAULT ''");

    // ===========================
    // 2. Indexes lost when 010 rebuilt `books`
    // ===========================
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_deleted ON books(is_deleted)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_book_number ON books(category_id, book_number)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_books_section ON books(section_id)');

    // ===========================
    // 3. Defensive renumber of duplicate book numbers within a category.
    //    Only root, non-deleted copies take part in serial numbering.
    //    Every adjustment is written to change history before it happens.
    // ===========================
    const categories = db
      .prepare('SELECT DISTINCT category_id FROM books WHERE parent_book_id IS NULL AND is_deleted = 0')
      .all() as any[];

    const renumber = db.prepare('UPDATE books SET book_number = ?, updated_at = datetime(\'now\') WHERE id = ?');
    const logChange = db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, field, old_value, new_value)
      VALUES (NULL, 'field_change', 'book', ?, 'book_number', ?, ?)
    `);

    for (const g of categories) {
      const where = g.category_id === null ? 'category_id IS NULL' : 'category_id = ?';
      const params = g.category_id === null ? [] : [g.category_id];

      const rows = db
        .prepare(`
          SELECT id, book_number FROM books
          WHERE parent_book_id IS NULL AND is_deleted = 0 AND book_number IS NOT NULL AND ${where}
          ORDER BY book_number ASC, id ASC
        `)
        .all(...params) as any[];

      const seen = new Set<number>();
      let maxNum = 0;
      for (const r of rows) maxNum = Math.max(maxNum, r.book_number);

      for (const r of rows) {
        if (seen.has(r.book_number)) {
          maxNum += 1;
          logChange.run(r.id, r.book_number, maxNum);
          renumber.run(maxNum, r.id);
          console.log(
            `  [012] renumbered book #${r.id} ${r.book_number} -> ${maxNum} (duplicate in category ${g.category_id ?? 'null'})`
          );
        }
        seen.add(r.book_number);
      }
    }

    // ===========================
    // 4. Unique serial per main category (root, live copies only)
    // ===========================
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_books_serial
      ON books(category_id, book_number)
      WHERE is_deleted = 0 AND parent_book_id IS NULL
    `);

    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('012_serial_integrity');
  })();

  console.log('[DB] Migration 012_serial_integrity applied successfully');
}
