// ===========================
// Migration 010: Rebuild `books` table for the 3-value condition CHECK
// (SQLite cannot ALTER a CHECK constraint). Preserves every row and column,
// remaps condition values, recreates triggers/indexes, rebuilds FTS.
// ===========================
import Database from 'better-sqlite3';

const CONDITION_MAP_SQL = `CASE
  WHEN "condition" = 'fair' THEN 'acceptable'
  WHEN "condition" IN ('poor', 'damaged') THEN 'bad'
  ELSE 'good'
END`;

export function runMigration010(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('010_condition_rebuild')) return;

  console.log('[DB] Applying migration: 010_condition_rebuild (books table rebuild)...');

  const fkWasOn = db.pragma('foreign_keys', { simple: true });
  db.pragma('foreign_keys = OFF');

  try {
    db.transaction(() => {
      const cols = db.prepare('PRAGMA table_info(books)').all() as any[];

      const columnDefs = cols.map((c: any) => {
        // Preserve column-level constraints that PRAGMA table_info does not expose
        if (c.name === 'id') return 'id INTEGER PRIMARY KEY AUTOINCREMENT';
        if (c.name === 'accession_number') return 'accession_number TEXT NOT NULL UNIQUE';
        if (c.name === 'barcode') return 'barcode TEXT UNIQUE';
        if (c.name === 'condition') return "condition TEXT DEFAULT 'good' CHECK(condition IN ('good','acceptable','bad'))";
        if (c.name === 'status') return "status TEXT DEFAULT 'available' CHECK(status IN ('available','issued','lost','damaged','reserved','unavailable'))";

        let def = `"${c.name}"`;
        if (c.type) def += ` ${c.type}`;
        if (c.notnull) def += ' NOT NULL';
        // table_info strips the outer parentheses from expressions like (datetime('now')),
        // and DEFAULT datetime('now') is invalid — always wrap.
        if (c.dflt_value !== null && c.dflt_value !== undefined) def += ` DEFAULT (${c.dflt_value})`;
        return def;
      });

      const fkClause = `
        FOREIGN KEY (category_id) REFERENCES categories(id),
        FOREIGN KEY (sub_category_id) REFERENCES sub_categories(id),
        FOREIGN KEY (almari_id) REFERENCES almari(id),
        FOREIGN KEY (rack_id) REFERENCES racks(id),
        FOREIGN KEY (section_id) REFERENCES sections(id)
      `;

      // Drop FTS triggers before touching the table
      db.exec('DROP TRIGGER IF EXISTS books_ai');
      db.exec('DROP TRIGGER IF EXISTS books_ad');
      db.exec('DROP TRIGGER IF EXISTS books_au');

      db.exec(`CREATE TABLE books_new (${columnDefs.join(',\n  ')},\n  ${fkClause}\n)`);

      const names = cols.map((c: any) => c.name);
      const selectList = names
        .map((n: string) => (n === 'condition' ? CONDITION_MAP_SQL : n))
        .join(', ');
      db.exec(
        `INSERT INTO books_new (${names.map((n: string) => `"${n}"`).join(', ')}) SELECT ${selectList} FROM books`
      );

      db.exec('DROP TABLE books');
      db.exec('ALTER TABLE books_new RENAME TO books');

      // Recreate indexes (dropped with the old table)
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
        CREATE INDEX IF NOT EXISTS idx_books_category ON books(category_id);
        CREATE INDEX IF NOT EXISTS idx_books_almari ON books(almari_id);
        CREATE INDEX IF NOT EXISTS idx_books_rack ON books(rack_id);
        CREATE INDEX IF NOT EXISTS idx_books_barcode ON books(barcode);
        CREATE INDEX IF NOT EXISTS idx_books_isbn ON books(isbn);
        CREATE INDEX IF NOT EXISTS idx_books_accession ON books(accession_number);
      `);

      // Recreate FTS sync triggers (original column set; norms added in 011)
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

      // Resync FTS content after the table swap
      try {
        db.exec(`INSERT INTO books_fts(books_fts) VALUES('rebuild')`);
      } catch (e: any) {
        console.log(`[DB] FTS rebuild after table swap failed: ${e.message}`);
      }

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('010_condition_rebuild');
    })();
  } finally {
    if (fkWasOn) db.pragma('foreign_keys = ON');
  }

  console.log('[DB] Migration 010_condition_rebuild applied successfully');
}
