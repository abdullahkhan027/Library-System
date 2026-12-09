// ===========================
// Migration 018: Physical copies (book_copies)
// Each physical copy of a Jild/title gets its own row with its own shelf
// location (Almari / Rack / Section) and status. Existing count-based copies
// are materialised, open loans are linked to the exact copy they were issued
// from, and rack usage is recalculated per physical copy.
// Additive only: no books rows are changed except mirrored counts.
// ===========================
import Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, name: string, def: string): void {
  const cols = db.prepare(`PRAGMA table_info('${table}')`).all().map((r: any) => r.name);
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

const VALID_CONDITIONS = ['good', 'acceptable', 'bad'];

export function runMigration018(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('018_book_copies')) return;

  console.log('[DB] Applying migration: 018_book_copies...');

  db.transaction(() => {
    // --- 1. Per-copy table ---
    db.exec(`
      CREATE TABLE IF NOT EXISTS book_copies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id INTEGER NOT NULL,
        copy_number INTEGER NOT NULL,
        almari_id INTEGER,
        rack_id INTEGER,
        section_id INTEGER,
        position_number INTEGER,
        status TEXT NOT NULL DEFAULT 'available'
          CHECK(status IN ('available','issued','lost','damaged','reserved','unavailable')),
        condition TEXT NOT NULL DEFAULT 'good'
          CHECK(condition IN ('good','acceptable','bad')),
        notes TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
        FOREIGN KEY (almari_id) REFERENCES almari(id),
        FOREIGN KEY (rack_id) REFERENCES racks(id),
        FOREIGN KEY (section_id) REFERENCES sections(id),
        UNIQUE(book_id, copy_number)
      );
    `);
    db.exec('CREATE INDEX IF NOT EXISTS idx_book_copies_book ON book_copies(book_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_book_copies_rack ON book_copies(rack_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_book_copies_status ON book_copies(status)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_book_copies_almari ON book_copies(almari_id)');

    // --- 2. Loan lines + movement history reference the physical copy ---
    ensureColumn(db, 'issue_items', 'copy_id', 'INTEGER DEFAULT NULL');
    ensureColumn(db, 'book_movements', 'copy_id', 'INTEGER DEFAULT NULL');
    db.exec('CREATE INDEX IF NOT EXISTS idx_issue_items_copy ON issue_items(copy_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_book_movements_copy ON book_movements(copy_id)');

    // --- 3. Materialise copies for every existing physical book row ---
    // Collection parents are containers (no shelf, not borrowable) and get no
    // copies. Soft-deleted rows are included so restoring from the Recycle Bin
    // keeps its physical copies intact.
    const rows = db.prepare(`
      SELECT id, total_copies, status, condition, almari_id, rack_id, section_id, position_number
      FROM books
      WHERE total_copies > 0
        AND COALESCE(book_type, 'single') != 'collection'
      ORDER BY id ASC
    `).all() as any[];

    const hasCopies = db.prepare('SELECT COUNT(*) as c FROM book_copies WHERE book_id = ?');
    const openItems = db.prepare(
      "SELECT id FROM issue_items WHERE book_id = ? AND status = 'issued' ORDER BY id ASC"
    );
    const insertCopy = db.prepare(`
      INSERT INTO book_copies
        (book_id, copy_number, almari_id, rack_id, section_id, position_number, status, condition, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '')
    `);
    const linkItem = db.prepare('UPDATE issue_items SET copy_id = ? WHERE id = ?');

    for (const row of rows) {
      if ((hasCopies.get(row.id) as any).c > 0) continue;

      const total = Math.max(1, Number(row.total_copies) || 1);
      const items = openItems.all(row.id).slice(0, total) as any[];
      const condition = VALID_CONDITIONS.includes(String(row.condition)) ? String(row.condition) : 'good';

      for (let n = 1; n <= total; n++) {
        const issued = n <= items.length;
        const status = issued ? 'issued' : row.status === 'lost' ? 'lost' : 'available';
        const copyId = insertCopy.run(
          row.id,
          n,
          row.almari_id ?? null,
          row.rack_id ?? null,
          row.section_id ?? null,
          row.position_number ?? null,
          status,
          condition
        ).lastInsertRowid as number;
        if (issued) linkItem.run(copyId, items[n - 1].id);
      }
    }

    // --- 4. Rack usage now counts physical copies (live, non-lost) ---
    db.exec(`
      UPDATE racks SET current_count = (
        SELECT COUNT(*)
        FROM book_copies bc
        JOIN books b ON b.id = bc.book_id
        WHERE bc.rack_id = racks.id
          AND b.is_deleted = 0
          AND bc.status != 'lost'
      )
    `);

    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('018_book_copies');
  })();

  console.log('[DB] Migration 018_book_copies applied successfully');
}
