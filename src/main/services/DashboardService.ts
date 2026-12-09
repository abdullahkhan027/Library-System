// ===========================
// Dashboard Service
// ===========================
import { getDatabase } from '../database/connection';
import type { DashboardStats, DashboardNotification } from '../../shared/types';

export class DashboardService {
  static getStats(): DashboardStats {
    const db = getDatabase();

    // --- Spec counters ---
    // Total Books: live catalog entries (root rows; volumes are counted separately)
    const totalBooks = (db.prepare(
      'SELECT COUNT(*) as c FROM books WHERE is_deleted = 0 AND parent_book_id IS NULL'
    ).get() as any).c;
    // Total Copies: physical copies across every book / volume
    const totalCopies = (db.prepare(
      'SELECT COALESCE(SUM(total_copies), 0) as c FROM books WHERE is_deleted = 0'
    ).get() as any).c;
    // Total Volumes: individual jilds
    const totalVolumes = (db.prepare(
      "SELECT COUNT(*) as c FROM books WHERE is_deleted = 0 AND book_type = 'jild'"
    ).get() as any).c;
    // Currently Issued: open loan lines (one per volume on loan)
    const issuedCurrently = (db.prepare(
      "SELECT COUNT(*) as c FROM issue_items WHERE status = 'issued'"
    ).get() as any).c;
    // Available: copies sitting on the shelf right now
    const availableCopies = (db.prepare(
      'SELECT COALESCE(SUM(CASE WHEN available_copies > 0 THEN available_copies ELSE 0 END), 0) as c FROM books WHERE is_deleted = 0'
    ).get() as any).c;
    // Overdue: open issues past their due date — including rows already
    // flipped to status = 'overdue' (the old query missed those).
    const overdueBooks = (db.prepare(`
      SELECT COUNT(*) as c FROM issues
      WHERE (status = 'overdue')
         OR (status = 'issued' AND expected_return_date < date('now','localtime'))
    `).get() as any).c;
    // Issued today / returned today (dates are stored as local calendar days)
    const issuedToday = (db.prepare(
      "SELECT COUNT(*) as c FROM issues WHERE date(issue_date) = date('now','localtime')"
    ).get() as any).c;
    const booksReturnedToday = (db.prepare(`
      SELECT COUNT(*) as c FROM returns WHERE date(return_date) = date('now','localtime')
    `).get() as any).c;

    // --- Legacy counters still shown on the dashboard ---
    const availableBooks = (db.prepare(
      "SELECT COUNT(*) as c FROM books WHERE status = 'available' AND is_deleted = 0"
    ).get() as any).c;
    // Open loan lines — books.status is never 'issued' (issue flow uses available_copies)
    const issuedBooks = (db.prepare(
      "SELECT COUNT(*) as c FROM issue_items WHERE status = 'issued'"
    ).get() as any).c;
    const totalStudents = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status = 'active'").get() as any).c;
    const totalAlmari = (db.prepare('SELECT COUNT(*) as c FROM almari WHERE is_active = 1').get() as any).c;
    const totalRacks = (db.prepare('SELECT COUNT(*) as c FROM racks WHERE is_active = 1').get() as any).c;

    // Recently added books
    const recentlyAddedBooks = db.prepare(`
      SELECT b.*, c.name as category_name, a.name as almari_name, a.almari_number, r.rack_number
      FROM books b
      LEFT JOIN categories c ON b.category_id = c.id
      LEFT JOIN almari a ON b.almari_id = a.id
      LEFT JOIN racks r ON b.rack_id = r.id
      WHERE b.is_deleted = 0
      ORDER BY b.created_at DESC LIMIT 5
    `).all();

    // Recently issued books
    const recentlyIssuedBooks = db.prepare(`
      SELECT i.*, s.name as student_name, s.student_id as student_sid,
        b.title as book_title, b.accession_number as book_accession
      FROM issues i
      JOIN students s ON i.student_id = s.id
      JOIN books b ON i.book_id = b.id
      ORDER BY i.created_at DESC LIMIT 5
    `).all();

    // Category distribution
    const categoryDistribution = db.prepare(`
      SELECT c.name, COUNT(b.id) as count
      FROM categories c
      LEFT JOIN books b ON c.id = b.category_id
      GROUP BY c.id, c.name
      HAVING count > 0
      ORDER BY count DESC
      LIMIT 10
    `).all();

    // Monthly issues (last 6 months)
    const monthlyIssues = db.prepare(`
      SELECT 
        strftime('%Y-%m', i.issue_date) as month,
        COUNT(i.id) as issues,
        COUNT(r.id) as returns
      FROM issues i
      LEFT JOIN returns r ON i.id = r.issue_id
      WHERE i.issue_date >= date('now', '-6 months')
      GROUP BY strftime('%Y-%m', i.issue_date)
      ORDER BY month ASC
    `).all();

    return {
      totalBooks,
      totalCopies,
      totalVolumes,
      issuedCurrently,
      availableCopies,
      availableBooks,
      issuedBooks,
      issuedToday,
      overdueBooks,
      totalStudents,
      totalAlmari,
      totalRacks,
      booksReturnedToday,
      recentlyAddedBooks: recentlyAddedBooks as any,
      recentlyIssuedBooks: recentlyIssuedBooks as any,
      categoryDistribution: categoryDistribution as any,
      monthlyIssues: monthlyIssues as any,
    };
  }

  // ===========================
  // Notifications (due soon / overdue) — shown when enable_notification = 1
  // ===========================
  static getNotifications(): DashboardNotification[] {
    const db = getDatabase();

    const rows = db.prepare(`
      SELECT i.id as issue_id, i.expected_return_date as due_date, i.status,
             s.name as member_name, s.student_id as member_number,
             b.title as book_title, b.accession_number,
             CAST(julianday(date('now')) - julianday(date(i.expected_return_date)) AS INTEGER) as days
      FROM issues i
      JOIN students s ON i.student_id = s.id
      JOIN books b ON i.book_id = b.id
      WHERE i.status IN ('issued', 'overdue')
        AND date(i.expected_return_date) <= date('now', '+3 days')
      ORDER BY i.expected_return_date ASC
      LIMIT 20
    `).all() as any[];

    return rows.map(r => ({
      type: r.days > 0 || r.status === 'overdue' ? 'overdue' : 'due_soon',
      issue_id: r.issue_id,
      member_name: r.member_name,
      member_number: r.member_number,
      book_title: r.book_title,
      accession_number: r.accession_number,
      due_date: r.due_date,
      days: r.days,
    }));
  }
}
