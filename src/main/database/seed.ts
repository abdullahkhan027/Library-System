// ===========================
// Database Seed Data
// ===========================
import Database from 'better-sqlite3';
import { hashSync } from 'bcryptjs';
import { ISLAMIC_CATEGORIES } from '../../shared/constants';

export function seedDatabase(db: Database.Database): void {
  // Check if already seeded
  const userCount = (db.prepare('SELECT COUNT(*) as count FROM users').get() as any).count;
  if (userCount > 0) {
    return; // Already seeded
  }

  console.log('[DB] Seeding database...');

  db.transaction(() => {
    // Seed admin user
    const adminPasswordHash = hashSync('admin123', 10);
    db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('admin', adminPasswordHash, 'Administrator', 'admin@madrasa.edu', 'admin', 1);

    // Seed librarian user
    const libPasswordHash = hashSync('lib123', 10);
    db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('librarian', libPasswordHash, 'Head Librarian', 'librarian@madrasa.edu', 'librarian', 1);

    // Seed Islamic categories (category_number feeds the serial top line,
    // so it must be set — safest default is the list position)
    const insertCategory = db.prepare(`
      INSERT INTO categories (name, name_ar, name_ur, description, sort_order, is_active, category_number)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);

    ISLAMIC_CATEGORIES.forEach((cat, index) => {
      insertCategory.run(cat.name, cat.name_ar, cat.name_ur, '', index + 1, index + 1);
    });

    // Seed default settings
    const insertSetting = db.prepare(`
      INSERT INTO settings (key, value, description) VALUES (?, ?, ?)
    `);

    insertSetting.run('fine_per_day', '10', 'Fine per day for overdue books (PKR)');
    insertSetting.run('max_books_per_student', '3', 'Maximum books a student can borrow');
    insertSetting.run('default_borrow_days', '14', 'Default number of days for book borrowing');
    insertSetting.run('library_name', 'Madrasa Library', 'Library display name');
    insertSetting.run('library_address', '', 'Library address');
    insertSetting.run('library_phone', '', 'Library phone number');
    insertSetting.run('backup_auto', '1', 'Enable automatic daily backup');
    insertSetting.run('backup_path', '', 'Custom backup directory path');
    insertSetting.run('theme', 'dark', 'UI theme (dark/light)');
    insertSetting.run('language', 'en', 'Default language (en/ur/ar)');
    insertSetting.run('barcode_format', 'CODE128', 'Barcode format (CODE128/CODE39)');

    console.log('[DB] Seeded: admin user, librarian user, categories, settings');
  })();
}
