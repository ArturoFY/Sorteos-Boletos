import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, DEFAULT_TENANT_ID } from './db.ts';

export type UserRole = 'superadmin' | 'admin' | 'operator';

export interface OperatorPermissions {
  tabs: {
    sessions: boolean;
    tickets: boolean;
    participants: boolean;
    prizes: boolean;
    raffle: boolean;
    history: boolean;
  };
  actions: {
    share: boolean;
    edit: boolean;
    delete: boolean;
    export: boolean;
    runRaffle: boolean;
  };
  allowedWinnerSessionIds: string[];
}

export const DEFAULT_OPERATOR_PERMISSIONS: OperatorPermissions = {
  tabs: {
    sessions: false,
    tickets: true,
    participants: false,
    prizes: false,
    raffle: false,
    history: false,
  },
  actions: {
    share: true,
    edit: false,
    delete: false,
    export: false,
    runRaffle: false,
  },
  allowedWinnerSessionIds: [],
};

export const FULL_ADMIN_PERMISSIONS: OperatorPermissions = {
  tabs: {
    sessions: true,
    tickets: true,
    participants: true,
    prizes: true,
    raffle: true,
    history: true,
  },
  actions: {
    share: true,
    edit: true,
    delete: true,
    export: true,
    runRaffle: true,
  },
  allowedWinnerSessionIds: [],
};

export function normalizeOperatorPermissions(raw: unknown, role: UserRole = 'operator'): OperatorPermissions {
  if (role === 'admin' || role === 'superadmin') {
    return FULL_ADMIN_PERMISSIONS;
  }
  let parsed: any = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return {
      tabs: { ...DEFAULT_OPERATOR_PERMISSIONS.tabs },
      actions: { ...DEFAULT_OPERATOR_PERMISSIONS.actions },
      allowedWinnerSessionIds: [],
    };
  }
  const t = parsed.tabs && typeof parsed.tabs === 'object' ? parsed.tabs : {};
  const a = parsed.actions && typeof parsed.actions === 'object' ? parsed.actions : {};
  const allowedWinnerSessionIds: string[] = Array.isArray(parsed.allowedWinnerSessionIds)
    ? Array.from(
        new Set<string>(
          parsed.allowedWinnerSessionIds
            .map((id: unknown) => (typeof id === 'string' ? id.trim() : ''))
            .filter((id: string): id is string => id.length > 0)
        )
      )
    : [];
  const result: OperatorPermissions = {
    tabs: {
      sessions: Boolean(t.sessions),
      tickets: t.tickets !== undefined ? Boolean(t.tickets) : true,
      participants: Boolean(t.participants),
      prizes: Boolean(t.prizes),
      raffle: Boolean(t.raffle),
      history: Boolean(t.history) || allowedWinnerSessionIds.length > 0,
    },
    actions: {
      share: a.share !== undefined ? Boolean(a.share) : true,
      edit: Boolean(a.edit),
      delete: Boolean(a.delete),
      export: Boolean(a.export),
      runRaffle: Boolean(a.runRaffle),
    },
    allowedWinnerSessionIds,
  };
  // Ensure at least one tab is accessible
  if (!Object.values(result.tabs).some(Boolean)) {
    result.tabs.tickets = true;
  }
  return result;
}

export const SESSION_COOKIE_NAME = 'sorteos_sid';
const SHORT_SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Rate limiting: max 5 failed login attempts per IP+email within 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const failedLoginBuckets = new Map<string, { count: number; resetAt: number }>();

export interface AuthUserContext {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
  tenantName: string;
  activeTenantId: string;
  ticketRangeStart: number | null;
  ticketRangeEnd: number | null;
  permissions: OperatorPermissions;
}

export interface AuthenticatedRequest extends Request {
  userEmail?: string;
  userRole?: UserRole;
  tenantId?: string;
  authUser?: AuthUserContext;
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function checkLoginRateLimit(ip: string, email: string): { allowed: boolean; retryAfterMinutes?: number } {
  const key = `${ip}|${email.trim().toLowerCase()}`;
  const now = Date.now();
  const entry = failedLoginBuckets.get(key);
  if (!entry) return { allowed: true };
  if (entry.resetAt <= now) {
    failedLoginBuckets.delete(key);
    return { allowed: true };
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    const retryAfterMinutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    return { allowed: false, retryAfterMinutes };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string, email: string): void {
  const key = `${ip}|${email.trim().toLowerCase()}`;
  const now = Date.now();
  const entry = failedLoginBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    failedLoginBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(ip: string, email: string): void {
  const key = `${ip}|${email.trim().toLowerCase()}`;
  failedLoginBuckets.delete(key);
}

export function recordLoginAudit(
  email: string,
  tenantId: string | null,
  ip: string,
  success: boolean,
  reason: string
): void {
  try {
    db.prepare(
      `INSERT INTO login_audit_logs (email, tenant_id, ip, success, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(email.trim().toLowerCase(), tenantId, ip, success ? 1 : 0, reason, new Date().toISOString());
  } catch {
    // Do not block auth flow on audit write errors
  }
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

  const upsertAdmin = (email: string, password: string, role: UserRole = 'superadmin') => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) return;
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalized);
    if (!existing) {
      db.prepare(
        `INSERT INTO users (email, password_hash, tenant_id, role, name, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(normalized, hashPassword(password), DEFAULT_TENANT_ID, role, 'Super Administrador', now, now);
    }
  };

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    upsertAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, 'superadmin');
  }

  if (countRow.total === 0 && (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)) {
    upsertAdmin('admin@vidacplus.com', 'AdminSorteos!2026', 'superadmin');
  }

  // Ensure at least one superadmin exists after migrating from v2.0
  const superCount = db
    .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'superadmin'")
    .get() as { total: number };
  if (superCount.total === 0) {
    const firstUser = db
      .prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1')
      .get() as { id: number } | undefined;
    if (firstUser) {
      db.prepare("UPDATE users SET role = 'superadmin' WHERE id = ?").run(firstUser.id);
    }
  }
}

export function verifyUserCredentials(
  email: string,
  password: string
): {
  email: string;
  tenantId: string;
  role: UserRole;
  name: string;
  ticketRangeStart: number | null;
  ticketRangeEnd: number | null;
  permissions: OperatorPermissions;
} | null {
  const normalized = email.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT u.email, u.password_hash, u.tenant_id, u.role, u.name, u.active,
              u.ticket_range_start, u.ticket_range_end, u.permissions_json, t.active as tenant_active
       FROM users u
       LEFT JOIN tenants t ON t.id = u.tenant_id
       WHERE u.email = ?`
    )
    .get(normalized) as
    | {
        email: string;
        password_hash: string;
        tenant_id: string;
        role: UserRole;
        name: string;
        active: number;
        ticket_range_start: number | null;
        ticket_range_end: number | null;
        permissions_json: string | null;
        tenant_active: number | null;
      }
    | undefined;

  if (!row) return null;
  if (!row.active) return null;
  if (row.role !== 'superadmin' && row.tenant_active === 0) return null;
  if (!verifyPassword(password, row.password_hash)) return null;

  const resolvedRole: UserRole = row.role || 'admin';
  return {
    email: row.email,
    tenantId: row.tenant_id || DEFAULT_TENANT_ID,
    role: resolvedRole,
    name: row.name || 'Administrador',
    ticketRangeStart: row.ticket_range_start ?? null,
    ticketRangeEnd: row.ticket_range_end ?? null,
    permissions: normalizeOperatorPermissions(row.permissions_json, resolvedRole),
  };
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

export function createSession(
  email: string,
  tenantId: string,
  remember: boolean
): { token: string; maxAgeMs: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const maxAgeMs = remember ? REMEMBER_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = now + maxAgeMs;

  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(now);

  db.prepare(
    `INSERT INTO auth_sessions (token_hash, user_email, active_tenant_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, email.trim().toLowerCase(), tenantId, expiresAt, now);

  return { token, maxAgeMs };
}

export function updateSessionActiveTenant(token: string, tenantId: string): void {
  const tokenHash = hashSessionToken(token);
  db.prepare('UPDATE auth_sessions SET active_tenant_id = ? WHERE token_hash = ?').run(
    tenantId,
    tokenHash
  );
}

export function getAuthContextFromToken(token?: string): AuthUserContext | null {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const now = Date.now();

  const row = db
    .prepare(
      `SELECT s.user_email, s.active_tenant_id, s.expires_at,
              u.name, u.role, u.tenant_id, u.active as user_active,
              u.ticket_range_start, u.ticket_range_end, u.permissions_json,
              t.name as tenant_name, t.active as tenant_active
       FROM auth_sessions s
       JOIN users u ON u.email = s.user_email
       LEFT JOIN tenants t ON t.id = COALESCE(s.active_tenant_id, u.tenant_id)
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        user_email: string;
        active_tenant_id: string | null;
        expires_at: number;
        name: string;
        role: UserRole;
        tenant_id: string;
        user_active: number;
        ticket_range_start: number | null;
        ticket_range_end: number | null;
        permissions_json: string | null;
        tenant_name: string | null;
        tenant_active: number | null;
      }
    | undefined;

  if (!row) return null;
  if (row.expires_at < now || !row.user_active) {
    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  if (row.role !== 'superadmin' && row.tenant_active === 0) {
    return null;
  }

  const effectiveTenantId =
    row.role === 'superadmin' && row.active_tenant_id ? row.active_tenant_id : row.tenant_id;
  const resolvedRole: UserRole = row.role || 'admin';

  return {
    email: row.user_email,
    name: row.name || 'Administrador',
    role: resolvedRole,
    tenantId: effectiveTenantId || DEFAULT_TENANT_ID,
    activeTenantId: effectiveTenantId || DEFAULT_TENANT_ID,
    tenantName: row.tenant_name || 'Vida C Plus',
    ticketRangeStart: row.ticket_range_start ?? null,
    ticketRangeEnd: row.ticket_range_end ?? null,
    permissions: normalizeOperatorPermissions(row.permissions_json, resolvedRole),
  };
}

export function getSessionEmailFromToken(token?: string): string | null {
  const ctx = getAuthContextFromToken(token);
  return ctx ? ctx.email : null;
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

export function getAuthContext(req: Request): AuthUserContext | null {
  const cookies = parseCookies(req.headers.cookie);
  return getAuthContextFromToken(cookies[SESSION_COOKIE_NAME]);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const ctx = getAuthContext(req);
  if (!ctx) {
    res.status(401).json({ error: 'No autorizado. Inicia sesión primero.' });
    return;
  }
  req.authUser = ctx;
  req.userEmail = ctx.email;
  req.userRole = ctx.role;
  req.tenantId = ctx.tenantId;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'No tienes permisos suficientes para esta acción.' });
      return;
    }
    next();
  };
}
