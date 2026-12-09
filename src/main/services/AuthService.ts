// ===========================
// Authentication Service
// ===========================
import { randomUUID } from 'node:crypto';
import { compareSync, hashSync } from 'bcryptjs';
import { getMasterDatabase, syncUsersToAllLibraries } from '../database/connection';
import type { User, AuthSession } from '../../shared/types';

const sessions = new Map<string, AuthSession>();
let requestUserId: number | null = null;

export class AuthService {
  static login(username: string, password: string): AuthSession {
    const db = getMasterDatabase();
    const user = db.prepare(`
      SELECT id, username, password_hash, full_name, email, phone, role, is_active,
             created_at, updated_at
      FROM users WHERE username = ?
    `).get(username) as (User & { password_hash: string }) | undefined;

    if (!user) {
      throw new Error('Invalid username or password');
    }

    if (!user.is_active) {
      throw new Error('Account is deactivated. Contact administrator.');
    }

    const validPassword = compareSync(password, user.password_hash);
    if (!validPassword) {
      throw new Error('Invalid username or password');
    }

    // Create session
    const { password_hash, ...userWithoutPassword } = user;
    const session: AuthSession = {
      user: { ...userWithoutPassword, is_active: !!user.is_active },
      token: `session_${randomUUID()}`,
      loginTime: new Date().toISOString(),
    };

    sessions.set(session.token, session);

    // Log audit
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_value)
      VALUES (?, 'login', 'user', ?, ?)
    `).run(user.id, user.id, new Date().toISOString());

    return session;
  }

  static logout(token?: string): void {
    const session = token ? sessions.get(token) : undefined;
    if (session) {
      const db = getMasterDatabase();
      db.prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
        VALUES (?, 'logout', 'user', ?)
      `).run(session.user.id, session.user.id);
      sessions.delete(token!);
    }
  }

  static getSession(token?: string): AuthSession | null {
    if (!token) return null;
    return sessions.get(token) ?? null;
  }

  /** Validates a bearer token; returns its session or null. */
  static validateToken(token: string): AuthSession | null {
    return sessions.get(token) ?? null;
  }

  /** The authenticated user for the request currently being served. */
  static getCurrentUserId(): number | null {
    return requestUserId;
  }

  /** Set/clear the per-request user context (Express middleware). */
  static enterRequest(userId: number): void {
    requestUserId = userId;
  }

  static exitRequest(): void {
    requestUserId = null;
  }

  static createUser(data: {
    username: string;
    password: string;
    full_name: string;
    email: string;
    phone: string;
    role: 'admin' | 'librarian';
  }): User {
    const db = getMasterDatabase();
    const passwordHash = hashSync(data.password, 10);

    const result = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, phone, role)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(data.username, passwordHash, data.full_name, data.email, data.phone, data.role);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid) as User;
    syncUsersToAllLibraries();
    return user;
  }

  static updateUser(id: number, data: Partial<User>): User {
    const db = getMasterDatabase();
    const fields: string[] = [];
    const values: any[] = [];

    if (data.full_name !== undefined) { fields.push('full_name = ?'); values.push(data.full_name); }
    if (data.email !== undefined) { fields.push('email = ?'); values.push(data.email); }
    if (data.phone !== undefined) { fields.push('phone = ?'); values.push(data.phone); }
    if (data.role !== undefined) { fields.push('role = ?'); values.push(data.role); }
    if (data.is_active !== undefined) { fields.push('is_active = ?'); values.push(data.is_active ? 1 : 0); }

    fields.push("updated_at = datetime('now')");
    values.push(id);

    db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User;
    syncUsersToAllLibraries();
    return user;
  }

  static resetPassword(id: number, newPassword: string): void {
    const db = getMasterDatabase();
    const hash = hashSync(newPassword, 10);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, id);
    syncUsersToAllLibraries();
  }

  static getAllUsers(): User[] {
    const db = getMasterDatabase();
    return db.prepare(`
      SELECT id, username, full_name, email, phone, role, is_active, created_at, updated_at
      FROM users ORDER BY created_at DESC
    `).all() as User[];
  }

  static deleteUser(id: number): void {
    const db = getMasterDatabase();
    // Don't allow deleting self
    if (this.getCurrentUserId() === id) {
      throw new Error('Cannot delete your own account');
    }
    db.prepare("UPDATE users SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(id);
    syncUsersToAllLibraries();
  }
}
