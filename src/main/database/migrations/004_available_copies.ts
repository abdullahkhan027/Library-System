import Database from 'better-sqlite3';

export function runMigration004(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('004_available_copies')) {
    console.log('[DB] Applying migration: 004_available_copies');

    db.transaction(() => {
      const existingColumns = db.prepare("PRAGMA table_info('books')").all().map((r: any) => r.name);

      if (!existingColumns.includes('available_copies')) {
        db.exec(`ALTER TABLE books ADD COLUMN available_copies INTEGER DEFAULT 1`);

        // Populate available_copies for existing books: default = total_copies if set, else 1
        db.exec(`
          UPDATE books SET available_copies = COALESCE(NULLIF(total_copies, 0), 1)
          WHERE available_copies IS NULL OR available_copies = 0
        `);

        // For books currently issued, decrement available copies if > 0
        db.exec(`
          UPDATE books SET available_copies = MAX(0, available_copies - 1)
          WHERE status = 'issued' AND available_copies > 0
        `);
      }

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('004_available_copies');
    })();

    console.log('[DB] Migration 004_available_copies applied successfully');
  }
}
