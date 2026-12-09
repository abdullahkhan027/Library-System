// ===========================
// Migration 014: issues.updated_at
// IssueService stamps `updated_at` on the issues row when a book is renewed
// (line 213) and when a loan is fully returned (line 339), but the issues table
// was never given that column — so every complete return and every renewal
// failed with "no such column: updated_at". Additive only.
// ===========================
import Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, name: string, def: string): void {
  const cols = db.prepare(`PRAGMA table_info('${table}')`).all().map((r: any) => r.name);
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

export function runMigration014(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('014_issues_updated_at')) return;

  console.log('[DB] Applying migration: 014_issues_updated_at...');

  db.transaction(() => {
    // ALTER TABLE cannot take a non-constant default, so add it plain then backfill.
    ensureColumn(db, 'issues', 'updated_at', 'TEXT DEFAULT NULL');
    db.exec(`UPDATE issues SET updated_at = COALESCE(created_at, datetime('now')) WHERE updated_at IS NULL`);
    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('014_issues_updated_at');
  })();

  console.log('[DB] Migration 014_issues_updated_at applied successfully');
}
