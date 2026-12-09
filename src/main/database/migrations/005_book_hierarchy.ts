import Database from 'better-sqlite3';

export function runMigration005(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('005_book_hierarchy')) {
    console.log('[DB] Applying migration: 005_book_hierarchy');

    db.transaction(() => {
      const existingColumns = db.prepare("PRAGMA table_info('books')").all().map((r: any) => r.name);

      if (!existingColumns.includes('book_type')) {
        db.exec(`ALTER TABLE books ADD COLUMN book_type TEXT DEFAULT 'single'`);
      }
      if (!existingColumns.includes('is_borrowable')) {
        db.exec(`ALTER TABLE books ADD COLUMN is_borrowable INTEGER DEFAULT 1`);
      }
      if (!existingColumns.includes('section_number')) {
        db.exec(`ALTER TABLE books ADD COLUMN section_number INTEGER DEFAULT NULL`);
      }

      // Backfill book_type from existing data
      db.exec(`
        UPDATE books SET book_type = 'collection', is_borrowable = 0
        WHERE is_multi_volume = 1 AND (book_type IS NULL OR book_type = 'single')
      `);
      db.exec(`
        UPDATE books SET book_type = 'jild', is_borrowable = 1
        WHERE parent_book_id IS NOT NULL AND (book_type IS NULL OR book_type = 'single')
      `);
      db.exec(`
        UPDATE books SET book_type = 'single', is_borrowable = 1
        WHERE book_type IS NULL
      `);

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('005_book_hierarchy');
    })();

    console.log('[DB] Migration 005_book_hierarchy applied successfully');
  }
}
