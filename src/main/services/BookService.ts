import { getDatabase } from '../database/connection';
import { AuthService } from './AuthService';
import { SettingsService } from './SettingsService';
import { LookupService } from './LookupService';
import { CopyService } from './CopyService';
import { normalizeUrdu } from '../../shared/normalize';
import type { Book, BookCondition, PaginatedRequest, PaginatedResponse } from '../../shared/types';

const VALID_CONDITIONS: BookCondition[] = ['good', 'acceptable', 'bad'];

const BOOK_SELECT = `
  SELECT b.*,
    c.name as category_name, c.category_number,
    sc.name as sub_category_name, sc.seq as sub_seq,
    a.name as almari_name, a.almari_number,
    r.rack_number,
    sec.section_number as section_label,
    pb.title as parent_book_title
  FROM books b
  LEFT JOIN categories c ON b.category_id = c.id
  LEFT JOIN sub_categories sc ON b.sub_category_id = sc.id
  LEFT JOIN almari a ON b.almari_id = a.id
  LEFT JOIN racks r ON b.rack_id = r.id
  LEFT JOIN sections sec ON b.section_id = sec.id
  LEFT JOIN books pb ON b.parent_book_id = pb.id
`;

const HISTORY_FIELDS = ['book_number', 'category_id', 'rack_id', 'section_id', 'condition'] as const;

export class BookService {
  // ===========================
  // Serial number helpers
  // ===========================
  static getSerialTopLine(categoryNumber: number | null | undefined, subSeq: number | null | undefined): string {
    if (categoryNumber === null || categoryNumber === undefined) return '';
    if (subSeq !== null && subSeq !== undefined) return `${categoryNumber}.${subSeq}`;
    return String(categoryNumber);
  }

  static getNextBookNumber(categoryId: number | null): number {
    const db = getDatabase();
    const where = categoryId === null || categoryId === undefined ? 'category_id IS NULL' : 'category_id = ?';
    const params = categoryId === null || categoryId === undefined ? [] : [categoryId];
    // Soft-deleted rows are included on purpose: serials are permanent
    // identifiers printed on labels, so they must never be handed out twice
    // (reuse would make a later Recycle Bin restore collide with the new book).
    const row = db.prepare(`
      SELECT COALESCE(MAX(book_number), 0) as m FROM books
      WHERE parent_book_id IS NULL AND ${where}
    `).get(...params) as any;
    return row.m + 1;
  }

  static getNextCopyNumber(title: string): number {
    const db = getDatabase();
    const norm = normalizeUrdu(title);
    if (!norm) return 1;
    const row = db.prepare(`
      SELECT COALESCE(MAX(copy_number), 0) as m FROM books
      WHERE parent_book_id IS NULL AND title_norm = ?
    `).get(norm) as any;
    return row.m + 1;
  }

  static serialCheck(params: {
    category_id: number | null;
    sub_category_id?: number | null;
    book_number: number;
    exclude_id?: number | null;
  }): { duplicate: boolean; serial_top: string; book_number: number } {
    const db = getDatabase();
    const cat = params.category_id
      ? (db.prepare('SELECT category_number FROM categories WHERE id = ?').get(params.category_id) as any)
      : null;
    let serialTop = '';
    if (cat?.category_number !== null && cat?.category_number !== undefined) {
      if (params.sub_category_id) {
        const sc = db.prepare('SELECT seq FROM sub_categories WHERE id = ?').get(params.sub_category_id) as any;
        serialTop = sc?.seq != null ? `${cat.category_number}.${sc.seq}` : String(cat.category_number);
      } else {
        serialTop = String(cat.category_number);
      }
    }

    // Book numbers run continuously across a main category's subcategories,
    // so uniqueness is scoped to the CATEGORY (not the subcategory).
    const dup = db.prepare(`
      SELECT b.id FROM books b
      WHERE b.parent_book_id IS NULL AND b.is_deleted = 0
        AND b.book_number = ?
        AND COALESCE(b.category_id, 0) = COALESCE(?, 0)
        AND b.id != COALESCE(?, -1)
      LIMIT 1
    `).get(
      params.book_number,
      params.category_id ?? null,
      params.exclude_id ?? null
    );

    return { duplicate: !!dup, serial_top: serialTop, book_number: params.book_number };
  }

  private static _assertSerialUnique(db: any, data: Partial<Book>, excludeId?: number): void {
    if (data.book_number === null || data.book_number === undefined) return;
    const check = this.serialCheck({
      category_id: data.category_id ?? null,
      sub_category_id: data.sub_category_id ?? null,
      book_number: Number(data.book_number),
      exclude_id: excludeId ?? null,
    });
    if (check.duplicate) {
      throw new Error(`Serial number already exists: ${check.serial_top}───${data.book_number}`);
    }
  }

  private static _saveLookups(data: Partial<Book>): void {
    if (data.title && String(data.title).trim()) LookupService.create('title', String(data.title));
    if (data.author && String(data.author).trim()) LookupService.create('author', String(data.author));
    if (data.publisher && String(data.publisher).trim()) LookupService.create('publisher', String(data.publisher));
  }

  private static _logHistory(bookId: number, field: string, oldValue: unknown, newValue: unknown): void {
    if (oldValue === newValue) return;
    if (SettingsService.get('enable_change_history') !== '1') return;
    const db = getDatabase();
    const userId = AuthService.getCurrentUserId();
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, field, old_value, new_value)
      VALUES (?, 'field_change', 'book', ?, ?, ?, ?)
    `).run(userId, bookId, field, oldValue === null || oldValue === undefined ? '' : String(oldValue),
      newValue === null || newValue === undefined ? '' : String(newValue));
  }

  // ===========================
  // Queries
  // ===========================
  static getAll(params: PaginatedRequest): PaginatedResponse<Book> {
    const db = getDatabase();
    const { page = 1, limit = 20, search, sortBy = 'created_at', sortOrder = 'desc', filters = {} } = params;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE b.is_deleted = 0';
    const queryParams: any[] = [];

    if (search) {
      const norm = normalizeUrdu(search);
      const like = `%${search}%`;
      whereClause += ` AND (
        (b.title_norm LIKE ? OR b.author_norm LIKE ? OR b.publisher_norm LIKE ?
         OR b.accession_number LIKE ? OR b.isbn LIKE ? OR b.barcode LIKE ?
         OR CAST(b.book_number AS TEXT) = ?
         OR (CAST(c.category_number AS TEXT) || CASE WHEN sc.seq IS NOT NULL THEN '.' || sc.seq ELSE '' END) LIKE ?
         OR (CAST(c.category_number AS TEXT) || CASE WHEN sc.seq IS NOT NULL THEN '.' || sc.seq ELSE '' END
             || '───' || CAST(b.book_number AS TEXT)) LIKE ?
         OR b.title LIKE ? OR b.author LIKE ?
         OR b.keywords LIKE ? OR b.description LIKE ?)
        OR EXISTS (
          SELECT 1 FROM books ch
          WHERE ch.parent_book_id = b.id AND ch.is_deleted = 0
            AND (ch.accession_number LIKE ? OR ch.title LIKE ? OR ch.title_norm LIKE ?)
        )
      )`;
      queryParams.push(
        `%${norm}%`, `%${norm}%`, `%${norm}%`,
        like, like, like, search.trim(), like, like,
        like, like, like, like,
        like, like, `%${norm}%`
      );
    }

    // The catalog lists root books; jilds / sub-rows are fetched on expand, so
    // counting them would break the page math. Pass root_only: 0 to see every row.
    if (!(filters.root_only === '0' || filters.root_only === 0 || filters.root_only === false)) {
      whereClause += ' AND b.parent_book_id IS NULL';
    }

    if (filters.status) {
      whereClause += ' AND b.status = ?';
      queryParams.push(filters.status);
    }
    if (filters.category_id) {
      whereClause += ' AND b.category_id = ?';
      queryParams.push(filters.category_id);
    }
    if (filters.sub_category_id) {
      whereClause += ' AND b.sub_category_id = ?';
      queryParams.push(filters.sub_category_id);
    }
    if (filters.almari_id) {
      whereClause += ' AND b.almari_id = ?';
      queryParams.push(filters.almari_id);
    }
    if (filters.rack_id) {
      whereClause += ' AND b.rack_id = ?';
      queryParams.push(filters.rack_id);
    }
    if (filters.section_id) {
      whereClause += ' AND b.section_id = ?';
      queryParams.push(filters.section_id);
    }
    if (filters.language) {
      whereClause += ' AND b.language = ?';
      queryParams.push(filters.language);
    }
    if (filters.book_type) {
      whereClause += ' AND b.book_type = ?';
      queryParams.push(filters.book_type);
    }
    if (filters.copy_number) {
      whereClause += ' AND b.copy_number = ?';
      queryParams.push(Number(filters.copy_number));
    }
    if (filters.condition) {
      whereClause += ' AND b.condition = ?';
      queryParams.push(filters.condition);
    }
    if (filters.is_verified !== undefined && filters.is_verified !== null && filters.is_verified !== '') {
      whereClause += ' AND b.is_verified = ?';
      queryParams.push(Number(filters.is_verified));
    }

    const allowedSorts = ['title', 'author', 'created_at', 'accession_number', 'status', 'category_id', 'category_sequence', 'book_number'];
    let safeSortBy = allowedSorts.includes(sortBy)
      ? sortBy === 'category_sequence'
        ? 'c.sort_order ASC, sc.id ASC, b.title'
        : sortBy === 'book_number'
          ? 'c.category_number ASC, b.book_number ASC'
          : `b.${sortBy}`
      : 'b.created_at';
    const safeSortOrder = sortBy === 'category_sequence' || sortBy === 'book_number' ? 'ASC' : (sortOrder === 'asc' ? 'ASC' : 'DESC');

    const total = (db.prepare(`
      SELECT COUNT(*) as count FROM books b
      LEFT JOIN categories c ON b.category_id = c.id
      LEFT JOIN sub_categories sc ON b.sub_category_id = sc.id
      ${whereClause}
    `).get(...queryParams) as any).count;

    const items = db.prepare(`
      ${BOOK_SELECT}
      ${whereClause}
      ORDER BY ${safeSortBy} ${safeSortOrder}
      LIMIT ? OFFSET ?
    `).all(...queryParams, limit, offset) as Book[];

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  static getById(id: number): Book | null {
    const db = getDatabase();
    return db.prepare(`${BOOK_SELECT} WHERE b.id = ? AND b.is_deleted = 0`).get(id) as Book | null;
  }

  private static _setAccession(db: any, bookId: number, parentBookId: number | null | undefined): void {
    if (!parentBookId) {
      db.prepare('UPDATE books SET accession_number = CAST(id AS TEXT), barcode = ? WHERE id = ?')
        .run(`LIB-${bookId}`, bookId);
    } else {
      const parent = db.prepare('SELECT accession_number FROM books WHERE id = ?').get(parentBookId) as any;
      if (parent) {
        const childCount = (db.prepare('SELECT COUNT(*) as c FROM books WHERE parent_book_id = ?')
          .get(parentBookId) as any).c;
        const acc = `${parent.accession_number}.${childCount}`;
        db.prepare('UPDATE books SET accession_number = ?, barcode = ? WHERE id = ?')
          .run(acc, `LIB-${acc}`, bookId);
      }
    }
  }

  // ===========================
  // Create
  // ===========================
  static create(data: Partial<Book>): Book {
    const db = getDatabase();
    const bookType = data.book_type || 'single';

    // Defaults per spec convenience
    if (data.book_number === undefined || data.book_number === null) {
      data.book_number = this.getNextBookNumber(data.category_id ?? null);
    }
    if (data.copy_number === undefined || data.copy_number === null) {
      data.copy_number = data.title ? this.getNextCopyNumber(String(data.title)) : 1;
    }
    if (!data.condition) data.condition = 'good';
    data.title_norm = normalizeUrdu(data.title);
    data.author_norm = normalizeUrdu(data.author);
    data.publisher_norm = normalizeUrdu(data.publisher);

    this._assertSerialUnique(db, data);

    // Transactional: a failure while inserting child rows must not leave a
    // half-created collection behind.
    return db.transaction(() => {
      if (bookType === 'collection') {
        return this._createCollection(db, data);
      }
      if (bookType === 'jild' && data.parent_book_id) {
        return this._createVolume(db, data);
      }
      if (bookType === 'kitaab' && data.parent_book_id) {
        return this._createKitaab(db, data);
      }
      return this._createSingle(db, data);
    })();
  }

  private static _insertBook(db: any, row: Record<string, any>): number {
    const cols = Object.keys(row);
    const sql = `INSERT INTO books (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
    const result = db.prepare(sql).run(...cols.map((c) => row[c]));
    return result.lastInsertRowid as number;
  }

  private static _commonRow(data: Partial<Book>): Record<string, any> {
    return {
      accession_number: '',
      isbn: data.isbn || '',
      title: data.title || '',
      title_ar: data.title_ar || '',
      title_ur: data.title_ur || '',
      author: data.author || '',
      translator: data.translator || '',
      publisher: data.publisher || '',
      edition: data.edition || '',
      language: data.language || 'Arabic',
      category_id: data.category_id ?? null,
      sub_category_id: data.sub_category_id ?? null,
      pages: data.pages ?? null,
      publication_year: data.publication_year ?? null,
      purchase_date: data.purchase_date ?? null,
      purchase_price: data.purchase_price ?? 0,
      condition: data.condition || 'good',
      description: data.description || '',
      keywords: data.keywords || '',
      status: data.status || 'available',
      is_verified: data.is_verified ?? 0,
      verified_by: data.verified_by || '',
      title_norm: data.title_norm || normalizeUrdu(data.title),
      author_norm: data.author_norm || normalizeUrdu(data.author),
      publisher_norm: data.publisher_norm || normalizeUrdu(data.publisher),
    };
  }

  private static _createCollection(db: any, data: Partial<Book>): Book {
    const totalVols = Math.max(1, Number(data.total_volumes) || 1);
    // Renderer sends copies-per-jild as total_copies/good_copies/bad_copies for
    // collections (BookModal payload). Honour them on every jild row.
    const copiesPerJild = Math.max(1, Number(data.total_copies) || 1);
    const goodPerJild = Math.max(0, Number(data.good_copies) || 0);
    const badPerJild = Math.max(0, Number(data.bad_copies) || 0);

    const parentId = this._insertBook(db, {
      ...this._commonRow(data),
      total_copies: 1,
      available_copies: 1,
      good_copies: 0,
      bad_copies: 0,
      is_multi_volume: 1,
      total_volumes: totalVols,
      book_type: 'collection',
      is_borrowable: 0,
      book_number: data.book_number ?? null,
      copy_number: data.copy_number ?? 1,
    });
    this._setAccession(db, parentId, null);
    this._saveLookups(data);

    for (let vol = 1; vol <= totalVols; vol++) {
      const volTitle = `${data.title} - Jild ${vol}`;
      const volId = this._insertBook(db, {
        ...this._commonRow(data),
        title: volTitle,
        title_norm: normalizeUrdu(volTitle),
        volume_number: vol,
        almari_id: data.almari_id ?? null,
        rack_id: data.rack_id ?? null,
        section_id: data.section_id ?? null,
        position_number: data.position_number ?? null,
        barcode: '',
        qr_code: data.qr_code || '',
        cover_image: data.cover_image ?? null,
        placement_image: data.placement_image ?? null,
        pdf_path: data.pdf_path ?? null,
        total_copies: copiesPerJild,
        available_copies: copiesPerJild,
        good_copies: 0,
        bad_copies: 0,
        parent_book_id: parentId,
        book_type: 'jild',
        is_borrowable: 1,
      });
      this._setAccession(db, volId, parentId);
      CopyService.createForBook(
        db,
        volId,
        this._copyConditions(copiesPerJild, data.condition, goodPerJild, badPerJild),
        {
          almari_id: data.almari_id ?? null,
          rack_id: data.rack_id ?? null,
          section_id: data.section_id ?? null,
          position_number: data.position_number ?? null,
        }
      );
    }

    return this.getById(parentId)!;
  }

  private static _copyConditions(
    count: number,
    condition?: string,
    good = 0,
    bad = 0
  ): BookCondition[] {
    const list: BookCondition[] = [];
    const goodCount = Math.min(count, Math.max(0, Math.floor(Number(good) || 0)));
    const badCount = Math.min(count - goodCount, Math.max(0, Math.floor(Number(bad) || 0)));
    for (let i = 0; i < goodCount; i++) list.push('good');
    for (let i = 0; i < badCount; i++) list.push('bad');
    const fallback: BookCondition = VALID_CONDITIONS.includes(String(condition) as BookCondition)
      ? (String(condition) as BookCondition)
      : 'good';
    while (list.length < count) list.push(fallback);
    return list;
  }

  private static _createVolume(db: any, data: Partial<Book>): Book {
    const copies = Math.max(1, Number(data.total_copies) || 1);
    const bookId = this._insertBook(db, {
      ...this._commonRow(data),
      volume_number: data.volume_number ?? null,
      almari_id: data.almari_id ?? null,
      rack_id: data.rack_id ?? null,
      section_id: data.section_id ?? null,
      position_number: data.position_number ?? null,
      barcode: '',
      qr_code: data.qr_code || '',
      cover_image: data.cover_image ?? null,
      placement_image: data.placement_image ?? null,
      pdf_path: data.pdf_path ?? null,
      total_copies: copies,
      available_copies: copies,
      good_copies: 0,
      bad_copies: 0,
      parent_book_id: data.parent_book_id,
      book_type: 'jild',
      is_borrowable: 1,
    });
    this._setAccession(db, bookId, data.parent_book_id);

    CopyService.createForBook(
      db,
      bookId,
      this._copyConditions(copies, data.condition, data.good_copies, data.bad_copies),
      {
        almari_id: data.almari_id ?? null,
        rack_id: data.rack_id ?? null,
        section_id: data.section_id ?? null,
        position_number: data.position_number ?? null,
      }
    );

    return this.getById(bookId)!;
  }

  private static _createKitaab(db: any, data: Partial<Book>): Book {
    const hasCopies = data.is_borrowable === 1 || (data.total_copies ?? 0) > 0;
    const copies = hasCopies ? Math.max(1, Number(data.total_copies) || 1) : 0;

    const bookId = this._insertBook(db, {
      ...this._commonRow(data),
      section_number: data.section_number ?? null,
      total_copies: copies,
      available_copies: copies,
      good_copies: 0,
      bad_copies: 0,
      parent_book_id: data.parent_book_id,
      book_type: 'kitaab',
      is_borrowable: hasCopies ? 1 : 0,
      book_number: data.book_number ?? null,
      copy_number: data.copy_number ?? 1,
    });
    this._setAccession(db, bookId, data.parent_book_id);
    this._saveLookups(data);

    if (copies > 0) {
      CopyService.createForBook(
        db,
        bookId,
        this._copyConditions(copies, data.condition, data.good_copies, data.bad_copies),
        {
          almari_id: data.almari_id ?? null,
          rack_id: data.rack_id ?? null,
          section_id: data.section_id ?? null,
          position_number: data.position_number ?? null,
        }
      );
    }

    return this.getById(bookId)!;
  }

  private static _createSingle(db: any, data: Partial<Book>): Book {
    const copies = Math.max(1, Number(data.total_copies) || 1);
    const bookId = this._insertBook(db, {
      ...this._commonRow(data),
      volume_number: data.volume_number ?? null,
      part_number: data.part_number ?? null,
      almari_id: data.almari_id ?? null,
      rack_id: data.rack_id ?? null,
      section_id: data.section_id ?? null,
      position_number: data.position_number ?? null,
      barcode: '',
      qr_code: data.qr_code || '',
      cover_image: data.cover_image ?? null,
      placement_image: data.placement_image ?? null,
      pdf_path: data.pdf_path ?? null,
      total_copies: copies,
      available_copies: copies,
      good_copies: 0,
      bad_copies: 0,
      book_type: 'single',
      is_borrowable: 1,
      book_number: data.book_number ?? null,
      copy_number: data.copy_number ?? 1,
    });
    this._setAccession(db, bookId, null);
    this._saveLookups(data);

    CopyService.createForBook(
      db,
      bookId,
      this._copyConditions(copies, data.condition, data.good_copies, data.bad_copies),
      {
        almari_id: data.almari_id ?? null,
        rack_id: data.rack_id ?? null,
        section_id: data.section_id ?? null,
        position_number: data.position_number ?? null,
      }
    );

    return this.getById(bookId)!;
  }

  // ===========================
  // Hierarchy
  // ===========================
  static getChildren(parentId: number): Book[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT b.*,
        a.name as almari_name, a.almari_number,
        r.rack_number,
        sec.section_number as section_label,
        c.category_number, sc.seq as sub_seq
      FROM books b
      LEFT JOIN almari a ON b.almari_id = a.id
      LEFT JOIN racks r ON b.rack_id = r.id
      LEFT JOIN sections sec ON b.section_id = sec.id
      LEFT JOIN categories c ON b.category_id = c.id
      LEFT JOIN sub_categories sc ON b.sub_category_id = sc.id
      WHERE b.parent_book_id = ? AND b.is_deleted = 0
      ORDER BY b.volume_number ASC, b.section_number ASC, b.title ASC
    `).all(parentId) as Book[];
  }

  static getVolumesByParent(parentId: number): Book[] {
    return this.getChildren(parentId);
  }

  static getAncestors(bookId: number): Book[] {
    const db = getDatabase();
    const ancestors: Book[] = [];
    let current = db.prepare('SELECT id, title, book_type, parent_book_id FROM books WHERE id = ?').get(bookId) as any;
    while (current && current.parent_book_id) {
      const parent = db.prepare('SELECT id, title, book_type, parent_book_id FROM books WHERE id = ?').get(current.parent_book_id) as any;
      if (parent) {
        ancestors.unshift(parent);
        current = parent;
      } else {
        break;
      }
    }
    return ancestors;
  }

  static getAncestorTitles(bookId: number): string {
    return this.getAncestors(bookId).map(a => a.title).join(' > ');
  }

  // ===========================
  // Update (with change history)
  // ===========================
  static update(id: number, data: Partial<Book>): Book {
    const db = getDatabase();
    const current = db.prepare(`${BOOK_SELECT} WHERE b.id = ?`).get(id) as Book | null;
    if (!current) throw new Error('Book not found');

    if (data.title !== undefined) data.title_norm = normalizeUrdu(data.title);
    if (data.author !== undefined) data.author_norm = normalizeUrdu(data.author);
    if (data.publisher !== undefined) data.publisher_norm = normalizeUrdu(data.publisher);

    // A serial collision can come from editing the book number OR moving the
    // book into another category (book numbers are per-category).
    const effectiveBookNumber =
      data.book_number !== undefined && data.book_number !== null ? Number(data.book_number) : current.book_number;
    const effectiveCategoryId = data.category_id !== undefined ? data.category_id : current.category_id;
    const serialChanged =
      (effectiveBookNumber !== null && effectiveBookNumber !== undefined && effectiveBookNumber !== current.book_number) ||
      (data.category_id !== undefined && data.category_id !== current.category_id);

    if (serialChanged && effectiveBookNumber !== null && effectiveBookNumber !== undefined) {
      this._assertSerialUnique(db, {
        category_id: effectiveCategoryId,
        sub_category_id: data.sub_category_id !== undefined ? data.sub_category_id : current.sub_category_id,
        book_number: effectiveBookNumber,
      }, id);
    }

    const copyCount = (db.prepare(
      'SELECT COUNT(*) as c FROM book_copies WHERE book_id = ?'
    ).get(id) as any).c as number;
    const isContainer = current.book_type === 'collection';
    // Physical copies are the source of truth for count fields. The edit form
    // always sends total_copies, so reconcile the copy rows instead of writing
    // the counts straight into `books`.
    const reconcileCopies = !isContainer && data.total_copies !== undefined;

    const fields: string[] = [];
    const values: any[] = [];

    const updateFields = [
      'isbn', 'title', 'title_ar', 'title_ur', 'author', 'translator',
      'publisher', 'edition', 'language', 'category_id', 'sub_category_id',
      'volume_number', 'part_number', 'section_number', 'pages', 'publication_year',
      'purchase_date', 'purchase_price', 'condition', 'description', 'keywords',
      'almari_id', 'rack_id', 'section_id', 'position_number', 'cover_image', 'placement_image', 'pdf_path', 'status',
      'total_copies', 'available_copies', 'good_copies', 'bad_copies', 'is_verified', 'verified_by',
      'parent_book_id', 'is_multi_volume', 'total_volumes',
      'book_type', 'is_borrowable',
      'book_number', 'copy_number',
      'title_norm', 'author_norm', 'publisher_norm',
    ] as const;

    for (const field of updateFields) {
      if (data[field] === undefined) continue;
      if (reconcileCopies && (
        field === 'total_copies' || field === 'available_copies' ||
        field === 'good_copies' || field === 'bad_copies'
      )) continue;
      fields.push(`${field} = ?`);
      values.push(data[field]);
    }

    if (data.total_copies !== undefined && !reconcileCopies && data.available_copies === undefined) {
      const oldTotal = current.total_copies ?? 0;
      const oldAvailable = current.available_copies ?? 0;
      const issuedCount = Math.max(0, oldTotal - oldAvailable);
      const newAvailable = Math.max(0, (data.total_copies as number) - issuedCount);
      fields.push('available_copies = ?');
      values.push(newAvailable);
    }

    if (fields.length === 0) return current;

    // Resolve display values for history before applying changes
    const historyDiffs: { field: string; oldV: string; newV: string }[] = [];
    const resolve = (field: string, val: unknown): string => {
      if (val === null || val === undefined || val === '') return '';
      if (field === 'category_id') {
        const r = db.prepare('SELECT name FROM categories WHERE id = ?').get(Number(val)) as any;
        return r ? r.name : String(val);
      }
      if (field === 'rack_id') {
        const r = db.prepare('SELECT rack_number FROM racks WHERE id = ?').get(Number(val)) as any;
        return r ? r.rack_number : String(val);
      }
      if (field === 'section_id') {
        const r = db.prepare('SELECT section_number FROM sections WHERE id = ?').get(Number(val)) as any;
        return r ? r.section_number : String(val);
      }
      return String(val);
    };
    for (const field of HISTORY_FIELDS) {
      if (data[field] !== undefined && data[field] !== current[field]) {
        historyDiffs.push({ field, oldV: resolve(field, current[field]), newV: resolve(field, data[field]) });
      }
    }

    const locationChanged =
      data.almari_id !== undefined || data.rack_id !== undefined ||
      data.section_id !== undefined || data.position_number !== undefined;

    fields.push("updated_at = datetime('now')");
    values.push(id);

    db.transaction(() => {
      db.prepare(`UPDATE books SET ${fields.join(', ')} WHERE id = ?`).run(...values);
      for (const diff of historyDiffs) {
        this._logHistory(id, diff.field, diff.oldV, diff.newV);
      }

      if (reconcileCopies) {
        this._reconcileCopies(db, id, Math.max(0, Number(data.total_copies) || 0), data);
      }

      // A shelf change at book level moves every physical copy. Per-copy
      // moves use CopyService.updateCopyLocation directly.
      if (copyCount > 0 && locationChanged) {
        const copies = db.prepare(
          'SELECT id FROM book_copies WHERE book_id = ? ORDER BY copy_number ASC'
        ).all(id) as any[];
        for (const copy of copies) {
          CopyService.updateCopyLocation(copy.id, {
            almari_id: data.almari_id !== undefined ? (data.almari_id as any) : undefined,
            rack_id: data.rack_id !== undefined ? (data.rack_id as any) : undefined,
            section_id: data.section_id !== undefined ? (data.section_id as any) : undefined,
            position_number: data.position_number !== undefined ? (data.position_number as any) : undefined,
          });
        }
      }
    })();

    if (!reconcileCopies && copyCount === 0 &&
      data.rack_id !== undefined && data.rack_id !== current.rack_id) {
      if (current.rack_id) {
        CopyService.recountRack(db, current.rack_id);
      }
      if (data.rack_id) {
        CopyService.recountRack(db, data.rack_id);

        db.prepare(`
          INSERT INTO book_movements (book_id, from_almari_id, from_rack_id, from_position, to_almari_id, to_rack_id, to_position)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, current.almari_id, current.rack_id, current.position_number,
          data.almari_id || current.almari_id, data.rack_id, data.position_number || null);
      }
    }

    if (data.title !== undefined || data.author !== undefined || data.publisher !== undefined) {
      this._saveLookups(data);
    }

    return this.getById(id)!;
  }

  /**
   * Grow/shrink the physical copy rows after an edit of `total_copies`.
   * Issued copies can never be removed; new copies inherit the book's shelf.
   */
  private static _reconcileCopies(db: any, bookId: number, target: number, data: Partial<Book>): void {
    const copies = db.prepare(
      'SELECT * FROM book_copies WHERE book_id = ? ORDER BY copy_number ASC'
    ).all(bookId) as any[];
    const issued = copies.filter(c => c.status === 'issued').length;

    if (target < issued) {
      throw new Error(`Cannot reduce copies below ${issued} — that many are currently issued`);
    }

    if (target > copies.length) {
      const book = db.prepare(
        'SELECT almari_id, rack_id, section_id, position_number, condition FROM books WHERE id = ?'
      ).get(bookId) as any;
      const fallback = VALID_CONDITIONS.includes(String(data.condition ?? book?.condition) as BookCondition)
        ? (String(data.condition ?? book?.condition) as BookCondition)
        : 'good';
      const conditions = Array.from({ length: target - copies.length }, () => fallback);
      CopyService.createForBook(db, bookId, conditions, {
        almari_id: book?.almari_id ?? null,
        rack_id: book?.rack_id ?? null,
        section_id: book?.section_id ?? null,
        position_number: book?.position_number ?? null,
      });
    } else if (target < copies.length) {
      const needed = copies.length - target;
      const removable = copies
        .filter(c => c.status !== 'issued')
        .sort((a, b) => b.copy_number - a.copy_number)
        .slice(0, needed);

      if (removable.length < needed) {
        throw new Error(`Cannot remove ${needed} copies — only ${removable.length} are not issued`);
      }

      const del = db.prepare('DELETE FROM book_copies WHERE id = ?');
      const racks = new Set<number>();
      for (const copy of removable) {
        del.run(copy.id);
        if (copy.rack_id) racks.add(copy.rack_id);
      }
      racks.forEach(rackId => CopyService.recountRack(db, rackId));
    }

    if (target === 0) {
      db.prepare(`
        UPDATE books SET
          total_copies = 0, available_copies = 0, good_copies = 0, bad_copies = 0,
          status = CASE WHEN status = 'lost' THEN 'lost' ELSE 'unavailable' END,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(bookId);
    } else {
      CopyService.syncBook(db, bookId);
    }
  }

  // ===========================
  // Soft delete / Recycle bin / Purge
  // ===========================
  private static _collectDescendants(db: any, bookId: number): number[] {
    const ids: number[] = [];
    const walk = (id: number) => {
      const children = db.prepare('SELECT id FROM books WHERE parent_book_id = ?').all(id) as any[];
      for (const c of children) {
        ids.push(c.id);
        walk(c.id);
      }
    };
    walk(bookId);
    return ids;
  }

  static delete(id: number): void {
    const db = getDatabase();
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as Book | undefined;
    if (!book) throw new Error('Book not found');
    if (book.is_deleted) throw new Error('Book is already in the Recycle Bin');

    const descendantIds = this._collectDescendants(db, id);
    const allIds = [id, ...descendantIds];

    // Guard against books with open loans. `books.status` is never set to
    // 'issued' (issue flow uses available_copies), so the real source of truth
    // is the open rows in issue_items.
    const placeholders = allIds.map(() => '?').join(',');
    const openLoans = (db.prepare(
      `SELECT COUNT(*) as c FROM issue_items WHERE book_id IN (${placeholders}) AND status = 'issued'`
    ).get(...allIds) as any).c;
    if (openLoans > 0) {
      throw new Error(`Cannot delete - ${openLoans} copy(ies) are currently issued`);
    }

    db.transaction(() => {
      const softDelete = db.prepare("UPDATE books SET is_deleted = 1, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?");
      const racks = new Set<number>();
      for (const bid of allIds) {
        softDelete.run(bid);
        const copyRacks = db.prepare(
          'SELECT DISTINCT rack_id FROM book_copies WHERE book_id = ? AND rack_id IS NOT NULL'
        ).all(bid) as any[];
        for (const r of copyRacks) racks.add(r.rack_id);
        const row = db.prepare('SELECT rack_id FROM books WHERE id = ?').get(bid) as any;
        if (row?.rack_id) racks.add(row.rack_id);
      }
      racks.forEach(rackId => CopyService.recountRack(db, rackId));
    })();
  }

  static restore(id: number): Book {
    const db = getDatabase();
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as Book | undefined;
    if (!book) throw new Error('Book not found');
    if (!book.is_deleted) throw new Error('Book is not in the Recycle Bin');

    // Serial numbers are unique among live root books (idx_books_serial). If
    // the number was handed out again while this book sat in the Recycle Bin,
    // restoring it would hit the DB constraint — report it clearly instead.
    if (book.parent_book_id === null && book.book_number !== null && book.book_number !== undefined) {
      const clash = db.prepare(`
        SELECT id, title FROM books
        WHERE is_deleted = 0 AND parent_book_id IS NULL
          AND book_number = ? AND COALESCE(category_id, 0) = COALESCE(?, 0) AND id != ?
        LIMIT 1
      `).get(book.book_number, book.category_id ?? null, id) as any;
      if (clash) {
        throw new Error(`Cannot restore: serial ${book.book_number} is now used by "${clash.title}" (#${clash.id}). Change one of the serial numbers first.`);
      }
    }

    const descendantIds = this._collectDescendants(db, id);
    const allIds = [id, ...descendantIds];

    db.transaction(() => {
      const restoreStmt = db.prepare('UPDATE books SET is_deleted = 0, deleted_at = NULL, updated_at = datetime(\'now\') WHERE id = ?');
      const racks = new Set<number>();
      for (const bid of allIds) {
        restoreStmt.run(bid);
        const copyRacks = db.prepare(
          'SELECT DISTINCT rack_id FROM book_copies WHERE book_id = ? AND rack_id IS NOT NULL'
        ).all(bid) as any[];
        for (const r of copyRacks) racks.add(r.rack_id);
        const row = db.prepare('SELECT rack_id FROM books WHERE id = ?').get(bid) as any;
        if (row?.rack_id) racks.add(row.rack_id);
      }
      racks.forEach(rackId => CopyService.recountRack(db, rackId));
    })();

    return this.getById(id)!;
  }

  static recycleList(params: PaginatedRequest): PaginatedResponse<Book> {
    const db = getDatabase();
    const { page = 1, limit = 20, search } = params;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE b.is_deleted = 1 AND b.parent_book_id IS NULL';
    const queryParams: any[] = [];
    if (search) {
      const like = `%${normalizeUrdu(search)}%`;
      whereClause += ' AND (b.title_norm LIKE ? OR b.author_norm LIKE ? OR b.accession_number LIKE ?)';
      queryParams.push(like, like, `%${search}%`);
    }

    const total = (db.prepare(`SELECT COUNT(*) as count FROM books b ${whereClause}`).get(...queryParams) as any).count;
    const items = db.prepare(`
      ${BOOK_SELECT}
      ${whereClause}
      ORDER BY b.deleted_at DESC
      LIMIT ? OFFSET ?
    `).all(...queryParams, limit, offset) as Book[];

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  static purge(id: number): void {
    const db = getDatabase();
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as Book | undefined;
    if (!book) throw new Error('Book not found');
    // Rack counts were already adjusted when the book was soft-deleted, so
    // permanent deletion must only be allowed from the Recycle Bin.
    if (!book.is_deleted) throw new Error('Book must be in the Recycle Bin before permanent deletion');

    db.transaction(() => {
      const allIds = [id, ...this._collectDescendants(db, id)];
      const placeholders = allIds.map(() => '?').join(',');

      // Remove every row that references these books, otherwise the FK
      // constraints block the DELETE (order matters).
      db.prepare(`DELETE FROM fines WHERE issue_id IN (SELECT id FROM issues WHERE book_id IN (${placeholders}))`).run(...allIds);
      db.prepare(`DELETE FROM returns WHERE issue_id IN (SELECT id FROM issues WHERE book_id IN (${placeholders}))`).run(...allIds);
      db.prepare(`DELETE FROM issue_items WHERE book_id IN (${placeholders})`).run(...allIds);
      db.prepare(`DELETE FROM issues WHERE book_id IN (${placeholders})`).run(...allIds);
      db.prepare(`DELETE FROM reservations WHERE book_id IN (${placeholders})`).run(...allIds);
      db.prepare(`DELETE FROM book_movements WHERE book_id IN (${placeholders})`).run(...allIds);
      db.prepare(`DELETE FROM book_copies WHERE book_id IN (${placeholders})`).run(...allIds);

      const deleteRecursive = (bookId: number) => {
        const children = db.prepare('SELECT id FROM books WHERE parent_book_id = ?').all(bookId) as any[];
        for (const child of children) deleteRecursive(child.id);
        db.prepare('DELETE FROM books WHERE id = ?').run(bookId);
      };
      deleteRecursive(id);
    })();
  }

  // ===========================
  // Search (normalized)
  // ===========================
  static search(query: string): Book[] {
    const db = getDatabase();
    if (!query || query.trim().length === 0) return [];

    const norm = normalizeUrdu(query);
    const results = db.prepare(`
      ${BOOK_SELECT}
      WHERE b.is_deleted = 0 AND (
        b.title_norm LIKE ? OR b.author_norm LIKE ? OR b.publisher_norm LIKE ?
        OR b.title LIKE ? OR b.author LIKE ?
        OR b.accession_number LIKE ? OR b.isbn LIKE ? OR b.barcode LIKE ?
        OR CAST(b.book_number AS TEXT) = ?
        OR b.keywords LIKE ? OR b.description LIKE ?
      )
      LIMIT 50
    `).all(
      `%${norm}%`, `%${norm}%`, `%${norm}%`,
      `%${query}%`, `%${query}%`,
      `%${query}%`, `%${query}%`, `%${query}%`,
      query.trim(),
      `%${query}%`, `%${query}%`
    ) as Book[];

    for (const r of results) {
      r.ancestor_titles = this.getAncestorTitles(r.id);
    }
    return results;
  }

  // ===========================
  // Change history
  // ===========================
  static getHistory(bookId: number) {
    const db = getDatabase();
    return db.prepare(`
      SELECT a.*, u.full_name as user_name
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE a.entity_type = 'book' AND a.entity_id = ?
      ORDER BY a.created_at DESC
      LIMIT 200
    `).all(bookId);
  }

  static getStats() {
    const db = getDatabase();
    return {
      total: (db.prepare('SELECT COUNT(*) as c FROM books WHERE is_deleted = 0').get() as any).c,
      available: (db.prepare("SELECT COUNT(*) as c FROM books WHERE status = 'available' AND is_deleted = 0").get() as any).c,
      // Open loans (books.status is never 'issued' — issue flow uses available_copies)
      issued: (db.prepare("SELECT COUNT(*) as c FROM issue_items WHERE status = 'issued'").get() as any).c,
      lost: (db.prepare("SELECT COUNT(*) as c FROM books WHERE status = 'lost' AND is_deleted = 0").get() as any).c,
      damaged: (db.prepare("SELECT COUNT(*) as c FROM books WHERE status = 'damaged' AND is_deleted = 0").get() as any).c,
    };
  }
}
