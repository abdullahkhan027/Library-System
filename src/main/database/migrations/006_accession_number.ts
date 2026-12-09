import Database from 'better-sqlite3';

export function runMigration006(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);

  if (!applied.includes('006_accession_number')) {
    console.log('[DB] Applying migration: 006_accession_number');

    db.transaction(() => {
      const books = db.prepare('SELECT id, parent_book_id FROM books ORDER BY id').all() as any[];

      // First pass: top-level books → accession = id
      for (const book of books) {
        if (!book.parent_book_id) {
          db.prepare('UPDATE books SET accession_number = CAST(id AS TEXT) WHERE id = ?')
            .run(book.id);
        }
      }

      // Second pass: children → accession = parent.accession.childIndex
      for (const book of books) {
        if (book.parent_book_id) {
          const parent = db.prepare('SELECT accession_number FROM books WHERE id = ?')
            .get(book.parent_book_id) as any;
          if (parent) {
            const childIndex = (db.prepare(
              'SELECT COUNT(*) as c FROM books WHERE parent_book_id = ? AND id <= ?'
            ).get(book.parent_book_id, book.id) as any).c;
            const acc = `${parent.accession_number}.${childIndex}`;
            db.prepare('UPDATE books SET accession_number = ? WHERE id = ?').run(acc, book.id);
          }
        }
      }

      // Update barcodes (only for books that have them)
      db.prepare(`
        UPDATE books SET barcode = 'LIB-' || accession_number
        WHERE barcode IS NOT NULL AND barcode != ''
      `).run();

      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('006_accession_number');
    })();

    console.log('[DB] Migration 006_accession_number applied successfully');
  }
}
