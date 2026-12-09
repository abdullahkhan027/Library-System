// ===========================
// Migration 016: libraries registry (multi-library support)
// Each library is stored in its own SQLite file. The registry lists every
// library and lives in the master database (system.db). For schema
// uniformity the table is created in every database, but it is only used
// on the master.
// ===========================
import Database from 'better-sqlite3';

export function runMigration016(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('016_libraries')) return;

  console.log('[DB] Applying migration: 016_libraries...');

  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS libraries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        db_file TEXT NOT NULL UNIQUE,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
    `);
    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('016_libraries');
  })();

  console.log('[DB] Migration 016_libraries applied successfully');
}
