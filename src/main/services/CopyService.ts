// ===========================
// Copy Service
// Physical copies of a book/Jild. One row per copy, each with its own shelf
// location and status. `books` keeps mirrored counts so listings/dashboard
// keep working; every write goes through syncBook().
// ===========================
import { getDatabase } from '../database/connection';
import { AuthService } from './AuthService';
import type { BookCondition, BookCopy, BookStatus } from '../../shared/types';

export const COPY_SELECT = `
  SELECT bc.*,
    b.title as book_title, b.accession_number as book_accession, b.volume_number,
    a.name as almari_name, a.almari_number,
    r.rack_number,
    sec.section_number as section_label,
    (SELECT s.name FROM issue_items ii
       JOIN issues i ON i.id = ii.issue_id
       JOIN students s ON s.id = i.student_id
       WHERE ii.copy_id = bc.id AND ii.status = 'issued' LIMIT 1) as issued_to,
    (SELECT i.issue_date FROM issue_items ii
       JOIN issues i ON i.id = ii.issue_id
       WHERE ii.copy_id = bc.id AND ii.status = 'issued' LIMIT 1) as issued_at,
    (SELECT i.expected_return_date FROM issue_items ii
       JOIN issues i ON i.id = ii.issue_id
       WHERE ii.copy_id = bc.id AND ii.status = 'issued' LIMIT 1) as due_date
  FROM book_copies bc
  JOIN books b ON bc.book_id = b.id
  LEFT JOIN almari a ON bc.almari_id = a.id
  LEFT JOIN racks r ON bc.rack_id = r.id
  LEFT JOIN sections sec ON bc.section_id = sec.id
`;

const VALID_STATUSES: BookStatus[] = ['available', 'issued', 'lost', 'damaged', 'reserved', 'unavailable'];
const VALID_CONDITIONS: BookCondition[] = ['good', 'acceptable', 'bad'];

function validCondition(value: unknown): BookCondition {
  return VALID_CONDITIONS.includes(String(value) as BookCondition) ? (String(value) as BookCondition) : 'good';
}

interface CopyLocation {
  almari_id?: number | null;
  rack_id?: number | null;
  section_id?: number | null;
  position_number?: number | null;
}

export class CopyService {
  // ===========================
  // Queries
  // ===========================
  static getCopies(bookId: number): BookCopy[] {
    const db = getDatabase();
    return db.prepare(`${COPY_SELECT} WHERE bc.book_id = ? ORDER BY bc.copy_number ASC`).all(bookId) as BookCopy[];
  }

  /** Copies of every Jild inside a collection (used by issue + edit screens). */
  static getCopiesForVolumes(parentId: number): BookCopy[] {
    const db = getDatabase();
    return db.prepare(`
      ${COPY_SELECT}
      WHERE b.parent_book_id = ? AND b.is_deleted = 0
      ORDER BY b.volume_number ASC, b.id ASC, bc.copy_number ASC
    `).all(parentId) as BookCopy[];
  }

  // ===========================
  // Creation (transaction helpers — accept an open db connection)
  // ===========================
  static createForBook(
    db: any,
    bookId: number,
    conditions: BookCondition[],
    loc: CopyLocation
  ): number[] {
    const next = db.prepare(
      'SELECT COALESCE(MAX(copy_number), 0) as m FROM book_copies WHERE book_id = ?'
    ).get(bookId) as any;
    let copyNumber = Number(next?.m) || 0;

    const insert = db.prepare(`
      INSERT INTO book_copies
        (book_id, copy_number, almari_id, rack_id, section_id, position_number, status, condition, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'available', ?, '')
    `);

    const ids: number[] = [];
    const list = conditions.length > 0 ? conditions : ['good' as BookCondition];
    for (const condition of list) {
      copyNumber += 1;
      const id = insert.run(
        bookId,
        copyNumber,
        loc.almari_id ?? null,
        loc.rack_id ?? null,
        loc.section_id ?? null,
        loc.position_number ?? null,
        validCondition(condition)
      ).lastInsertRowid as number;
      ids.push(id);
    }

    this.syncBook(db, bookId);
    if (loc.rack_id) this.recountRack(db, loc.rack_id);
    return ids;
  }

  /** First available copy of a book (fallback when the client did not pick one). */
  static pickAvailableCopy(db: any, bookId: number): any | null {
    return db.prepare(
      "SELECT * FROM book_copies WHERE book_id = ? AND status = 'available' ORDER BY copy_number ASC LIMIT 1"
    ).get(bookId) ?? null;
  }

  // ===========================
  // Location management
  // ===========================
  static updateCopyLocation(copyId: number, data: CopyLocation): BookCopy {
    const db = getDatabase();
    const userId = AuthService.getCurrentUserId();
    let updated!: BookCopy;

    db.transaction(() => {
      const copy = db.prepare('SELECT * FROM book_copies WHERE id = ?').get(copyId) as any;
      if (!copy) throw new Error('Copy not found');
      const book = db.prepare('SELECT id, is_deleted FROM books WHERE id = ?').get(copy.book_id) as any;
      if (!book || book.is_deleted) throw new Error('Book not found or in the Recycle Bin');

      let almariId = data.almari_id !== undefined ? data.almari_id : copy.almari_id;
      let rackId = data.rack_id !== undefined ? data.rack_id : copy.rack_id;
      let sectionId = data.section_id !== undefined ? data.section_id : copy.section_id;
      const position = data.position_number !== undefined ? data.position_number : copy.position_number;

      // Keep the hierarchy consistent when shelves are cleared.
      if (!almariId) { rackId = null; sectionId = null; }
      else if (!rackId) { sectionId = null; }

      if (almariId) {
        const almari = db.prepare('SELECT id FROM almari WHERE id = ?').get(almariId);
        if (!almari) throw new Error('Almari not found');
      }
      if (rackId) {
        const rack = db.prepare('SELECT id, almari_id FROM racks WHERE id = ?').get(rackId) as any;
        if (!rack) throw new Error('Rack not found');
        if (almariId && rack.almari_id !== almariId) throw new Error('Rack does not belong to this Almari');
      }
      if (sectionId) {
        if (!rackId) throw new Error('Section requires a Rack');
        const section = db.prepare('SELECT id, rack_id FROM sections WHERE id = ?').get(sectionId) as any;
        if (!section) throw new Error('Section not found');
        if (section.rack_id !== rackId) throw new Error('Section does not belong to this Rack');
      }

      db.prepare(`
        UPDATE book_copies SET
          almari_id = ?, rack_id = ?, section_id = ?, position_number = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(almariId ?? null, rackId ?? null, sectionId ?? null, position ?? null, copyId);

      if ((copy.rack_id !== rackId || copy.almari_id !== almariId) && rackId && almariId) {
        db.prepare(`
          INSERT INTO book_movements
            (book_id, copy_id, from_almari_id, from_rack_id, from_position,
             to_almari_id, to_rack_id, to_position, moved_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          copy.book_id, copyId,
          copy.almari_id ?? null, copy.rack_id ?? null, copy.position_number ?? null,
          almariId, rackId, position ?? null, userId
        );
      }

      this.recountRack(db, copy.rack_id);
      if (rackId) this.recountRack(db, rackId);
      this.syncBook(db, copy.book_id);

      updated = db.prepare(`${COPY_SELECT} WHERE bc.id = ?`).get(copyId) as BookCopy;
    })();

    return updated;
  }

  // ===========================
  // Status / condition corrections
  // ===========================
  static updateCopy(copyId: number, data: { status?: string; condition?: string; notes?: string }): BookCopy {
    const db = getDatabase();
    let updated!: BookCopy;

    db.transaction(() => {
      const copy = db.prepare('SELECT * FROM book_copies WHERE id = ?').get(copyId) as any;
      if (!copy) throw new Error('Copy not found');
      const book = db.prepare('SELECT id, is_deleted FROM books WHERE id = ?').get(copy.book_id) as any;
      if (!book || book.is_deleted) throw new Error('Book not found or in the Recycle Bin');

      if (data.status !== undefined) {
        if (!VALID_STATUSES.includes(data.status as BookStatus)) throw new Error('Invalid copy status');
        if (data.status === 'issued') throw new Error('Copies are marked issued through the issue flow');
      }
      if (data.condition !== undefined && !VALID_CONDITIONS.includes(data.condition as BookCondition)) {
        throw new Error('Invalid copy condition');
      }

      const status = (data.status ?? copy.status) as BookStatus;
      const condition = (data.condition ?? copy.condition) as BookCondition;
      const notes = data.notes !== undefined ? String(data.notes) : copy.notes;

      db.prepare(`
        UPDATE book_copies SET status = ?, condition = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(status, condition, notes, copyId);

      if (copy.rack_id && (status === 'lost' || copy.status === 'lost')) {
        this.recountRack(db, copy.rack_id);
      }
      this.syncBook(db, copy.book_id);

      updated = db.prepare(`${COPY_SELECT} WHERE bc.id = ?`).get(copyId) as BookCopy;
    })();

    return updated;
  }

  // ===========================
  // Mirrored counts / shelf on the books row + rack usage
  // ===========================
  static syncBook(db: any, bookId: number): void {
    const copies = db.prepare(
      'SELECT * FROM book_copies WHERE book_id = ? ORDER BY copy_number ASC'
    ).all(bookId) as any[];
    if (copies.length === 0) return;

    const live = copies.filter(c => c.status !== 'lost');
    const total = live.length;
    const available = copies.filter(c => c.status === 'available').length;
    const good = live.filter(c => c.condition === 'good').length;
    const bad = live.filter(c => c.condition === 'bad').length;

    const primary = live.find(c => c.rack_id) || live[0] || copies[0];
    const status = total === 0 ? 'lost' : available > 0 ? 'available' : 'unavailable';

    db.prepare(`
      UPDATE books SET
        total_copies = ?, available_copies = ?, good_copies = ?, bad_copies = ?,
        status = ?,
        almari_id = ?, rack_id = ?, section_id = ?, position_number = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      total, available, good, bad, status,
      primary.almari_id ?? null, primary.rack_id ?? null,
      primary.section_id ?? null, primary.position_number ?? null,
      bookId
    );
  }

  static recountRack(db: any, rackId: number | null | undefined): void {
    if (!rackId) return;
    db.prepare(`
      UPDATE racks SET current_count = (
        SELECT COUNT(*)
        FROM book_copies bc
        JOIN books b ON b.id = bc.book_id
        WHERE bc.rack_id = ?
          AND b.is_deleted = 0
          AND bc.status != 'lost'
      )
      WHERE id = ?
    `).run(rackId, rackId);
  }
}
