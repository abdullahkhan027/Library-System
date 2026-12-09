// ===========================
// Database Connection & Initialization (multi-library)
// ===========================
// Architecture:
//  - system.db          master database: users (source of truth), libraries registry
//  - madrasa_library.db Library #1 (the original single-file database, upgraded in place)
//  - library_<id>.db    one SQLite file per additional library
//
// Every request runs inside an AsyncLocalStorage library context set by the
// Express middleware, so getDatabase() resolves the right file per request and
// all services keep working unchanged.
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { runMigrations } from './migrations/001_initial';
import { runMigration002 } from './migrations/002_book_details';
import { runMigration003 } from './migrations/003_book_volumes';
import { runMigration004 } from './migrations/004_available_copies';
import { runMigration005 } from './migrations/005_book_hierarchy';
import { runMigration006 } from './migrations/006_accession_number';
import { runMigration007 } from './migrations/007_placement_image';
import { runMigration008 } from './migrations/008_ensure_columns';
import { runMigration009 } from './migrations/009_schema_additions';
import { runMigration010 } from './migrations/010_condition_rebuild';
import { runMigration011 } from './migrations/011_data_backfill';
import { runMigration012 } from './migrations/012_serial_integrity';
import { runMigration013 } from './migrations/013_issue_items_updated_at';
import { runMigration014 } from './migrations/014_issues_updated_at';
import { runMigration015 } from './migrations/015_parent_availability_repair';
import { runMigration016 } from './migrations/016_libraries';
import { runMigration017 } from './migrations/017_category_number_repair';
import { runMigration018 } from './migrations/018_book_copies';
import { seedDatabase } from './seed';

const MASTER_DB_FILE = 'system.db';
const LEGACY_DB_FILE = 'madrasa_library.db';

/** Per-request library context (set by the Express middleware). */
export const libraryContext = new AsyncLocalStorage<{ libraryId: number }>();

let dataDir = '';
let masterDb: Database.Database | null = null;
const libraryDbs = new Map<number, Database.Database>();
const libraryFiles = new Map<number, string>();
let defaultLibraryId: number | null = null;

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

function resolveDataDir(): { dir: string; isPackaged: boolean; resourcesPath: string } {
  let dbDir = path.join(process.cwd(), 'data');
  let isPackaged = false;
  let resourcesPath = '';

  try {
    const { app } = require('electron');
    if (app && app.getPath) {
      if (app.isPackaged) {
        // Installed build: per-user AppData folder
        isPackaged = true;
        resourcesPath = process.resourcesPath || '';
        dbDir = app.getPath('userData');
      } else {
        // Dev run (npm start): walk up from the bundle to the project root
        // so the app, test suites and backups all share the same database.
        let dir = (app.getAppPath ? app.getAppPath() : process.cwd()).replace(/[\\/]+$/, '');
        while (dir && dir !== path.dirname(dir)) {
          if (fs.existsSync(path.join(dir, 'data', LEGACY_DB_FILE))) {
            dbDir = path.join(dir, 'data');
            break;
          }
          if (fs.existsSync(path.join(dir, 'package.json'))) {
            dbDir = path.join(dir, 'data');
            break;
          }
          dir = path.dirname(dir);
        }
      }
    }
  } catch (e) {
    // Not running inside electron
  }

  return { dir: dbDir, isPackaged, resourcesPath };
}

function openDatabase(filePath: string): Database.Database {
  console.log('[DB] Opening database:', filePath);
  const db = new Database(filePath);
  // Enable WAL mode for better performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

function runAllMigrations(db: Database.Database): void {
  runMigrations(db);
  runMigration002(db);
  runMigration003(db);
  runMigration004(db);
  runMigration005(db);
  runMigration006(db);
  runMigration007(db);
  runMigration008(db);
  runMigration009(db);
  runMigration010(db);
  runMigration011(db);
  runMigration012(db);
  runMigration013(db);
  runMigration014(db);
  runMigration015(db);
  runMigration016(db);
  runMigration017(db);
  runMigration018(db);
}

/**
 * Copy every user from the master database into a library database.
 * The users table (FK target for issues.issued_by, audit_logs.user_id, ...)
 * must exist with identical rows in every library file; the master database
 * remains the source of truth for logins.
 */
function mirrorUsersIntoLibrary(target: Database.Database): void {
  if (!masterDb) return;
  const users = masterDb.prepare('SELECT * FROM users').all() as any[];
  if (users.length === 0) return;

  const upsert = target.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, email, phone, role, is_active, created_at, updated_at)
    VALUES (@id, @username, @password_hash, @full_name, @email, @phone, @role, @is_active, @created_at, @updated_at)
    ON CONFLICT(id) DO UPDATE SET
      username = excluded.username,
      password_hash = excluded.password_hash,
      full_name = excluded.full_name,
      email = excluded.email,
      phone = excluded.phone,
      role = excluded.role,
      is_active = excluded.is_active,
      updated_at = excluded.updated_at
  `);

  target.transaction(() => {
    for (const u of users) upsert.run(u);
  })();
}

/** Re-mirror users into every currently open library database. */
export function syncUsersToAllLibraries(): void {
  for (const db of libraryDbs.values()) {
    mirrorUsersIntoLibrary(db);
  }
}

/** On first run, register the existing single-file database as library #1. */
function ensureLibraryRegistry(master: Database.Database): void {
  const count = (master.prepare('SELECT COUNT(*) as c FROM libraries').get() as any).c;
  if (count > 0) return;

  let name = 'Madrasa Library';
  const legacyPath = path.join(dataDir, LEGACY_DB_FILE);
  if (fs.existsSync(legacyPath)) {
    try {
      const probe = new Database(legacyPath, { readonly: true });
      const row = probe.prepare("SELECT value FROM settings WHERE key = 'library_name'").get() as any;
      if (row && row.value) name = String(row.value);
      probe.close();
    } catch {
      // keep default name
    }
  }

  master.prepare('INSERT INTO libraries (name, db_file, is_active) VALUES (?, ?, 1)').run(name, LEGACY_DB_FILE);
  console.log(`[DB] Registered existing database as library: ${name}`);
}

// ─────────────────────────────────────────────────────────
// Initialization
// ─────────────────────────────────────────────────────────

export function initDatabases(): void {
  const { dir, isPackaged, resourcesPath } = resolveDataDir();
  dataDir = dir;

  // Ensure data directory exists
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const legacyPath = path.join(dataDir, LEGACY_DB_FILE);

  // First run of an installed build: copy the seed database shipped with the
  // installer so the app opens with the library data it was built from.
  if (isPackaged && !fs.existsSync(legacyPath) && resourcesPath) {
    const seedPath = path.join(resourcesPath, 'seed', LEGACY_DB_FILE);
    if (fs.existsSync(seedPath)) {
      try {
        const probe = new Database(seedPath, { readonly: true });
        const row = probe.prepare("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1").get();
        probe.close();
        if (row) {
          fs.copyFileSync(seedPath, legacyPath);
          for (const side of ['-wal', '-shm']) {
            if (fs.existsSync(seedPath + side)) fs.copyFileSync(seedPath + side, legacyPath + side);
          }
          console.log('[DB] Seeded from installer data');
        }
      } catch (e) {
        console.log('[DB] Seed copy failed, starting fresh:', (e as Error).message);
      }
    }
  }

  // Master database: users (source of truth) + libraries registry
  masterDb = openDatabase(path.join(dataDir, MASTER_DB_FILE));
  runAllMigrations(masterDb);
  seedDatabase(masterDb);
  ensureLibraryRegistry(masterDb);

  // Open the default library (lowest active id)
  const first = masterDb.prepare('SELECT id FROM libraries WHERE is_active = 1 ORDER BY id ASC LIMIT 1').get() as any;
  if (first) {
    const id = Number(first.id);
    defaultLibraryId = id;
    openLibraryDatabase(id);
  } else {
    defaultLibraryId = null;
  }

  console.log('[DB] Databases initialized. Default library:', defaultLibraryId ?? '(none)');
}

// ─────────────────────────────────────────────────────────
// Access
// ─────────────────────────────────────────────────────────

/** Master database (users + libraries registry). */
export function getMasterDatabase(): Database.Database {
  if (!masterDb) {
    throw new Error('Database not initialized. Call initDatabases() first.');
  }
  return masterDb;
}

/**
 * The database for the current request (library context) or, outside a
 * request, the default library. All services call this.
 */
export function getDatabase(): Database.Database {
  const ctx = libraryContext.getStore();
  const id = ctx?.libraryId ?? defaultLibraryId;
  if (id !== null) {
    const db = libraryDbs.get(id);
    if (db) return db;
  }
  throw new Error('Database not initialized. Call initDatabases() first.');
}

/** Open (or return the cached) connection for a specific library. */
export function openLibraryDatabase(id: number): Database.Database {
  const existing = libraryDbs.get(id);
  if (existing) return existing;
  if (!masterDb) {
    throw new Error('Database not initialized. Call initDatabases() first.');
  }

  const row = masterDb.prepare('SELECT id, name, db_file FROM libraries WHERE id = ?').get(id) as any;
  if (!row) throw new Error(`Library ${id} not found`);

  const filePath = path.join(dataDir, row.db_file);
  const db = openDatabase(filePath);
  runAllMigrations(db);
  seedDatabase(db);
  mirrorUsersIntoLibrary(db);
  libraryDbs.set(id, db);
  libraryFiles.set(id, filePath);
  return db;
}

/** Close one library connection (used before restore / delete). */
export function closeLibraryDatabase(id: number): void {
  const db = libraryDbs.get(id);
  if (db) {
    db.close();
    libraryDbs.delete(id);
    libraryFiles.delete(id);
    console.log('[DB] Closed library database:', id);
  }
}

/** Path of a library's database file (does not open it). */
export function getLibraryDatabasePath(id: number): string {
  const row = getMasterDatabase().prepare('SELECT db_file FROM libraries WHERE id = ?').get(id) as any;
  if (!row) throw new Error(`Library ${id} not found`);
  return path.join(dataDir, row.db_file);
}

/** Data directory that holds all databases, backups and exports. */
export function getDataDir(): string {
  return dataDir;
}

/** The library for the current request, or the default library outside a request. */
export function getCurrentLibraryId(): number {
  const ctx = libraryContext.getStore();
  const id = ctx?.libraryId ?? defaultLibraryId;
  if (id === null) {
    throw new Error('No library available');
  }
  return id;
}

/** Path of the current (or default) library's database file. */
export function getDatabasePath(): string {
  const ctx = libraryContext.getStore();
  const id = ctx?.libraryId ?? defaultLibraryId;
  if (id !== null) {
    const file = libraryFiles.get(id);
    if (file) return file;
  }
  return '';
}

export function closeAllDatabases(): void {
  for (const [id, db] of libraryDbs) {
    try {
      db.close();
    } catch (e) {
      console.error('[DB] Failed to close library', id, e);
    }
  }
  libraryDbs.clear();
  libraryFiles.clear();
  if (masterDb) {
    masterDb.close();
    masterDb = null;
  }
  console.log('[DB] All databases closed');
}
