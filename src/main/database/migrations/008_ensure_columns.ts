import Database from 'better-sqlite3';

export function runMigration008(db: Database.Database): void {
  console.log('[DB] Running column integrity check (migration 008)...');

  const existingColumns = db.prepare("PRAGMA table_info('books')").all().map((r: any) => r.name);
  const changes: string[] = [];

  const columns: [string, string][] = [
    ['total_copies', 'INTEGER DEFAULT 1'],
    ['good_copies', 'INTEGER DEFAULT 0'],
    ['bad_copies', 'INTEGER DEFAULT 0'],
    ['available_copies', 'INTEGER DEFAULT 1'],
    ['is_verified', 'INTEGER DEFAULT 0'],
    ['verified_by', "TEXT DEFAULT ''"],
    ['parent_book_id', 'INTEGER DEFAULT NULL'],
    ['is_multi_volume', 'INTEGER DEFAULT 0'],
    ['total_volumes', 'INTEGER DEFAULT 1'],
    ['book_type', "TEXT DEFAULT 'single'"],
    ['is_borrowable', 'INTEGER DEFAULT 1'],
    ['section_number', 'INTEGER DEFAULT NULL'],
    ['placement_image', 'TEXT'],
  ];

  for (const [name, def] of columns) {
    if (!existingColumns.includes(name)) {
      try {
        db.exec(`ALTER TABLE books ADD COLUMN ${name} ${def}`);
        changes.push(name);
      } catch (e: any) {
        console.log(`[DB] Could not add column ${name}: ${e.message}`);
      }
    }
  }

  if (changes.length > 0) {
    console.log(`[DB] Column integrity check: added missing columns: ${changes.join(', ')}`);
  } else {
    console.log('[DB] Column integrity check: all columns present');
  }

  // Ensure there's a _migrations entry so normal migrations (002-007) won't re-run
  try {
    const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
    const toRecord = ['002_book_details', '003_book_volumes', '004_available_copies', '005_book_hierarchy', '006_accession_number', '007_placement_image', '008_ensure_columns'];
    for (const name of toRecord) {
      if (!applied.includes(name)) {
        db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)').run(name);
        console.log(`[DB] Recorded missing migration: ${name}`);
      }
    }
  } catch (e: any) {
    console.log(`[DB] Could not record _migrations entries: ${e.message}`);
  }
}
