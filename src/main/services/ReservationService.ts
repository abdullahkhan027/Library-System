// ===========================
// Reservation Service (spec: enable_reservation — hold on return)
// ===========================
import { getDatabase } from '../database/connection';
import type { Reservation } from '../../shared/types';

const SELECT = `
  SELECT r.*, b.title as book_title, b.accession_number,
         s.name as student_name, s.student_id as student_number
  FROM reservations r
  JOIN books b ON r.book_id = b.id
  JOIN students s ON r.student_id = s.id
`;

export class ReservationService {
  static getAll(params: {
    book_id?: number;
    student_id?: number;
    status?: string;
    page?: number;
    limit?: number;
  } = {}): { items: Reservation[]; total: number; page: number; limit: number; totalPages: number } {
    const db = getDatabase();
    const { book_id, student_id, status = 'pending', page = 1, limit = 50 } = params;

    const clauses: string[] = [];
    const args: any[] = [];
    if (book_id) { clauses.push('r.book_id = ?'); args.push(book_id); }
    if (student_id) { clauses.push('r.student_id = ?'); args.push(student_id); }
    if (status && status !== 'all') { clauses.push('r.status = ?'); args.push(status); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const total = (db.prepare(`SELECT COUNT(*) as c FROM reservations r ${where}`).get(...args) as any).c;
    const items = db.prepare(`
      ${SELECT}
      ${where}
      ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,
               r.queue_position ASC, r.id ASC
      LIMIT ? OFFSET ?
    `).all(...args, limit, (page - 1) * limit) as Reservation[];

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  static create(data: { book_id: number; student_id: number }): Reservation {
    const db = getDatabase();
    const book_id = Number(data.book_id);
    const student_id = Number(data.student_id);
    if (!book_id || !student_id) throw new Error('Both a book and a member are required');

    // Spec setting: enable_reservation (enforced server-side)
    const enabled = db.prepare("SELECT value FROM settings WHERE key = 'enable_reservation'").get() as any;
    if (enabled && enabled.value === '0') throw new Error('Reservations are disabled in Settings');

    const book = db.prepare('SELECT id, is_deleted FROM books WHERE id = ?').get(book_id) as any;
    if (!book || book.is_deleted) throw new Error('Book not found');
    const student = db.prepare('SELECT id, status, is_deleted FROM students WHERE id = ?').get(student_id) as any;
    if (!student || student.is_deleted) throw new Error('Member not found');
    if (student.status !== 'active') throw new Error('Member is not active');

    const duplicate = db.prepare(`
      SELECT id FROM reservations WHERE book_id = ? AND student_id = ? AND status = 'pending'
    `).get(book_id, student_id) as any;
    if (duplicate) throw new Error('This member already has a pending reservation for this book');

    const queue = (db.prepare(`
      SELECT COUNT(*) as c FROM reservations WHERE book_id = ? AND status = 'pending'
    `).get(book_id) as any).c + 1;

    const result = db.prepare(`
      INSERT INTO reservations (book_id, student_id, status, queue_position)
      VALUES (?, ?, 'pending', ?)
    `).run(book_id, student_id, queue);

    return db.prepare(`${SELECT} WHERE r.id = ?`).get(result.lastInsertRowid) as Reservation;
  }

  static cancel(id: number): boolean {
    const db = getDatabase();
    const row = db.prepare('SELECT status FROM reservations WHERE id = ?').get(id) as any;
    if (!row) throw new Error('Reservation not found');
    if (row.status !== 'pending') throw new Error(`Reservation is already ${row.status}`);
    db.prepare(`UPDATE reservations SET status = 'cancelled' WHERE id = ?`).run(id);
    this.requeue(id);
    return true;
  }

  static fulfill(id: number): boolean {
    const db = getDatabase();
    const row = db.prepare('SELECT status FROM reservations WHERE id = ?').get(id) as any;
    if (!row) throw new Error('Reservation not found');
    db.prepare(`UPDATE reservations SET status = 'fulfilled' WHERE id = ?`).run(id);
    this.requeue(id);
    return true;
  }

  /**
   * Called by IssueService after a full return: the oldest pending hold on
   * that book is served, so the librarian can issue it to the next member.
   * Returns the reservation that was served, or null when nobody is waiting.
   */
  static serveNextOnReturn(bookId: number): Reservation | null {
    const db = getDatabase();
    const next = db.prepare(`
      SELECT id FROM reservations
      WHERE book_id = ? AND status = 'pending'
      ORDER BY queue_position ASC, id ASC
      LIMIT 1
    `).get(bookId) as any;
    if (!next) return null;

    db.prepare(`UPDATE reservations SET status = 'fulfilled' WHERE id = ?`).run(next.id);
    this.requeue(next.id);
    return db.prepare(`${SELECT} WHERE r.id = ?`).get(next.id) as Reservation;
  }

  /** Keep queue positions 1..n for the remaining pending holds on a book. */
  private static requeue(reservationId: number): void {
    const db = getDatabase();
    const book = db.prepare('SELECT book_id FROM reservations WHERE id = ?').get(reservationId) as any;
    if (!book) return;
    const pending = db.prepare(`
      SELECT id FROM reservations
      WHERE book_id = ? AND status = 'pending'
      ORDER BY queue_position ASC, id ASC
    `).all(book.book_id) as any[];
    const update = db.prepare('UPDATE reservations SET queue_position = ? WHERE id = ?');
    pending.forEach((row, index) => update.run(index + 1, row.id));
  }
}
