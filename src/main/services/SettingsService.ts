// ===========================
// Settings Service
// ===========================
import { getDatabase } from '../database/connection';
import type { Setting } from '../../shared/types';

export class SettingsService {
  static getAll(): Setting[] {
    const db = getDatabase();
    return db.prepare('SELECT * FROM settings ORDER BY key ASC').all() as Setting[];
  }

  static get(key: string): string | null {
    const db = getDatabase();
    const result = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return result ? result.value : null;
  }

  static update(key: string, value: string): void {
    const db = getDatabase();
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(value, key);
  }

  static updateMultiple(settings: { key: string; value: string }[]): void {
    const db = getDatabase();
    db.transaction(() => {
      const stmt = db.prepare('UPDATE settings SET value = ? WHERE key = ?');
      for (const setting of settings) {
        stmt.run(setting.value, setting.key);
      }
    })();
  }
}
