import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_TENANT_ID = 'tenant-default';

const defaultDbPath = path.resolve(__dirname, '..', 'data', 'sorteos.db');
const dbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA temp_store = MEMORY;
  PRAGMA cache_size = -16000;
`);

// Core tables
db.exec(`
  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    tenant_id TEXT NOT NULL DEFAULT 'tenant-default',
    role TEXT NOT NULL DEFAULT 'admin',
    name TEXT NOT NULL DEFAULT 'Administrador',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    active_tenant_id TEXT,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_email) REFERENCES users(email) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at
    ON auth_sessions(expires_at);

  CREATE TABLE IF NOT EXISTS raffle_sessions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant-default',
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    participants_json TEXT NOT NULL DEFAULT '[]',
    columns_json TEXT NOT NULL DEFAULT '[]',
    prizes_json TEXT NOT NULL DEFAULT '[]',
    winners_json TEXT NOT NULL DEFAULT '[]',
    config_json TEXT NOT NULL DEFAULT '{}',
    tickets_json TEXT NOT NULL DEFAULT '[]',
    ticket_config_json TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS tenant_settings (
    tenant_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (tenant_id, key)
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    ticket_number INTEGER NOT NULL,
    formatted_number TEXT NOT NULL,
    verification_code TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    telefono TEXT NOT NULL DEFAULT '',
    country_code TEXT NOT NULL DEFAULT '+51',
    status TEXT NOT NULL DEFAULT 'issued',
    created_by TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(session_id, ticket_number),
    FOREIGN KEY (session_id) REFERENCES raffle_sessions(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_tickets_session ON tickets(session_id, ticket_number DESC);
  CREATE INDEX IF NOT EXISTS idx_tickets_session_created_by ON tickets(session_id, created_by, ticket_number DESC);
  CREATE INDEX IF NOT EXISTS idx_tickets_session_status ON tickets(session_id, status);
  CREATE INDEX IF NOT EXISTS idx_tickets_tenant ON tickets(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_tickets_verification ON tickets(verification_code);
  CREATE INDEX IF NOT EXISTS idx_raffle_sessions_tenant_updated ON raffle_sessions(tenant_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_users_tenant_active ON users(tenant_id, active);

  CREATE TABLE IF NOT EXISTS login_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    tenant_id TEXT,
    ip TEXT NOT NULL,
    success INTEGER NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_login_audit_created ON login_audit_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_login_audit_tenant_created ON login_audit_logs(tenant_id, created_at DESC);
`);

function tableHasColumn(tableName: string, columnName: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as unknown as { name: string }[];
  return cols.some((c) => c.name === columnName);
}

function tableExists(tableName: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
    .get(tableName);
  return Boolean(row);
}

export function generateVerificationCode(ticketNumber: number): string {
  const numPart = String(ticketNumber).padStart(4, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SF-${numPart}-${rand}`;
}

function runMigrations(): void {
  const now = new Date().toISOString();

  // 1. Seed default tenant
  db.prepare(
    `INSERT OR IGNORE INTO tenants (id, name, slug, active, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`
  ).run(DEFAULT_TENANT_ID, 'Vida C Plus', 'vida-c-plus', now, now);

  // 2. Migrate legacy users columns
  if (!tableHasColumn('users', 'tenant_id')) {
    db.exec(`ALTER TABLE users ADD COLUMN tenant_id TEXT NOT NULL DEFAULT '${DEFAULT_TENANT_ID}'`);
  }
  if (!tableHasColumn('users', 'role')) {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'admin'`);
  }
  if (!tableHasColumn('users', 'name')) {
    db.exec(`ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT 'Administrador'`);
  }
  if (!tableHasColumn('users', 'active')) {
    db.exec(`ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1`);
  }
  if (!tableHasColumn('users', 'ticket_range_start')) {
    db.exec(`ALTER TABLE users ADD COLUMN ticket_range_start INTEGER`);
  }
  if (!tableHasColumn('users', 'ticket_range_end')) {
    db.exec(`ALTER TABLE users ADD COLUMN ticket_range_end INTEGER`);
  }
  if (!tableHasColumn('users', 'permissions_json')) {
    db.exec(`ALTER TABLE users ADD COLUMN permissions_json TEXT`);
  }

  // 3. Migrate legacy auth_sessions active_tenant_id
  if (!tableHasColumn('auth_sessions', 'active_tenant_id')) {
    db.exec(`ALTER TABLE auth_sessions ADD COLUMN active_tenant_id TEXT`);
  }

  // 4. Migrate legacy raffle_sessions tenant_id
  if (!tableHasColumn('raffle_sessions', 'tenant_id')) {
    db.exec(`ALTER TABLE raffle_sessions ADD COLUMN tenant_id TEXT NOT NULL DEFAULT '${DEFAULT_TENANT_ID}'`);
  }

  // 5. Migrate legacy app_settings into tenant_settings
  if (tableExists('app_settings')) {
    const oldSettings = db
      .prepare('SELECT key, value_json, updated_at FROM app_settings')
      .all() as unknown as { key: string; value_json: string; updated_at: string }[];
    const insertSetting = db.prepare(
      `INSERT OR IGNORE INTO tenant_settings (tenant_id, key, value_json, updated_at)
       VALUES (?, ?, ?, ?)`
    );
    for (const s of oldSettings) {
      insertSetting.run(DEFAULT_TENANT_ID, s.key, s.value_json, s.updated_at || now);
    }
  }

  // 6. Migrate legacy raffle_sessions.tickets_json into relational tickets table
  const sessions = db
    .prepare('SELECT id, tenant_id, tickets_json FROM raffle_sessions')
    .all() as unknown as { id: string; tenant_id: string; tickets_json: string }[];

  const countTicketsStmt = db.prepare('SELECT COUNT(*) as total FROM tickets WHERE session_id = ?');
  const insertTicketStmt = db.prepare(
    `INSERT OR IGNORE INTO tickets (
      id, tenant_id, session_id, ticket_number, formatted_number,
      verification_code, nombre, telefono, country_code, status, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const s of sessions) {
    const existing = countTicketsStmt.get(s.id) as { total: number };
    if (existing.total > 0) continue;
    try {
      const legacyTickets = JSON.parse(s.tickets_json || '[]');
      if (!Array.isArray(legacyTickets) || legacyTickets.length === 0) continue;
      for (const t of legacyTickets) {
        const ticketNumber = Number(t.ticketNumber) || 0;
        if (ticketNumber <= 0) continue;
        const formattedNumber = String(t.formattedNumber || String(ticketNumber).padStart(4, '0'));
        const verificationCode =
          typeof t.verificationCode === 'string' && t.verificationCode.trim()
            ? t.verificationCode.trim()
            : generateVerificationCode(ticketNumber);
        insertTicketStmt.run(
          String(t.id || `ticket-mig-${s.id}-${ticketNumber}`),
          s.tenant_id || DEFAULT_TENANT_ID,
          s.id,
          ticketNumber,
          formattedNumber,
          verificationCode,
          String(t.nombre || 'Participante'),
          String(t.telefono || ''),
          String(t.countryCode || '+51'),
          t.status === 'delivered' ? 'delivered' : 'issued',
          null,
          String(t.createdAt || now)
        );
      }
    } catch {
      // Ignore malformed legacy JSON
    }
  }
}

runMigrations();

export function getDbPath(): string {
  return dbPath;
}
