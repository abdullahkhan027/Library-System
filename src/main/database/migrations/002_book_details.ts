import Database from 'better-sqlite3';

export function runMigration002(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('002_book_details')) {
    console.log('[DB] Applying migration: 002_book_details');

    db.transaction(() => {
      const existingColumns = db.prepare("PRAGMA table_info('books')").all().map((r: any) => r.name);

      if (!existingColumns.includes('total_copies')) {
        db.exec(`ALTER TABLE books ADD COLUMN total_copies INTEGER DEFAULT 1`);
      }
      if (!existingColumns.includes('good_copies')) {
        db.exec(`ALTER TABLE books ADD COLUMN good_copies INTEGER DEFAULT 0`);
      }
      if (!existingColumns.includes('bad_copies')) {
        db.exec(`ALTER TABLE books ADD COLUMN bad_copies INTEGER DEFAULT 0`);
      }
      if (!existingColumns.includes('is_verified')) {
        db.exec(`ALTER TABLE books ADD COLUMN is_verified INTEGER DEFAULT 0`);
      }
      if (!existingColumns.includes('verified_by')) {
        db.exec(`ALTER TABLE books ADD COLUMN verified_by TEXT DEFAULT ''`);
      }

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('002_book_details');
    })();

    console.log('[DB] Migration 002_book_details applied successfully');
  }
}
