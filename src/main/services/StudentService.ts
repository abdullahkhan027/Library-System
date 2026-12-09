// ===========================
// Student Service
// ===========================
import { getDatabase } from '../database/connection';
import type { Student, PaginatedRequest, PaginatedResponse } from '../../shared/types';

export class StudentService {
  static getAll(params: PaginatedRequest): PaginatedResponse<Student> {
    const db = getDatabase();
    const { page = 1, limit = 20, search, sortBy = 'created_at', sortOrder = 'desc', filters = {} } = params;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE s.is_deleted = 0';
    const queryParams: any[] = [];

    if (search) {
      const likeQuery = `%${search}%`;
      whereClause += ` AND (s.name LIKE ? OR s.student_id LIKE ? OR s.cnic LIKE ? OR s.phone LIKE ? OR s.address LIKE ? OR s.note LIKE ?)`;
      queryParams.push(likeQuery, likeQuery, likeQuery, likeQuery, likeQuery, likeQuery);
    }

    if (filters.status) {
      whereClause += ' AND s.status = ?';
      queryParams.push(filters.status);
    }
    if (filters.course) {
      whereClause += ' AND s.course = ?';
      queryParams.push(filters.course);
    }

    const allowedSorts = ['name', 'student_id', 'created_at', 'status'];
    const safeSortBy = allowedSorts.includes(sortBy) ? `s.${sortBy}` : 's.created_at';
    const safeSortOrder = sortOrder === 'asc' ? 'ASC' : 'DESC';

    const total = (db.prepare(`SELECT COUNT(*) as count FROM students s ${whereClause}`).get(...queryParams) as any).count;

    const items = db.prepare(`
      SELECT s.* FROM students s
      ${whereClause}
      ORDER BY ${safeSortBy} ${safeSortOrder}
      LIMIT ? OFFSET ?
    `).all(...queryParams, limit, offset) as Student[];

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  static getById(id: number): Student | null {
    const db = getDatabase();
    return db.prepare('SELECT * FROM students WHERE id = ? AND is_deleted = 0').get(id) as Student | null;
  }

  /** Next free member number (STD-00001, STD-00002, ...) based on the highest STD- number in use. */
  private static _nextMemberNumber(db: any): string {
    const rows = db.prepare('SELECT student_id FROM students').all() as any[];
    const used = new Set<string>();
    let max = 0;
    for (const r of rows) {
      const raw = String(r.student_id ?? '');
      used.add(raw);
      // Only numbers that already follow the generated format drive the sequence,
      // so a hand-picked member number like "LIB-77" cannot inflate STD- numbering.
      if (!/^STD-/i.test(raw)) continue;
      const n = parseInt(raw.replace(/\D/g, '') || '0', 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
    for (let i = 0; i < 100000; i++) {
      max += 1;
      const candidate = `STD-${String(max).padStart(5, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    return `STD-${Date.now()}`;
  }

  private static _assertMemberNumberFree(db: any, studentId: string, excludeId?: number): void {
    const row = db.prepare('SELECT id FROM students WHERE student_id = ?').get(studentId) as any;
    if (row && row.id !== excludeId) {
      throw new Error(`Member number already exists: ${studentId}`);
    }
  }

  static create(data: Partial<Student>): Student {
    const db = getDatabase();

    // Generate member number if not provided
    if (!data.student_id) {
      data.student_id = this._nextMemberNumber(db);
    } else {
      data.student_id = String(data.student_id).trim();
      this._assertMemberNumberFree(db, data.student_id);
    }

    const result = db.prepare(`
      INSERT INTO students (
        student_id, admission_number, name, father_name, class_name,
        course, phone, cnic, address, note, photo, joining_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.student_id, data.admission_number || '', data.name, data.father_name || '',
      data.class_name || '', data.course || '', data.phone || '', data.cnic || '',
      data.address || '', data.note || '', data.photo || null,
      data.joining_date || new Date().toISOString().split('T')[0],
      data.status || 'active'
    );

    return this.getById(result.lastInsertRowid as number)!;
  }

  static update(id: number, data: Partial<Student>): Student {
    const db = getDatabase();
    const fields: string[] = [];
    const values: any[] = [];

    if (data.student_id !== undefined) {
      const next = String(data.student_id).trim();
      this._assertMemberNumberFree(db, next, id);
      fields.push('student_id = ?');
      values.push(next);
    }

    const updateFields = [
      'admission_number', 'name', 'father_name', 'class_name',
      'course', 'phone', 'cnic', 'address', 'note', 'photo', 'status'
    ] as const;

    for (const field of updateFields) {
      if (data[field] !== undefined) {
        fields.push(`${field} = ?`);
        values.push(data[field]);
      }
    }

    if (fields.length === 0) return this.getById(id)!;

    fields.push("updated_at = datetime('now')");
    values.push(id);

    db.prepare(`UPDATE students SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return this.getById(id)!;
  }

  static delete(id: number): Student {
    const db = getDatabase();
    const student = db.prepare('SELECT * FROM students WHERE id = ? AND is_deleted = 0').get(id) as Student | undefined;
    if (!student) throw new Error('Student not found');

    const activeIssues = (db.prepare(
      `SELECT COUNT(*) as c FROM issues WHERE student_id = ? AND status IN ('issued','overdue')`
    ).get(id) as any).c;
    if (activeIssues > 0) {
      throw new Error(`Cannot delete: student has ${activeIssues} book(s) still issued`);
    }

    db.prepare(`
      UPDATE students SET is_deleted = 1, deleted_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(id);

    return db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Student;
  }

  static restore(id: number): Student {
    const db = getDatabase();
    const student = db.prepare('SELECT * FROM students WHERE id = ? AND is_deleted = 1').get(id) as Student | undefined;
    if (!student) throw new Error('Student is not in the Recycle Bin');

    db.prepare(`
      UPDATE students SET is_deleted = 0, deleted_at = NULL, updated_at = datetime('now')
      WHERE id = ?
    `).run(id);

    return db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Student;
  }

  static purge(id: number): void {
    const db = getDatabase();
    const student = db.prepare('SELECT * FROM students WHERE id = ? AND is_deleted = 1').get(id) as Student | undefined;
    if (!student) throw new Error('Student is not in the Recycle Bin');

    db.transaction(() => {
      // Remove every row that references the student, otherwise the FK
      // constraints block the DELETE (order matters).
      db.prepare('DELETE FROM fines WHERE student_id = ?').run(id);
      db.prepare('DELETE FROM returns WHERE issue_id IN (SELECT id FROM issues WHERE student_id = ?)').run(id);
      db.prepare('DELETE FROM issue_items WHERE issue_id IN (SELECT id FROM issues WHERE student_id = ?)').run(id);
      db.prepare('DELETE FROM issues WHERE student_id = ?').run(id);
      db.prepare('DELETE FROM reservations WHERE student_id = ?').run(id);
      db.prepare('DELETE FROM students WHERE id = ?').run(id);
    })();
  }

  static recycleList(params: PaginatedRequest): PaginatedResponse<Student> {
    const db = getDatabase();
    const { page = 1, limit = 20, search } = params;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE is_deleted = 1';
    const queryParams: any[] = [];

    if (search) {
      const likeQuery = `%${search}%`;
      whereClause += ` AND (name LIKE ? OR student_id LIKE ?)`;
      queryParams.push(likeQuery, likeQuery);
    }

    const total = (db.prepare(`SELECT COUNT(*) as count FROM students ${whereClause}`).get(...queryParams) as any).count;

    const items = db.prepare(`
      SELECT * FROM students
      ${whereClause}
      ORDER BY deleted_at DESC
      LIMIT ? OFFSET ?
    `).all(...queryParams, limit, offset) as Student[];

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
