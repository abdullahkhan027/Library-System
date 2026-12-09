// ===========================
// Library Service (multi-library registry)
// ===========================
// Manages the registry of libraries stored in the master database. Each
// library is a separate SQLite file with the full application schema; the
// master database (system.db) keeps the registry and the users.
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import {
  getMasterDatabase,
  getDataDir,
  openLibraryDatabase,
  closeLibraryDatabase,
  getLibraryDatabasePath,
} from '../database/connection';
import { BackupService } from './BackupService';

export interface LibraryRecord {
  id: number;
  name: string;
  db_file: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

/** Structure tables copied when a new library clones an existing one. */
const STRUCTURE_TABLES = ['categories', 'sub_categories', 'almari', 'racks', 'sections'];

/** Settings keys that identify a library and must never be cloned. */
const IDENTITY_SETTINGS = ['library_name', 'library_address', 'library_phone'];

/** Generic row copier between two database connections (same schema). */
function copyTable(source: Database.Database, target: Database.Database, table: string): void {
  const rows = source.prepare(`SELECT * FROM ${table}`).all() as any[];
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0]);
  const placeholders = columns.map(c => `@${c}`).join(', ');
  const insert = target.prepare(
    `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`
  );
  target.transaction(() => {
    for (const row of rows) insert.run(row);
  })();
}

export class LibraryService {
  static list(): Omit<LibraryRecord, 'db_file'>[] {
    return getMasterDatabase()
      .prepare('SELECT id, name, is_active, created_at, updated_at FROM libraries ORDER BY id ASC')
      .all() as any[];
  }

  static resolve(id: number): LibraryRecord | null {
    const row = getMasterDatabase()
      .prepare('SELECT * FROM libraries WHERE id = ? AND is_active = 1')
      .get(id) as LibraryRecord | undefined;
    return row ?? null;
  }

  static getDefaultId(): number {
    const row = getMasterDatabase()
      .prepare('SELECT id FROM libraries WHERE is_active = 1 ORDER BY id ASC LIMIT 1')
      .get() as any;
    if (!row) throw new Error('No library available');
    return row.id;
  }

  /**
   * Create a new library. Optionally clone the settings and physical
   * structure (categories, sub-categories, Almari/Rack/Section) of an
   * existing library — books and members always start empty.
   */
  static create(name: string, copyFromId?: number | null): Omit<LibraryRecord, 'db_file'> {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Library name is required');
    if (cleanName.length > 60) throw new Error('Library name is too long (max 60 characters)');

    const master = getMasterDatabase();
    const duplicate = master
      .prepare('SELECT id FROM libraries WHERE LOWER(name) = LOWER(?)')
      .get(cleanName) as any;
    if (duplicate) throw new Error(`A library named "${cleanName}" already exists`);

    let id = 0;
    master.transaction(() => {
      const result = master
        .prepare('INSERT INTO libraries (name, db_file, is_active) VALUES (?, ?, 1)')
        .run(cleanName, `__pending_${Date.now()}`);
      id = Number(result.lastInsertRowid);
      master.prepare('UPDATE libraries SET db_file = ? WHERE id = ?').run(`library_${id}.db`, id);
    })();

    // Create the file with the full schema + seed, then make it usable
    const target = openLibraryDatabase(id);
    target
      .prepare(`INSERT OR REPLACE INTO settings (key, value, description) VALUES ('library_name', ?, 'Library display name')`)
      .run(cleanName);

    if (copyFromId && Number(copyFromId) !== id) {
      this.cloneStructure(Number(copyFromId), target);
    }

    console.log(`[Libraries] Created library #${id} "${cleanName}"` + (copyFromId ? ` (structure copied from #${copyFromId})` : ''));
    return this.getById(id);
  }

  /** Copy settings toggles + physical structure from another library. */
  private static cloneStructure(sourceId: number, target: Database.Database): void {
    const source = openLibraryDatabase(sourceId);

    // Structure tables: wipe the seeded defaults, then copy the source rows
    // (FK-safe order; the target has no books referencing them yet).
    target.transaction(() => {
      target.exec('DELETE FROM sub_categories; DELETE FROM sections; DELETE FROM racks; DELETE FROM almari; DELETE FROM categories;');
    })();
    for (const table of STRUCTURE_TABLES) {
      copyTable(source, target, table);
    }

    // Settings: copy everything except the target's identity keys
    const placeholders = IDENTITY_SETTINGS.map(() => '?').join(', ');
    const settings = source
      .prepare(`SELECT key, value, description FROM settings WHERE key NOT IN (${placeholders})`)
      .all(...IDENTITY_SETTINGS) as any[];
    const upsert = target.prepare(
      'INSERT OR REPLACE INTO settings (key, value, description) VALUES (@key, @value, @description)'
    );
    target.transaction(() => {
      for (const s of settings) upsert.run(s);
    })();
  }

  static rename(id: number, name: string): Omit<LibraryRecord, 'db_file'> {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Library name is required');
    if (cleanName.length > 60) throw new Error('Library name is too long (max 60 characters)');

    const master = getMasterDatabase();
    const row = master.prepare('SELECT * FROM libraries WHERE id = ?').get(id) as LibraryRecord | undefined;
    if (!row) throw new Error('Library not found');

    const duplicate = master
      .prepare('SELECT id FROM libraries WHERE LOWER(name) = LOWER(?) AND id != ?')
      .get(cleanName, id) as any;
    if (duplicate) throw new Error(`A library named "${cleanName}" already exists`);

    master.prepare("UPDATE libraries SET name = ?, updated_at = datetime('now') WHERE id = ?").run(cleanName, id);

    // Keep the display name used on printouts in sync
    const target = openLibraryDatabase(id);
    target
      .prepare(`INSERT OR REPLACE INTO settings (key, value, description) VALUES ('library_name', ?, 'Library display name')`)
      .run(cleanName);

    return this.getById(id);
  }

  /** Soft-remove: automatic backup, then the file is moved, never erased. */
  static remove(id: number, userId?: number | null): void {
    const master = getMasterDatabase();
    const row = master.prepare('SELECT * FROM libraries WHERE id = ?').get(id) as LibraryRecord | undefined;
    if (!row) throw new Error('Library not found');

    const libraryCount = (master.prepare('SELECT COUNT(*) as c FROM libraries').get() as any).c;
    if (libraryCount <= 1) throw new Error('The only library cannot be deleted');

    // Safety net: full backup before anything is moved
    try {
      BackupService.createBackupFor(id, userId ?? undefined);
    } catch (e) {
      console.error('[Libraries] Pre-delete backup failed (continuing anyway):', e);
    }

    closeLibraryDatabase(id);

    const sourcePath = getLibraryDatabasePath(id);
    if (fs.existsSync(sourcePath)) {
      const deletedDir = path.join(getDataDir(), 'deleted_libraries');
      fs.mkdirSync(deletedDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const targetPath = path.join(deletedDir, `${stamp}_${path.basename(sourcePath)}`);
      fs.renameSync(sourcePath, targetPath);
      for (const side of ['-wal', '-shm']) {
        if (fs.existsSync(sourcePath + side)) {
          fs.renameSync(sourcePath + side, targetPath + side);
        }
      }
      console.log(`[Libraries] Library #${id} moved to ${targetPath}`);
    }

    master.prepare('DELETE FROM libraries WHERE id = ?').run(id);
  }

  private static getById(id: number): Omit<LibraryRecord, 'db_file'> {
    return getMasterDatabase()
      .prepare('SELECT id, name, is_active, created_at, updated_at FROM libraries WHERE id = ?')
      .get(id) as any;
  }
}
