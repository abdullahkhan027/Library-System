// ===========================
// Issue Service
// ===========================
import { getDatabase } from '../database/connection';
import { AuthService } from './AuthService';
import { ReservationService } from './ReservationService';
import { CopyService } from './CopyService';
import { daysBetweenDates, parseDbDate, todayLocalDateString, toLocalDateString } from '../../shared/utils';
import type { Issue, IssueItem, PaginatedRequest, PaginatedResponse, Return } from '../../shared/types';

export class IssueService {
  static getAll(params: PaginatedRequest): PaginatedResponse<Issue> {
    const db = getDatabase();
    const { page = 1, limit = 20, search, sortBy = 'issue_date', sortOrder = 'desc', filters = {} } = params;
    const offset = (page - 1) * limit;

    // Overdue is derived at read time — listing issues must not write to the
    // database. The expression is reused for status filters below.
    const overdueExpr = `(i.status = 'overdue' OR (i.status = 'issued' AND i.expected_return_date < date('now','localtime')))`;

    let whereClause = 'WHERE 1=1';
    const queryParams: any[] = [];

    if (search) {
      const likeQuery = `%${search}%`;
      whereClause += ' AND (i.issue_id LIKE ? OR s.name LIKE ? OR b.title LIKE ?)';
      queryParams.push(likeQuery, likeQuery, likeQuery);
    }

    if (filters.status === 'overdue') {
      whereClause += ` AND ${overdueExpr}`;
    } else if (filters.status === 'issued') {
      whereClause += ` AND i.status = 'issued' AND NOT ${overdueExpr}`;
    } else if (filters.status) {
      whereClause += ' AND i.status = ?';
      queryParams.push(filters.status);
    }

    if (filters.student_id) {
      whereClause += ' AND i.student_id = ?';
      queryParams.push(filters.student_id);
    }

    const allowedSorts = ['issue_date', 'expected_return_date', 'status'];
    const safeSortBy = allowedSorts.includes(sortBy) ? `i.${sortBy}` : 'i.issue_date';
    const safeSortOrder = sortOrder === 'asc' ? 'ASC' : 'DESC';

    const total = (db.prepare(`
      SELECT COUNT(*) as count 
      FROM issues i
      JOIN students s ON i.student_id = s.id
      JOIN books b ON i.book_id = b.id
      ${whereClause}
    `).get(...queryParams) as any).count;

    const items = db.prepare(`
      SELECT i.*,
        CASE WHEN ${overdueExpr} THEN 'overdue' ELSE i.status END as status,
        s.name as student_name, s.student_id as student_sid,
        b.title as book_title, b.accession_number as book_accession,
        u.full_name as issued_by_name
      FROM issues i
      JOIN students s ON i.student_id = s.id
      JOIN books b ON i.book_id = b.id
      LEFT JOIN users u ON i.issued_by = u.id
      ${whereClause}
      ORDER BY ${safeSortBy} ${safeSortOrder}
      LIMIT ? OFFSET ?
    `).all(...queryParams, limit, offset) as Issue[];

    // Batch-load all loan lines in one query instead of one query per issue
    if (items.length > 0) {
      const placeholders = items.map(() => '?').join(',');
      const allItems = db.prepare(`
        SELECT ii.*, b.title as book_title, b.accession_number as book_accession,
          b.condition as book_condition,
          a.name as almari_name, r.rack_number, sec.section_number as section_label,
          bc.copy_number,
          CASE WHEN ii.volume_number IS NOT NULL THEN 'Jild ' || ii.volume_number ELSE '' END as volume_label,
          CASE WHEN bc.id IS NOT NULL THEN 'Copy ' || bc.copy_number ELSE '' END as copy_label
        FROM issue_items ii
        JOIN books b ON ii.book_id = b.id
        LEFT JOIN book_copies bc ON ii.copy_id = bc.id
        LEFT JOIN almari a ON COALESCE(bc.almari_id, b.almari_id) = a.id
        LEFT JOIN racks r ON COALESCE(bc.rack_id, b.rack_id) = r.id
        LEFT JOIN sections sec ON COALESCE(bc.section_id, b.section_id) = sec.id
        WHERE ii.issue_id IN (${placeholders})
        ORDER BY ii.volume_number, ii.id
      `).all(...items.map(i => i.id)) as IssueItem[];

      const byIssue = new Map<number, IssueItem[]>();
      for (const item of allItems) {
        const list = byIssue.get(item.issue_id);
        if (list) list.push(item);
        else byIssue.set(item.issue_id, [item]);
      }
      for (const issue of items) {
        issue.items = byIssue.get(issue.id) || [];
      }
    }

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  static getIssueItems(issueId: number): IssueItem[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT ii.*, b.title as book_title, b.accession_number as book_accession,
        b.condition as book_condition,
        a.name as almari_name, r.rack_number, sec.section_number as section_label,
        bc.copy_number,
        CASE WHEN ii.volume_number IS NOT NULL THEN 'Jild ' || ii.volume_number ELSE '' END as volume_label,
        CASE WHEN bc.id IS NOT NULL THEN 'Copy ' || bc.copy_number ELSE '' END as copy_label
      FROM issue_items ii
      JOIN books b ON ii.book_id = b.id
      LEFT JOIN book_copies bc ON ii.copy_id = bc.id
      LEFT JOIN almari a ON COALESCE(bc.almari_id, b.almari_id) = a.id
      LEFT JOIN racks r ON COALESCE(bc.rack_id, b.rack_id) = r.id
      LEFT JOIN sections sec ON COALESCE(bc.section_id, b.section_id) = sec.id
      WHERE ii.issue_id = ?
      ORDER BY ii.volume_number, ii.id
    `).all(issueId) as IssueItem[];
  }

  static issueBook(data: {
    student_id: number;
    book_id: number;
    volume_book_ids?: number[];
    copy_ids?: number[];
    issue_date?: string;
    expected_return_date: string;
    condition_at_issue?: string;
    notes?: string;
  }): Issue {
    const db = getDatabase();
    const currentUserId = AuthService.getCurrentUserId();
    if (!currentUserId) throw new Error('Unauthorized');

    let issueId: number = 0;
    // Issuing volumes/copies of a collection loans the individual Jild rows —
    // the collection parent is only a container and is deliberately marked
    // non-borrowable.
    const hasExplicitCopies = Array.isArray(data.copy_ids) && data.copy_ids.length > 0;
    const issuingVolumes = hasExplicitCopies || (!!data.volume_book_ids && data.volume_book_ids.length > 0);

    interface IssueLine { book_id: number; copy_id: number | null }

    db.transaction(() => {
      const book = db.prepare(
        'SELECT status, available_copies, is_borrowable, book_type, is_multi_volume FROM books WHERE id = ? AND is_deleted = 0'
      ).get(data.book_id) as any;
      if (!book) throw new Error('Book not found');
      if (!book.is_borrowable && !issuingVolumes) throw new Error('This book is not borrowable');

      const student = db.prepare('SELECT status FROM students WHERE id = ?').get(data.student_id) as any;
      if (!student) throw new Error('Student not found');
      if (student.status !== 'active') throw new Error('Student account is not active');

      // Resolve one line per physical copy. When the client does not send copy
      // IDs (older callers) the first available copy is picked automatically.
      const lines: IssueLine[] = [];

      if (hasExplicitCopies) {
        const seen = new Set<number>();
        for (const rawId of data.copy_ids!) {
          const copyId = Number(rawId);
          if (!Number.isFinite(copyId) || seen.has(copyId)) continue;
          seen.add(copyId);

          const row = db.prepare(`
            SELECT bc.id as copy_id, bc.copy_number, bc.status as copy_status,
              b.id as book_id, b.title, b.is_borrowable, b.is_deleted
            FROM book_copies bc JOIN books b ON b.id = bc.book_id
            WHERE bc.id = ?
          `).get(copyId) as any;
          if (!row || row.is_deleted) throw new Error(`Copy #${copyId} not found`);
          if (!row.is_borrowable) throw new Error(`Book "${row.title}" (#${row.book_id}) is not borrowable`);
          if (row.copy_status !== 'available') {
            throw new Error(`Copy ${row.copy_number} of "${row.title}" is not available`);
          }
          lines.push({ book_id: row.book_id, copy_id: row.copy_id });
        }
        if (lines.length === 0) throw new Error('No copies selected');
      } else if (data.volume_book_ids && data.volume_book_ids.length > 0) {
        for (const id of [...new Set(data.volume_book_ids)]) {
          const b = db.prepare(
            'SELECT id, title, status, available_copies, is_borrowable FROM books WHERE id = ? AND is_deleted = 0'
          ).get(id) as any;
          if (!b) throw new Error(`Book #${id} not found`);
          if (!b.is_borrowable) throw new Error(`Book "${b.title}" (#${b.id}) is not borrowable`);
          const copy = CopyService.pickAvailableCopy(db, id);
          if (copy) lines.push({ book_id: id, copy_id: copy.id });
          else if (b.available_copies > 0) lines.push({ book_id: id, copy_id: null });
          else throw new Error(`No copies available for "${b.title}"`);
        }
      } else {
        if (!book.is_borrowable) throw new Error('This book is not borrowable');
        const copy = CopyService.pickAvailableCopy(db, data.book_id);
        if (copy) lines.push({ book_id: data.book_id, copy_id: copy.id });
        else if (book.available_copies > 0) lines.push({ book_id: data.book_id, copy_id: null });
        else throw new Error('This book is currently not available (no copies left)');
      }

      // Spec setting: max_books_per_student (enforced server-side)
      const maxSetting = db.prepare("SELECT value FROM settings WHERE key = 'max_books_per_student'").get() as any;
      const maxBooks = maxSetting ? parseInt(maxSetting.value) || 0 : 0;
      if (maxBooks > 0) {
        const openCount = (db.prepare(`
          SELECT COUNT(*) as c FROM issue_items ii
          JOIN issues i ON ii.issue_id = i.id
          WHERE i.student_id = ? AND ii.status = 'issued'
        `).get(data.student_id) as any).c;
        if (openCount + lines.length > maxBooks) {
          throw new Error(`This member already holds ${openCount} book(s); the limit is ${maxBooks} per member`);
        }
      }

      const fineSetting = db.prepare('SELECT value FROM settings WHERE key = ?').get('fine_per_day') as any;
      const finePerDay = fineSetting ? parseFloat(fineSetting.value) : 10;

      // Max over all rows: parsing only the last row's digits produced
      // duplicates when rows were removed or IDs were imported out of order.
      const maxRow = db.prepare(`
        SELECT COALESCE(MAX(CAST(substr(issue_id, 5) AS INTEGER)), 0) as m
        FROM issues WHERE issue_id LIKE 'ISS-%'
      `).get() as any;
      const issueIdStr = `ISS-${String((maxRow?.m ?? 0) + 1).padStart(6, '0')}`;

      const result = db.prepare(`
        INSERT INTO issues (issue_id, student_id, book_id, issue_date, expected_return_date, fine_per_day, notes, issued_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        issueIdStr, data.student_id, data.book_id,
        data.issue_date || new Date().toISOString().slice(0, 10),
        data.expected_return_date,
        finePerDay, data.notes || '', currentUserId
      );
      issueId = result.lastInsertRowid as number;

      const validConditions = ['good', 'acceptable', 'bad'];
      for (const line of lines) {
        const b = db.prepare('SELECT volume_number, condition FROM books WHERE id = ?').get(line.book_id) as any;
        const copy = line.copy_id
          ? db.prepare('SELECT condition FROM book_copies WHERE id = ?').get(line.copy_id) as any
          : null;
        // Condition at issue: the one chosen for this loan, else the copy's own
        // condition, else the book's — validated against the allowed set.
        const conditionAtIssue = validConditions.includes(String(data.condition_at_issue))
          ? String(data.condition_at_issue)
          : (validConditions.includes(String(copy?.condition))
            ? String(copy.condition)
            : (validConditions.includes(String(b?.condition)) ? String(b.condition) : 'good'));

        db.prepare(`
          INSERT INTO issue_items (issue_id, book_id, copy_id, volume_number, condition_at_issue, status)
          VALUES (?, ?, ?, ?, ?, 'issued')
        `).run(issueId, line.book_id, line.copy_id, b?.volume_number ?? null, conditionAtIssue);

        if (line.copy_id) {
          db.prepare(
            "UPDATE book_copies SET status = 'issued', updated_at = datetime('now') WHERE id = ?"
          ).run(line.copy_id);
          CopyService.syncBook(db, line.book_id);
        } else {
          db.prepare(`
            UPDATE books SET 
              available_copies = MAX(0, available_copies - 1),
              status = CASE WHEN available_copies - 1 <= 0 THEN 'unavailable' ELSE 'available' END,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(line.book_id);
        }
      }

      // NOTE: collection parents are containers (is_borrowable = 0); only the
      // physical jild/copy rows above change state.
    })();

    return db.prepare(`
      SELECT i.*, s.name as student_name, b.title as book_title
      FROM issues i JOIN students s ON i.student_id = s.id JOIN books b ON i.book_id = b.id
      WHERE i.id = ?
    `).get(issueId) as Issue;
  }

  static renewIssue(data: { issue_id: number; days?: number }): Issue {
    const db = getDatabase();
    const currentUserId = AuthService.getCurrentUserId();
    if (!currentUserId) throw new Error('Unauthorized');

    const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(data.issue_id) as Issue;
    if (!issue) throw new Error('Issue record not found');
    if (issue.status !== 'issued' && issue.status !== 'overdue') {
      throw new Error(`Cannot renew: book is already ${issue.status}`);
    }

    const renewSetting = db.prepare("SELECT value FROM settings WHERE key = 'default_borrow_days'").get() as any;
    const days = data.days && data.days > 0 ? data.days : (renewSetting ? parseInt(renewSetting.value) || 14 : 14);

    const base = parseDbDate(issue.expected_return_date) ?? new Date();
    const today = new Date();
    const start = base > today ? new Date(base) : today;
    start.setDate(start.getDate() + days);
    const nextDate = toLocalDateString(start);

    db.prepare(`
      UPDATE issues SET
        expected_return_date = ?,
        renew_count = renew_count + 1,
        last_renewed_at = datetime('now'),
        status = CASE WHEN status = 'overdue' THEN 'issued' ELSE status END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(nextDate, data.issue_id);

    return db.prepare(`
      SELECT i.*, s.name as student_name, b.title as book_title
      FROM issues i JOIN students s ON i.student_id = s.id JOIN books b ON i.book_id = b.id
      WHERE i.id = ?
    `).get(data.issue_id) as Issue;
  }

  static returnBook(data: {
    issue_id: number;
    item_ids?: number[];
    condition_on_return: string;
    damage_notes?: string;
    lost_notes?: string;
    is_lost?: boolean;
  }): Return | null {
    const db = getDatabase();
    const currentUserId = AuthService.getCurrentUserId();
    if (!currentUserId) throw new Error('Unauthorized');

    let returnRecord: Return | null = null;

    db.transaction(() => {
      const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(data.issue_id) as Issue;
      if (!issue) throw new Error('Issue record not found');
      if (issue.status !== 'issued' && issue.status !== 'overdue') throw new Error(`Book is already ${issue.status}`);

      // All open items for this issue
      const openItems = db.prepare(`
        SELECT * FROM issue_items WHERE issue_id = ? AND status = 'issued'
      `).all(data.issue_id) as IssueItem[];
      if (openItems.length === 0) throw new Error('No open items to return');

      // Which items to return now
      const itemsToReturn = data.item_ids && data.item_ids.length > 0
        ? openItems.filter(it => data.item_ids!.includes(it.id))
        : openItems;
      if (itemsToReturn.length === 0) throw new Error('No matching open items selected');

      // Fine / overdue: compare local calendar dates. Returning on the due
      // date must never incur a fine (the old UTC-midnight + Math.ceil
      // comparison charged a full day on the due date itself).
      const daysOverdue = Math.max(0, daysBetweenDates(String(issue.expected_return_date).slice(0, 10), todayLocalDateString()));
      const fineAmount = daysOverdue * issue.fine_per_day;

      const newStatus = data.is_lost ? 'lost' : 'returned';
      const bookCondition = (data.condition_on_return === 'good' || data.condition_on_return === 'acceptable' || data.condition_on_return === 'bad')
        ? data.condition_on_return
        : 'bad';

      // Update each returned/lost item
      for (const item of itemsToReturn) {
        db.prepare(`
          UPDATE issue_items SET
            status = ?,
            return_date = datetime('now'),
            condition_at_return = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(newStatus, bookCondition, item.id);

        const copy = item.copy_id
          ? db.prepare('SELECT id, rack_id FROM book_copies WHERE id = ?').get(item.copy_id) as any
          : null;

        if (copy) {
          // The physical copy is the source of truth: release it (or mark it
          // lost) and mirror the counts back onto the book row.
          db.prepare(`
            UPDATE book_copies SET status = ?, condition = ?, updated_at = datetime('now')
            WHERE id = ?
          `).run(data.is_lost ? 'lost' : 'available', bookCondition, copy.id);
          db.prepare(
            "UPDATE books SET condition = ?, updated_at = datetime('now') WHERE id = ?"
          ).run(bookCondition, item.book_id);
          CopyService.syncBook(db, item.book_id);
          if (copy.rack_id) CopyService.recountRack(db, copy.rack_id);
        } else if (data.is_lost) {
          // Legacy loan line without a copy: the copy was already removed from
          // available_copies at issue time; only the total shrinks.
          db.prepare(`
            UPDATE books SET
              total_copies = MAX(0, total_copies - 1),
              status = CASE WHEN available_copies <= 0 THEN 'lost' ELSE 'available' END,
              condition = ?,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(bookCondition, item.book_id);
        } else {
          db.prepare(`
            UPDATE books SET 
              available_copies = available_copies + 1,
              status = 'available',
              condition = ?,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(bookCondition, item.book_id);
        }
      }

      // Fines only once (on issue header) when completing or when overdue returned
      if (fineAmount > 0 && itemsToReturn.length > 0) {
        const existingFine = db.prepare('SELECT id FROM fines WHERE issue_id = ?').get(data.issue_id);
        if (!existingFine) {
          db.prepare(`
            INSERT INTO fines (issue_id, student_id, amount, reason)
            VALUES (?, ?, ?, ?)
          `).run(data.issue_id, issue.student_id, fineAmount, `Overdue fine for ${daysOverdue} days`);
        }
      }

      if (data.is_lost && itemsToReturn.length > 0) {
        const existingLostFine = db.prepare(
          `SELECT id FROM fines WHERE issue_id = ? AND reason LIKE '%lost%'`
        ).get(data.issue_id);
        if (!existingLostFine) {
          db.prepare(`
            INSERT INTO fines (issue_id, student_id, amount, reason)
            VALUES (?, ?, ?, ?)
          `).run(data.issue_id, issue.student_id, 1000, 'Fine for lost book');
        }
      }

      // Remaining open items?
      const remaining = (db.prepare(
        `SELECT COUNT(*) as c FROM issue_items WHERE issue_id = ? AND status = 'issued'`
      ).get(data.issue_id) as any).c;

      if (remaining === 0) {
        // Full return: header + returns row (UNIQUE(issue_id) so only once)
        db.prepare('UPDATE issues SET status = ?, updated_at = datetime(\'now\') WHERE id = ?')
          .run(data.is_lost ? 'lost' : 'returned', data.issue_id);

        const existingReturn = db.prepare('SELECT id FROM returns WHERE issue_id = ?').get(data.issue_id);
        if (!existingReturn) {
          const result = db.prepare(`
            INSERT INTO returns (issue_id, days_overdue, condition_on_return, damage_notes, lost_notes, fine_amount, received_by)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            data.issue_id, daysOverdue, bookCondition,
            data.damage_notes || '', data.lost_notes || '', fineAmount, currentUserId
          );
          returnRecord = db.prepare('SELECT * FROM returns WHERE id = ?').get(result.lastInsertRowid) as Return;
        } else {
          returnRecord = db.prepare('SELECT * FROM returns WHERE issue_id = ?').get(data.issue_id) as Return;
        }

        // Spec: a returned copy is held for the next member in the reservation
        // queue (enable_reservation). Lost copies are never served.
        if (!data.is_lost) {
          const servedBookIds = new Set<number>([issue.book_id]);
          itemsToReturn.forEach(it => servedBookIds.add(it.book_id));
          for (const id of servedBookIds) ReservationService.serveNextOnReturn(id);
        }
      } else {
        // Partial return: issue stays open, no returns header yet
        returnRecord = null;
      }
    })();

    return returnRecord;
  }
}
