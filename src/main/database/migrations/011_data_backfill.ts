// ===========================
// Migration 011: Data backfill
// - Category numbers (unique), subcategory sequence
// - Urdu/Arabic norm columns + saved-name lookups
// - Book numbers per category (continuous, top-level copies only)
// - Expand count-based copies into per-copy records
// - issue_items rows for existing issues
// - FTS recreation with normalized columns
// ===========================
import Database from 'better-sqlite3';
import { normalizeUrdu } from '../../../shared/normalize';

const VALID_CONDITIONS = ['good', 'acceptable', 'bad'];

export function runMigration011(db: Database.Database): void {
  const applied = db.prepare('SELECT name FROM _migrations').all().map((r: any) => r.name);
  if (applied.includes('011_data_backfill')) return;

  console.log('[DB] Applying migration: 011_data_backfill...');

  db.transaction(() => {
    // ===========================
    // 1. Category numbers (unique, stable order)
    // ===========================
    const catsNeedingNumbers = db
      .prepare('SELECT id FROM categories WHERE category_number IS NULL ORDER BY sort_order ASC, id ASC')
      .all() as any[];
    if (catsNeedingNumbers.length > 0) {
      let next = (db.prepare('SELECT COALESCE(MAX(category_number), 0) as m FROM categories').get() as any).m;
      const upd = db.prepare('UPDATE categories SET category_number = ? WHERE id = ?');
      for (const c of catsNeedingNumbers) {
        next += 1;
        upd.run(next, c.id);
      }
    }

    // ===========================
    // 2. Subcategory sequence per parent
    // ===========================
    const subcats = db
      .prepare('SELECT id, category_id FROM sub_categories WHERE seq IS NULL ORDER BY category_id ASC, id ASC')
      .all() as any[];
    if (subcats.length > 0) {
      const counters = new Map<number, number>();
      const upd = db.prepare('UPDATE sub_categories SET seq = ? WHERE id = ?');
      for (const s of subcats) {
        if (!counters.has(s.category_id)) {
          const m = (db.prepare('SELECT COALESCE(MAX(seq), 0) as m FROM sub_categories WHERE category_id = ?').get(s.category_id) as any).m;
          counters.set(s.category_id, m);
        }
        const val = (counters.get(s.category_id) || 0) + 1;
        counters.set(s.category_id, val);
        upd.run(val, s.id);
      }
    }

    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_number ON categories(category_number)');

    // ===========================
    // 3. Norm columns on every book row
    // ===========================
    const allBooks = db.prepare('SELECT id, title, author, publisher, title_norm, author_norm, publisher_norm FROM books').all() as any[];
    const updNorm = db.prepare('UPDATE books SET title_norm = ?, author_norm = ?, publisher_norm = ? WHERE id = ?');
    for (const b of allBooks) {
      const tn = normalizeUrdu(b.title);
      const an = normalizeUrdu(b.author);
      const pn = normalizeUrdu(b.publisher);
      if (b.title_norm !== tn || b.author_norm !== an || b.publisher_norm !== pn) {
        updNorm.run(tn, an, pn, b.id);
      }
    }

    // ===========================
    // 4. Saved-name lookups (top-level copy records only)
    // ===========================
    const insertTitle = db.prepare('INSERT OR IGNORE INTO book_titles (name, name_norm) VALUES (?, ?)');
    const insertAuthor = db.prepare('INSERT OR IGNORE INTO authors (name, name_norm) VALUES (?, ?)');
    const insertPublisher = db.prepare('INSERT OR IGNORE INTO publishers (name, name_norm) VALUES (?, ?)');

    const distinct = db.prepare('SELECT DISTINCT title, author, publisher FROM books WHERE parent_book_id IS NULL').all() as any[];
    for (const row of distinct) {
      const tn = normalizeUrdu(row.title);
      const an = normalizeUrdu(row.author);
      const pn = normalizeUrdu(row.publisher);
      if (tn) insertTitle.run(row.title, tn);
      if (an) insertAuthor.run(row.author, an);
      if (pn) insertPublisher.run(row.publisher, pn);
    }

    // ===========================
    // 5-6. Helpers: book numbers + copy expansion
    // ===========================
    const whereCategory = (categoryId: number | null): string =>
      categoryId === null ? 'category_id IS NULL' : 'category_id = ' + Number(categoryId);

    const maxBookNumber = (categoryId: number | null): number =>
      (
        db
          .prepare(
            `SELECT COALESCE(MAX(book_number), 0) as m FROM books
             WHERE parent_book_id IS NULL AND book_number IS NOT NULL AND ${whereCategory(categoryId)}`
          )
          .get() as any
      ).m;

    const normalizeRow = db.prepare(`
      UPDATE books SET
        total_copies = 1,
        available_copies = CASE status WHEN 'issued' THEN 0 WHEN 'lost' THEN 0 WHEN 'damaged' THEN 0 ELSE 1 END,
        status = CASE WHEN status = 'unavailable' THEN 'available' ELSE status END
      WHERE id = ?
    `);

    const setAccessionTop = db.prepare('UPDATE books SET accession_number = CAST(id AS TEXT), barcode = ? WHERE id = ?');
    const setAccessionChild = db.prepare('UPDATE books SET accession_number = ?, barcode = ? WHERE id = ?');

    const cloneBook = (
      source: any,
      overrides: { book_number: number | null; copy_number: number; parent_book_id: number | null }
    ): number => {
      const cols: string[] = [];
      const vals: any[] = [];
      const push = (c: string, v: any) => {
        cols.push(c);
        vals.push(v);
      };

      push('accession_number', '');
      push('isbn', source.isbn || '');
      push('title', source.title);
      push('title_ar', source.title_ar || '');
      push('title_ur', source.title_ur || '');
      push('author', source.author || '');
      push('translator', source.translator || '');
      push('publisher', source.publisher || '');
      push('edition', source.edition || '');
      push('language', source.language || 'Arabic');
      push('category_id', source.category_id ?? null);
      push('sub_category_id', source.sub_category_id ?? null);
      push('volume_number', source.volume_number ?? null);
      push('part_number', source.part_number ?? null);
      push('section_number', source.section_number ?? null);
      push('pages', source.pages ?? null);
      push('publication_year', source.publication_year ?? null);
      push('purchase_date', source.purchase_date ?? null);
      push('purchase_price', source.purchase_price ?? 0);
      push('condition', VALID_CONDITIONS.includes(source.condition) ? source.condition : 'good');
      push('description', source.description || '');
      push('keywords', source.keywords || '');
      push('almari_id', source.almari_id ?? null);
      push('rack_id', source.rack_id ?? null);
      push('section_id', source.section_id ?? null);
      push('position_number', source.position_number ?? null);
      push('qr_code', source.qr_code || '');
      push('cover_image', source.cover_image ?? null);
      push('placement_image', source.placement_image ?? null);
      push('pdf_path', source.pdf_path ?? null);
      push('status', source.status || 'available');
      push('total_copies', 1);
      push('available_copies', 1);
      push('good_copies', 0);
      push('bad_copies', 0);
      push('is_verified', source.is_verified ?? 0);
      push('verified_by', source.verified_by || '');
      push('parent_book_id', overrides.parent_book_id);
      push('is_multi_volume', source.is_multi_volume ?? 0);
      push('total_volumes', source.total_volumes ?? 1);
      push('book_type', source.book_type || 'single');
      push('is_borrowable', source.is_borrowable ?? 1);
      push('book_number', overrides.book_number);
      push('copy_number', overrides.copy_number);
      push('title_norm', source.title_norm || normalizeUrdu(source.title));
      push('author_norm', source.author_norm || normalizeUrdu(source.author));
      push('publisher_norm', source.publisher_norm || normalizeUrdu(source.publisher));
      push('is_deleted', 0);
      if (source.created_at) push('created_at', source.created_at);
      push('updated_at', "datetime('now')");

      const placeholderSql = cols.map((c) => (c === 'updated_at' ? "datetime('now')" : '?')).join(', ');
      const finalVals = vals.filter((_, i) => cols[i] !== 'updated_at');
      const result = db.prepare(`INSERT INTO books (${cols.join(', ')}) VALUES (${placeholderSql})`).run(...finalVals);
      return result.lastInsertRowid as number;
    };

    // --- 5. Book numbers per category (top-level copies only, continuous) ---
    const needBookNumbers = db
      .prepare('SELECT DISTINCT category_id FROM books WHERE parent_book_id IS NULL AND book_number IS NULL')
      .all() as any[];
    for (const g of needBookNumbers) {
      let counter = maxBookNumber(g.category_id ?? null);
      const pending = db
        .prepare(
          `SELECT id FROM books WHERE parent_book_id IS NULL AND book_number IS NULL AND ${whereCategory(g.category_id ?? null)} ORDER BY id ASC`
        )
        .all() as any[];
      const upd = db.prepare('UPDATE books SET book_number = ? WHERE id = ?');
      for (const b of pending) {
        counter += 1;
        upd.run(counter, b.id);
      }
    }

    // --- 6a. Non-collection top-level copies with total_copies > 1 ---
    const multiCopies = db
      .prepare(`
        SELECT * FROM books
        WHERE parent_book_id IS NULL AND copy_number = 1 AND total_copies > 1
          AND COALESCE(book_type, 'single') != 'collection'
      `)
      .all() as any[];
    for (const row of multiCopies) {
      const extra = Math.max(0, (row.total_copies ?? 1) - 1);
      for (let i = 0; i < extra; i++) {
        const newId = cloneBook(row, {
          book_number: maxBookNumber(row.category_id ?? null) + 1,
          copy_number: (row.copy_number ?? 1) + i + 1,
          parent_book_id: null,
        });
        setAccessionTop.run(`LIB-${newId}`, newId);
        normalizeRow.run(newId);
      }
      normalizeRow.run(row.id);
    }

    // --- 6b. Collection parents whose volume rows carry copies > 1 ---
    const collections = db
      .prepare(`
        SELECT DISTINCT p.* FROM books p
        JOIN books c ON c.parent_book_id = p.id
        WHERE p.parent_book_id IS NULL AND p.copy_number = 1
          AND COALESCE(p.book_type, '') = 'collection' AND c.total_copies > 1
      `)
      .all() as any[];
    for (const parent of collections) {
      const copyCount = (
        db.prepare('SELECT COALESCE(MAX(total_copies), 1) as m FROM books WHERE parent_book_id = ?').get(parent.id) as any
      ).m;
      const extra = Math.max(0, copyCount - 1);
      const children = db
        .prepare('SELECT * FROM books WHERE parent_book_id = ? ORDER BY volume_number ASC, id ASC')
        .all(parent.id) as any[];

      for (let i = 0; i < extra; i++) {
        const newParentNum = maxBookNumber(parent.category_id ?? null) + 1;
        const newParentId = cloneBook(parent, {
          book_number: newParentNum,
          copy_number: (parent.copy_number ?? 1) + i + 1,
          parent_book_id: null,
        });
        setAccessionTop.run(`LIB-${newParentId}`, newParentId);
        normalizeRow.run(newParentId);

        const parentAccession = (db.prepare('SELECT accession_number FROM books WHERE id = ?').get(newParentId) as any).accession_number;
        let childIndex = 0;
        for (const child of children) {
          childIndex += 1;
          const newChildId = cloneBook(child, {
            book_number: null,
            copy_number: (child.copy_number ?? 1),
            parent_book_id: newParentId,
          });
          const acc = `${parentAccession}.${childIndex}`;
          setAccessionChild.run(acc, `LIB-${acc}`, newChildId);
          normalizeRow.run(newChildId);
        }
      }

      normalizeRow.run(parent.id);
      for (const child of children) normalizeRow.run(child.id);
    }

    // ===========================
    // 7. issue_items backfill from existing issues
    // ===========================
    const issues = db
      .prepare(`
        SELECT i.id, i.book_id, i.status,
               r.return_date as r_return_date, r.condition_on_return as r_condition
        FROM issues i
        LEFT JOIN returns r ON r.issue_id = i.id
      `)
      .all() as any[];
    const hasItems = db.prepare('SELECT COUNT(*) as c FROM issue_items WHERE issue_id = ?');
    const insertItem = db.prepare(`
      INSERT INTO issue_items (issue_id, book_id, volume_number, return_date, condition_at_issue, condition_at_return, status)
      VALUES (?, ?, ?, ?, '', ?, ?)
    `);
    for (const iss of issues) {
      if ((hasItems.get(iss.id) as any).c > 0) continue;
      const book = db.prepare('SELECT volume_number FROM books WHERE id = ?').get(iss.book_id) as any;
      const itemStatus = iss.status === 'returned' ? 'returned' : iss.status === 'lost' ? 'lost' : 'issued';
      insertItem.run(
        iss.id,
        iss.book_id,
        book?.volume_number ?? null,
        itemStatus === 'issued' ? null : (iss.r_return_date ?? null),
        iss.r_condition || '',
        itemStatus
      );
    }

    // ===========================
    // 8. FTS recreation with normalized columns
    // ===========================
    db.exec('DROP TRIGGER IF EXISTS books_ai');
    db.exec('DROP TRIGGER IF EXISTS books_ad');
    db.exec('DROP TRIGGER IF EXISTS books_au');
    db.exec('DROP TABLE IF EXISTS books_fts');
    db.exec(`
      CREATE VIRTUAL TABLE books_fts USING fts5(
        title, title_ar, title_ur, title_norm,
        author, author_norm,
        publisher, publisher_norm,
        isbn, accession_number, keywords, description,
        content='books',
        content_rowid='id'
      );
    `);
    db.exec(`
      CREATE TRIGGER books_ai AFTER INSERT ON books BEGIN
        INSERT INTO books_fts(rowid, title, title_ar, title_ur, title_norm, author, author_norm, publisher, publisher_norm, isbn, accession_number, keywords, description)
        VALUES (new.id, new.title, new.title_ar, new.title_ur, new.title_norm, new.author, new.author_norm, new.publisher, new.publisher_norm, new.isbn, new.accession_number, new.keywords, new.description);
      END;
    `);
    db.exec(`
      CREATE TRIGGER books_ad AFTER DELETE ON books BEGIN
        INSERT INTO books_fts(books_fts, rowid, title, title_ar, title_ur, title_norm, author, author_norm, publisher, publisher_norm, isbn, accession_number, keywords, description)
        VALUES ('delete', old.id, old.title, old.title_ar, old.title_ur, old.title_norm, old.author, old.author_norm, old.publisher, old.publisher_norm, old.isbn, old.accession_number, old.keywords, old.description);
      END;
    `);
    db.exec(`
      CREATE TRIGGER books_au AFTER UPDATE ON books BEGIN
        INSERT INTO books_fts(books_fts, rowid, title, title_ar, title_ur, title_norm, author, author_norm, publisher, publisher_norm, isbn, accession_number, keywords, description)
        VALUES ('delete', old.id, old.title, old.title_ar, old.title_ur, old.title_norm, old.author, old.author_norm, old.publisher, old.publisher_norm, old.isbn, old.accession_number, old.keywords, old.description);
        INSERT INTO books_fts(rowid, title, title_ar, title_ur, title_norm, author, author_norm, publisher, publisher_norm, isbn, accession_number, keywords, description)
        VALUES (new.id, new.title, new.title_ar, new.title_ur, new.title_norm, new.author, new.author_norm, new.publisher, new.publisher_norm, new.isbn, new.accession_number, new.keywords, new.description);
      END;
    `);
    db.exec(`INSERT INTO books_fts(books_fts) VALUES('rebuild')`);

    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run('011_data_backfill');
  })();

  console.log('[DB] Migration 011_data_backfill applied successfully');
}
