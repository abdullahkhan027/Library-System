import Database from 'better-sqlite3';

export function runMigration007(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('007_placement_image')) {
    console.log('[DB] Applying migration: 007_placement_image');

    db.transaction(() => {
      db.prepare("ALTER TABLE books ADD COLUMN placement_image TEXT").run();
      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('007_placement_image');
    })();

    console.log('[DB] Migration 007_placement_image applied successfully');
  }
}
