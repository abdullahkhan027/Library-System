// ===========================
// Category Service
// ===========================
import { getDatabase } from '../database/connection';
import type { Category, SubCategory } from '../../shared/types';

export class CategoryService {
  static getAllCategories(): Category[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM categories 
      ORDER BY sort_order ASC, name ASC
    `).all() as Category[];
  }

  static getSubCategoriesByCategory(categoryId: number): SubCategory[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM sub_categories 
      WHERE category_id = ?
      ORDER BY name ASC
    `).all(categoryId) as SubCategory[];
  }

  static createCategory(data: { name: string; name_ar?: string; name_ur?: string; description?: string; sort_order?: number; category_number?: number }): Category {
    const db = getDatabase();
    const maxOrder = (db.prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 as next FROM categories`).get() as any).next;
    const maxNumber = (db.prepare(`SELECT COALESCE(MAX(category_number), 0) + 1 as next FROM categories`).get() as any).next;
    const result = db.prepare(`
      INSERT INTO categories (name, name_ar, name_ur, description, sort_order, category_number, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(
      data.name,
      data.name_ar || '',
      data.name_ur || '',
      data.description || '',
      data.sort_order ?? maxOrder,
      data.category_number ?? maxNumber
    );
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid) as Category;
  }

  static updateCategory(id: number, data: Partial<{ name: string; name_ar: string; name_ur: string; description: string; sort_order: number; category_number: number; is_active: boolean }>): Category {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Category | undefined;
    if (!existing) throw new Error('Category not found');

    if (data.category_number !== undefined && data.category_number !== null && data.category_number !== existing.category_number) {
      const dup = db.prepare('SELECT id FROM categories WHERE category_number = ? AND id != ?').get(data.category_number, id);
      if (dup) throw new Error(`Category number ${data.category_number} is already in use`);
    }

    const fields: string[] = [];
    const values: any[] = [];
    const whitelist = ['name', 'name_ar', 'name_ur', 'description', 'sort_order', 'category_number', 'is_active'] as const;
    for (const key of whitelist) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }
    if (fields.length === 0) return existing;

    values.push(id);
    db.prepare(`UPDATE categories SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Category;
  }

  static deleteCategory(id: number): void {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Category | undefined;
    if (!existing) throw new Error('Category not found');
    const bookCount = (db.prepare('SELECT COUNT(*) as count FROM books WHERE category_id = ?').get(id) as any).count;
    if (bookCount > 0) throw new Error(`Cannot delete category: ${bookCount} book(s) are assigned to it. Remove or reassign them first.`);
    db.transaction(() => {
      db.prepare('DELETE FROM sub_categories WHERE category_id = ?').run(id);
      db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    })();
  }

  static getAllSubCategories(): SubCategory[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT s.*, c.name as category_name, c.category_number
      FROM sub_categories s
      JOIN categories c ON c.id = s.category_id
      ORDER BY c.category_number ASC, s.seq ASC, s.name ASC
    `).all() as SubCategory[];
  }

  static createSubCategory(data: { category_id: number; name: string; name_ar?: string; name_ur?: string }): SubCategory {
    const db = getDatabase();
    const cat = db.prepare('SELECT id, category_number FROM categories WHERE id = ?').get(data.category_id) as any;
    if (!cat) throw new Error('Parent category not found');
    const maxSeq = (db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 as next FROM sub_categories WHERE category_id = ?').get(data.category_id) as any).next;
    const result = db.prepare(`
      INSERT INTO sub_categories (category_id, name, name_ar, name_ur, seq)
      VALUES (?, ?, ?, ?, ?)
    `).run(data.category_id, data.name, data.name_ar || '', data.name_ur || '', maxSeq);
    return db.prepare(`
      SELECT s.*, c.category_number FROM sub_categories s
      JOIN categories c ON c.id = s.category_id
      WHERE s.id = ?
    `).get(result.lastInsertRowid) as SubCategory;
  }

  static updateSubCategory(id: number, data: Partial<{ category_id: number; name: string; name_ar: string; name_ur: string }>): SubCategory {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM sub_categories WHERE id = ?').get(id) as SubCategory | undefined;
    if (!existing) throw new Error('SubCategory not found');

    const fields: string[] = [];
    const values: any[] = [];
    const whitelist = ['category_id', 'name', 'name_ar', 'name_ur'] as const;
    for (const key of whitelist) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }
    if (fields.length === 0) return existing;

    values.push(id);
    db.prepare(`UPDATE sub_categories SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return db.prepare(`
      SELECT s.*, c.category_number FROM sub_categories s
      JOIN categories c ON c.id = s.category_id
      WHERE s.id = ?
    `).get(id) as SubCategory;
  }

  static deleteSubCategory(id: number): void {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM sub_categories WHERE id = ?').get(id) as SubCategory | undefined;
    if (!existing) throw new Error('SubCategory not found');
    const bookCount = (db.prepare('SELECT COUNT(*) as count FROM books WHERE sub_category_id = ?').get(id) as any).count;
    if (bookCount > 0) throw new Error(`Cannot delete sub-category: ${bookCount} book(s) are assigned to it.`);
    db.prepare('DELETE FROM sub_categories WHERE id = ?').run(id);
  }
}
