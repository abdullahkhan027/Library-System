import Database from 'better-sqlite3';

export function runMigration003(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('003_book_volumes')) {
    console.log('[DB] Applying migration: 003_book_volumes');

    db.transaction(() => {
      const existingColumns = db.prepare("PRAGMA table_info('books')").all().map((r: any) => r.name);

      if (!existingColumns.includes('parent_book_id')) {
        db.exec(`ALTER TABLE books ADD COLUMN parent_book_id INTEGER REFERENCES books(id)`);
      }
      if (!existingColumns.includes('is_multi_volume')) {
        db.exec(`ALTER TABLE books ADD COLUMN is_multi_volume INTEGER DEFAULT 0`);
      }
      if (!existingColumns.includes('total_volumes')) {
        db.exec(`ALTER TABLE books ADD COLUMN total_volumes INTEGER DEFAULT 1`);
      }

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('003_book_volumes');
    })();

    console.log('[DB] Migration 003_book_volumes applied successfully');
  }
}
