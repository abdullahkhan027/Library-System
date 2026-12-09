// ===========================
// Migration 013: issue_items.updated_at
// IssueService.returnBook stamps `updated_at` on every issue_items row it closes,
// but 009 created the table without that column — so every book return failed
// with "no such column: updated_at". Additive only.
// ===========================
import Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, name: string, def: string): void {
  const cols = db.prepare(`PRAGMA table_info('${table}')`).all().map((r: any) => r.name);
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

export function runMigration013(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('013_issue_items_updated_at')) return;

  console.log('[DB] Applying migration: 013_issue_items_updated_at...');

  db.transaction(() => {
    // ALTER TABLE cannot take a non-constant default, so add it plain then backfill.
    ensureColumn(db, 'issue_items', 'updated_at', 'TEXT DEFAULT NULL');
    db.exec(`UPDATE issue_items SET updated_at = COALESCE(created_at, datetime('now')) WHERE updated_at IS NULL`);
    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('013_issue_items_updated_at');
  })();

  console.log('[DB] Migration 013_issue_items_updated_at applied successfully');
}
