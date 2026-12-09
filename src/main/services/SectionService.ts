// ===========================
// Section Service (sections belong to a Rack)
// ===========================
import { getDatabase } from '../database/connection';
import type { Section } from '../../shared/types';

export class SectionService {
  static getAll(): Section[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT s.*, r.rack_number, a.name as almari_name, a.almari_number
      FROM sections s
      JOIN racks r ON s.rack_id = r.id
      JOIN almari a ON r.almari_id = a.id
      WHERE s.is_active = 1 AND r.is_active = 1 AND a.is_active = 1
      ORDER BY a.almari_number ASC, r.rack_number ASC, s.section_number ASC
    `).all() as Section[];
  }

  static getByRack(rackId: number): Section[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT s.*, r.rack_number
      FROM sections s
      JOIN racks r ON s.rack_id = r.id
      WHERE s.rack_id = ? AND s.is_active = 1
      ORDER BY s.section_number ASC
    `).all(rackId) as Section[];
  }

  static getById(id: number): Section | null {
    const db = getDatabase();
    return db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as Section | null;
  }

  static create(data: { rack_id: number; section_number: string; label?: string }): Section {
    const db = getDatabase();
    const rack = db.prepare('SELECT id FROM racks WHERE id = ?').get(data.rack_id);
    if (!rack) throw new Error('Rack not found');
    if (!data.section_number || !String(data.section_number).trim()) {
      throw new Error('Section number is required');
    }
    const exists = db
      .prepare('SELECT id FROM sections WHERE rack_id = ? AND section_number = ?')
      .get(data.rack_id, String(data.section_number).trim());
    if (exists) throw new Error('This section already exists for the selected rack');

    const result = db.prepare(`
      INSERT INTO sections (rack_id, section_number, label)
      VALUES (?, ?, ?)
    `).run(data.rack_id, String(data.section_number).trim(), data.label || '');
    return this.getById(result.lastInsertRowid as number)!;
  }

  static update(id: number, data: Partial<{ section_number: string; label: string; is_active: number }>): Section {
    const db = getDatabase();
    const existing = this.getById(id);
    if (!existing) throw new Error('Section not found');

    const fields: string[] = [];
    const values: any[] = [];
    const whitelist = ['section_number', 'label', 'is_active'] as const;
    for (const key of whitelist) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }
    if (fields.length === 0) return existing;

    values.push(id);
    db.prepare(`UPDATE sections SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return this.getById(id)!;
  }

  static delete(id: number): void {
    const db = getDatabase();
    const existing = this.getById(id);
    if (!existing) throw new Error('Section not found');
    const inUse = (db.prepare('SELECT COUNT(*) as c FROM books WHERE section_id = ?').get(id) as any).c;
    if (inUse > 0) {
      throw new Error(`Cannot delete section: ${inUse} book(s) are assigned to it.`);
    }
    const copyInUse = (db.prepare('SELECT COUNT(*) as c FROM book_copies WHERE section_id = ?').get(id) as any).c;
    if (copyInUse > 0) {
      throw new Error(`Cannot delete section: ${copyInUse} physical copy(ies) are assigned to it.`);
    }
    db.prepare('DELETE FROM sections WHERE id = ?').run(id);
  }
}
