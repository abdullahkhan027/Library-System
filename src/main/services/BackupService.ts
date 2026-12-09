// ===========================
// Backup Service (per library)
// ===========================
import fs from 'node:fs';
import path from 'node:path';
import {
  getDatabase,
  getDatabasePath,
  getCurrentLibraryId,
  closeLibraryDatabase,
  openLibraryDatabase,
} from '../database/connection';
import type { Backup } from '../../shared/types';

// Backups live next to the database files (userData folder in packaged builds),
// not in whatever directory the process happened to be launched from. The
// folder is shared by all libraries; file names carry the library id and each
// database's backups table lists only its own backups.
function backupDir(): string {
  return path.join(path.dirname(getDatabasePath()), 'backups');
}

export class BackupService {
  static getAll(): Backup[] {
    const db = getDatabase();
    return db.prepare(`
      SELECT b.*, u.full_name as user_name 
      FROM backups b 
      LEFT JOIN users u ON b.created_by = u.id 
      ORDER BY b.created_at DESC
    `).all() as Backup[];
  }

  /** Backup of the library of the current request. */
  static createBackup(userId?: number): Backup {
    return this.createBackupFor(getCurrentLibraryId(), userId);
  }

  /** Backup of a specific library (used by library management / delete). */
  static createBackupFor(libraryId: number, userId?: number): Backup {
    const db = openLibraryDatabase(libraryId);

    const dir = backupDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `lib_${libraryId}_backup_${timestamp}.db`;
    const destinationPath = path.join(dir, filename);

    console.log(`[Backup] Starting backup of library #${libraryId} to ${destinationPath}`);

    // Use VACUUM INTO for a safe hot backup
    db.prepare(`VACUUM INTO ?`).run(destinationPath);
    console.log('[Backup] Backup completed');

    const stats = fs.statSync(destinationPath);

    const result = db.prepare(`
      INSERT INTO backups (filename, filepath, file_size, created_by)
      VALUES (?, ?, ?, ?)
    `).run(filename, destinationPath, stats.size, userId ?? null);

    return db.prepare('SELECT * FROM backups WHERE id = ?').get(result.lastInsertRowid) as Backup;
  }

  static restoreBackup(filepath: string): void {
    if (!fs.existsSync(filepath)) {
      throw new Error('Backup file not found: ' + filepath);
    }

    const libraryId = getCurrentLibraryId();
    const currentDbPath = getDatabasePath();

    // Close only the current library connection and drop stale WAL sidecars
    // before swapping the file, otherwise an old -wal could be replayed onto
    // the restored database. The master database and other libraries stay open.
    closeLibraryDatabase(libraryId);
    for (const side of ['-wal', '-shm']) {
      try {
        if (fs.existsSync(currentDbPath + side)) fs.unlinkSync(currentDbPath + side);
      } catch { /* ignore cleanup errors */ }
    }

    try {
      fs.copyFileSync(filepath, currentDbPath);
      console.log('[Backup] Database restored from:', filepath);
    } catch (err: any) {
      console.error('[Backup] Restore failed', err);
      // Reopen the original database so the app keeps working
      try { openLibraryDatabase(libraryId); } catch { /* handled below */ }
      throw new Error(`Restore failed: ${err.message}`);
    }

    // Reopen on the restored file (migrations + user re-sync run) — no restart needed.
    openLibraryDatabase(libraryId);
  }

  static exportDatabase(exportPath: string): string {
    const db = getDatabase();
    db.prepare(`VACUUM INTO ?`).run(exportPath);
    return exportPath;
  }

  static getBackupDir(): string {
    return backupDir();
  }
}
