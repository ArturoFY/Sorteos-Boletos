import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export const SESSION_COOKIE_NAME = 'sorteos_sid';
const SHORT_SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthenticatedRequest extends Request {
  userEmail?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function seedDefaultUsers(): void {
  const countRow = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };
  const now = new Date().toISOString();

  const upsertEnvAdmin = (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) return;
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalized);
    if (!existing) {
      db.prepare(
        'INSERT INTO users (email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)'
      ).run(normalized, hashPassword(password), now, now);
    }
  };

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    upsertEnvAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  }

  // Only seed default fallback admin when DB has no users at all
  if (countRow.total === 0 && (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)) {
    upsertEnvAdmin('admin@vidacplus.com', 'AdminSorteos!2026');
  }
}

export function verifyUserCredentials(email: string, password: string): string | null {
  const normalized = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT email, password_hash FROM users WHERE email = ?')
    .get(normalized) as { email: string; password_hash: string } | undefined;

  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  return row.email;
}

export function updateUserPassword(email: string, newPassword: string): void {
  const normalized = email.trim().toLowerCase();
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE email = ?').run(
    hashPassword(newPassword),
    now,
    normalized
  );
}

export function createSession(email: string, remember: boolean): { token: string; maxAgeMs: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const maxAgeMs = remember ? REMEMBER_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = now + maxAgeMs;

  // Opportunistic cleanup of expired sessions
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(now);

  db.prepare(
    'INSERT INTO auth_sessions (token_hash, user_email, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, email.trim().toLowerCase(), expiresAt, now);

  return { token, maxAgeMs };
}

export function getSessionEmailFromToken(token?: string): string | null {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const row = db
    .prepare('SELECT user_email, expires_at FROM auth_sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_email: string; expires_at: number } | undefined;

  if (!row) return null;
  if (row.expires_at < now) {
    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row.user_email;
}

export function deleteSessionByToken(token?: string): void {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
}

export function setSessionCookie(req: Request, res: Response, token: string, maxAgeMs: number): void {
  const isSecure =
    process.env.COOKIE_SECURE === 'true' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    maxAge: maxAgeMs,
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isSecure =
    process.env.COOKIE_SECURE === 'true' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';

  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
  });
}

export function getAuthenticatedEmail(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return getSessionEmailFromToken(cookies[SESSION_COOKIE_NAME]);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const email = getAuthenticatedEmail(req);
  if (!email) {
    res.status(401).json({ error: 'No autorizado. Inicia sesión primero.' });
    return;
  }
  req.userEmail = email;
  next();
}
