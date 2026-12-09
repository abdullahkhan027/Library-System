// ===========================
// Migration 015: collection parent availability repair
// The old issue flow decremented a collection parent's available_copies when
// exactly one jild was issued, but returns only credited the jild row — so
// parents drifted to 0 and showed as unavailable forever. Parents are
// non-borrowable containers; their counts must mirror total_copies.
// ===========================
import Database from 'better-sqlite3';

export function runMigration015(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('015_parent_availability_repair')) return;

  console.log('[DB] Applying migration: 015_parent_availability_repair...');

  db.transaction(() => {
    db.exec(`
      UPDATE books SET
        available_copies = total_copies,
        status = CASE WHEN is_borrowable = 0 THEN 'available' ELSE status END,
        updated_at = datetime('now')
      WHERE book_type = 'collection' AND is_deleted = 0
        AND available_copies != total_copies
    `);
    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('015_parent_availability_repair');
  })();

  console.log('[DB] Migration 015_parent_availability_repair applied successfully');
}
