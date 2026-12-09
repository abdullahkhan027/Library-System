// ===========================
// Lookup Service — saved Book Names / Authors / Publishers
// ===========================
import { getDatabase } from '../database/connection';
import { normalizeUrdu } from '../../shared/normalize';
import type { LookupKind, NameLookup } from '../../shared/types';

const KIND_CONFIG: Record<LookupKind, { table: string; bookCol: string; normCol: string }> = {
  title: { table: 'book_titles', bookCol: 'title', normCol: 'title_norm' },
  author: { table: 'authors', bookCol: 'author', normCol: 'author_norm' },
  publisher: { table: 'publishers', bookCol: 'publisher', normCol: 'publisher_norm' },
};

function configFor(kind: string) {
  const cfg = KIND_CONFIG[kind as LookupKind];
  if (!cfg) throw new Error(`Unknown lookup kind: ${kind}`);
  return cfg;
}

export class LookupService {
  static list(kind: string): NameLookup[] {
    const cfg = configFor(kind);
    const db = getDatabase();
    return db.prepare(`SELECT * FROM ${cfg.table} ORDER BY name ASC`).all() as NameLookup[];
  }

  static search(kind: string, q: string): NameLookup[] {
    const cfg = configFor(kind);
    const db = getDatabase();
    if (!q || !q.trim()) return this.list(kind).slice(0, 20);
    const norm = normalizeUrdu(q);
    return db.prepare(`
      SELECT * FROM ${cfg.table}
      WHERE name_norm LIKE ?
      ORDER BY name ASC
      LIMIT 20
    `).all(`%${norm}%`) as NameLookup[];
  }

  static create(kind: string, name: string): NameLookup {
    const cfg = configFor(kind);
    const db = getDatabase();
    const trimmed = (name || '').trim();
    if (!trimmed) throw new Error('Name is required');
    const norm = normalizeUrdu(trimmed);
    if (!norm) throw new Error('Name is required');

    const existing = db.prepare(`SELECT * FROM ${cfg.table} WHERE name_norm = ?`).get(norm) as NameLookup | undefined;
    if (existing) return existing;

    const result = db.prepare(`INSERT INTO ${cfg.table} (name, name_norm) VALUES (?, ?)`).run(trimmed, norm);
    return db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(result.lastInsertRowid) as NameLookup;
  }

  static rename(kind: string, id: number, name: string): NameLookup {
    const cfg = configFor(kind);
    const db = getDatabase();
    const trimmed = (name || '').trim();
    if (!trimmed) throw new Error('Name is required');
    const norm = normalizeUrdu(trimmed);

    const existing = db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(id) as NameLookup | undefined;
    if (!existing) throw new Error('Entry not found');

    const clash = db.prepare(`SELECT id FROM ${cfg.table} WHERE name_norm = ? AND id != ?`).get(norm, id);
    if (clash) throw new Error('Another entry with this name already exists');

    const oldNorm = existing.name_norm;
    db.transaction(() => {
      db.prepare(`UPDATE ${cfg.table} SET name = ?, name_norm = ? WHERE id = ?`).run(trimmed, norm, id);
      // Cascade to existing book records so the catalog stays consistent
      db.prepare(`UPDATE books SET ${cfg.bookCol} = ?, ${cfg.normCol} = ? WHERE ${cfg.normCol} = ?`).run(trimmed, norm, oldNorm);
    })();

    return db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(id) as NameLookup;
  }
}
