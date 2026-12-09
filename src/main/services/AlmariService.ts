// ===========================
// Almari Service
// ===========================
import { getDatabase } from '../database/connection';
import type { Almari, Rack } from '../../shared/types';

export class AlmariService {
  static getAll(): Almari[] {
    const db = getDatabase();
    return db.prepare('SELECT * FROM almari WHERE is_active = 1 ORDER BY almari_number ASC').all() as Almari[];
  }

  static getById(id: number): Almari | null {
    const db = getDatabase();
    return db.prepare('SELECT * FROM almari WHERE id = ?').get(id) as Almari | null;
  }

  static create(data: { name: string; almari_number: string; description?: string; total_racks: number }): Almari {
    const db = getDatabase();
    let almariId: number = 0;

    db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO almari (name, almari_number, description, total_racks)
        VALUES (?, ?, ?, ?)
      `).run(data.name, data.almari_number, data.description || '', data.total_racks);

      almariId = result.lastInsertRowid as number;

      // Auto-create racks
      const insertRack = db.prepare(`
        INSERT INTO racks (almari_id, rack_number, label, capacity)
        VALUES (?, ?, ?, ?)
      `);

      for (let i = 1; i <= data.total_racks; i++) {
        const rackNum = `R-${String(i).padStart(2, '0')}`;
        insertRack.run(almariId, rackNum, `Rack ${i}`, 50);
      }
    })();

    return this.getById(almariId)!;
  }

  static updateAlmari(id: number, data: Partial<{ name: string; almari_number: string; description: string }>): Almari {
    const db = getDatabase();
    const current = this.getById(id);
    if (!current) throw new Error('Almari not found');

    const fields: string[] = [];
    const values: any[] = [];

    const updateFields = ['name', 'almari_number', 'description'] as const;

    for (const field of updateFields) {
      if (data[field] !== undefined) {
        fields.push(`${field} = ?`);
        values.push(data[field]);
      }
    }

    if (fields.length > 0) {
      values.push(id);
      db.prepare(`UPDATE almari SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    }

    return this.getById(id)!;
  }

  static getRacks(almariId: number): Rack[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT r.*, a.name as almari_name, a.almari_number 
      FROM racks r
      JOIN almari a ON r.almari_id = a.id
      WHERE r.almari_id = ? AND r.is_active = 1
      ORDER BY r.rack_number ASC
    `).all(almariId) as Rack[];
  }

  static getAllRacks(): Rack[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT r.*, a.name as almari_name, a.almari_number 
      FROM racks r
      JOIN almari a ON r.almari_id = a.id
      WHERE r.is_active = 1 AND a.is_active = 1
      ORDER BY a.almari_number ASC, r.rack_number ASC
    `).all() as Rack[];
  }

  static getRackById(id: number): Rack | null {
    const db = getDatabase();
    return db.prepare(`
      SELECT r.*, a.name as almari_name, a.almari_number 
      FROM racks r
      JOIN almari a ON r.almari_id = a.id
      WHERE r.id = ?
    `).get(id) as Rack | null;
  }

  /** Add a rack to an existing almari (numbering continues the R-XX pattern). */
  static createRack(data: { almari_id: number; label?: string; capacity?: number }): Rack {
    const db = getDatabase();
    const almari = this.getById(data.almari_id);
    if (!almari) throw new Error('Almari not found');

    const existing = db.prepare('SELECT rack_number FROM racks WHERE almari_id = ?').all(data.almari_id) as { rack_number: string }[];
    let maxN = 0;
    for (const r of existing) {
      const m = /^R-(\d+)$/.exec(r.rack_number);
      if (m) maxN = Math.max(maxN, Number(m[1]));
    }
    const rackNumber = `R-${String(maxN + 1).padStart(2, '0')}`;

    const result = db.prepare(`
      INSERT INTO racks (almari_id, rack_number, label, capacity)
      VALUES (?, ?, ?, ?)
    `).run(
      data.almari_id,
      rackNumber,
      data.label || `Rack ${maxN + 1}`,
      data.capacity && data.capacity > 0 ? data.capacity : 50
    );

    db.prepare(`UPDATE almari SET total_racks = (SELECT COUNT(*) FROM racks WHERE almari_id = ? AND is_active = 1) WHERE id = ?`)
      .run(data.almari_id, data.almari_id);

    return this.getRackById(result.lastInsertRowid as number)!;
  }

  /** Delete a rack (and its sections). Refused while any book — even a
   *  soft-deleted one — or any movement record still references it. */
  static deleteRack(id: number): void {
    const db = getDatabase();
    const rack = this.getRackById(id);
    if (!rack) throw new Error('Rack not found');

    const bookRefs = (db.prepare(`
      SELECT COUNT(*) as count FROM books
      WHERE rack_id = ? OR section_id IN (SELECT id FROM sections WHERE rack_id = ?)
    `).get(id, id) as any).count;
    if (bookRefs > 0) throw new Error('Cannot delete: this rack still has books assigned');

    const copyRefs = (db.prepare(`
      SELECT COUNT(*) as count FROM book_copies
      WHERE rack_id = ? OR section_id IN (SELECT id FROM sections WHERE rack_id = ?)
    `).get(id, id) as any).count;
    if (copyRefs > 0) throw new Error('Cannot delete: this rack still has physical copies assigned');

    const movementRefs = (db.prepare(
      'SELECT COUNT(*) as count FROM book_movements WHERE from_rack_id = ? OR to_rack_id = ?'
    ).get(id, id) as any).count;
    if (movementRefs > 0) throw new Error('Cannot delete: this rack is referenced in book movement history');

    db.transaction(() => {
      db.prepare('DELETE FROM sections WHERE rack_id = ?').run(id);
      db.prepare('DELETE FROM racks WHERE id = ?').run(id);
      db.prepare(`UPDATE almari SET total_racks = (SELECT COUNT(*) FROM racks WHERE almari_id = ? AND is_active = 1) WHERE id = ?`)
        .run(rack.almari_id, rack.almari_id);
    })();
  }

  static updateRack(id: number, data: Partial<{ label: string; capacity: number }>): Rack {
    const db = getDatabase();
    const current = this.getRackById(id);
    if (!current) throw new Error('Rack not found');

    const fields: string[] = [];
    const values: any[] = [];

    if (data.label !== undefined) {
      fields.push('label = ?');
      values.push(data.label);
    }
    if (data.capacity !== undefined) {
      if (data.capacity < current.current_count) {
        throw new Error(`Cannot set capacity below current book count (${current.current_count})`);
      }
      fields.push('capacity = ?');
      values.push(data.capacity);
    }

    if (fields.length > 0) {
      values.push(id);
      db.prepare(`UPDATE racks SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    }

    return this.getRackById(id)!;
  }
}
