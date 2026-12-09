// ===========================
// Migration 017: category number repair
// Seeded categories could end up with a NULL category_number on databases
// that were created fresh (migrations run before the seed, so migration 011
// had no rows to number). The top line of the serial number depends on
// category_number, so NULLs break serials.
//
// Data-only and additive: rows with a NULL category_number get the smallest
// unused number, assigned by (sort_order, id). Non-NULL values are NEVER
// touched, so existing serial numbers (and printed labels) never move.
// ===========================
import Database from 'better-sqlite3';

export function runMigration017(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('017_category_number_repair')) return;

  console.log('[DB] Applying migration: 017_category_number_repair...');

  db.transaction(() => {
    const used = new Set<number>(
      (db.prepare('SELECT category_number FROM categories WHERE category_number IS NOT NULL').all() as any[])
        .map(r => Number(r.category_number))
    );

    const missing = db.prepare(
      'SELECT id FROM categories WHERE category_number IS NULL ORDER BY sort_order ASC, id ASC'
    ).all() as any[];

    if (missing.length > 0) {
      const update = db.prepare('UPDATE categories SET category_number = ? WHERE id = ?');
      let next = 1;
      for (const row of missing) {
        while (used.has(next)) next++;
        update.run(next, row.id);
        used.add(next);
      }
      console.log(`[DB] Migration 017: assigned numbers to ${missing.length} categories`);
    }

    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('017_category_number_repair');
  })();

  console.log('[DB] Migration 017_category_number_repair applied successfully');
}
