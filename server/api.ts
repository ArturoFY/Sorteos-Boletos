import { Router } from 'express';
import { db } from './db.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  getAuthenticatedEmail,
  parseCookies,
  requireAuth,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  updateUserPassword,
  verifyUserCredentials,
} from './auth.ts';

interface RaffleSessionRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  participants_json: string;
  columns_json: string;
  prizes_json: string;
  winners_json: string;
  config_json: string;
  tickets_json: string;
  ticket_config_json: string;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToSession(row: RaffleSessionRow) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    participants: safeParseJson(row.participants_json, []),
    columns: safeParseJson(row.columns_json, []),
    prizes: safeParseJson(row.prizes_json, []),
    winners: safeParseJson(row.winners_json, []),
    config: safeParseJson(row.config_json, {
      selectedColumns: [],
      sensitiveColumns: [],
      seed: '',
      winningAttempt: 1,
    }),
    tickets: safeParseJson(row.tickets_json, []),
    ticketConfig: safeParseJson(row.ticket_config_json, null),
  };
}

function getSetting<T>(key: string, fallback: T): T {
  const row = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  return safeParseJson(row.value_json, fallback);
}

function setSetting(key: string, value: unknown): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), now);
}

export function createApiRouter(): Router {
  const router = Router();

  // Healthcheck for Docker & monitoring
  router.get('/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true, db: 'ok', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ ok: false, db: 'error' });
    }
  });

  // --- Auth Routes ---
  router.get('/auth/me', (req, res) => {
    const email = getAuthenticatedEmail(req);
    if (!email) {
      res.json({ authenticated: false, email: null });
      return;
    }
    res.json({ authenticated: true, email });
  });

  router.post('/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const remember = Boolean(req.body?.remember);

    if (!email.trim() || !password) {
      res.status(400).json({ error: 'Correo y contraseña requeridos.' });
      return;
    }

    const verifiedEmail = verifyUserCredentials(email, password);
    if (!verifiedEmail) {
      res.status(401).json({ error: 'Credenciales inválidas. Verifica tu correo y contraseña.' });
      return;
    }

    const { token, maxAgeMs } = createSession(verifiedEmail, remember);
    setSessionCookie(req, res, token, maxAgeMs);
    res.json({ ok: true, email: verifiedEmail });
  });

  router.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    deleteSessionByToken(cookies[SESSION_COOKIE_NAME]);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/auth/verify-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !req.userEmail) {
      res.status(400).json({ valid: false });
      return;
    }
    const valid = Boolean(verifyUserCredentials(req.userEmail, password));
    res.json({ valid });
  });

  router.post('/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    if (!req.userEmail) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    updateUserPassword(req.userEmail, newPassword);
    res.json({ ok: true });
  });

  // --- App State Bootstrap ---
  router.get('/state', requireAuth, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM raffle_sessions ORDER BY updated_at DESC')
      .all() as unknown as RaffleSessionRow[];

    const sessions = rows.map(rowToSession);
    const activeSessionId = getSetting<string | null>('active_session_id', null);
    const customization = getSetting('customization', null);

    res.json({
      sessions,
      activeSessionId,
      customization,
    });
  });

  // --- Raffle Sessions CRUD ---
  router.post('/sessions', requireAuth, (req, res) => {
    const body = req.body || {};
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : Date.now().toString();
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Sorteo sin nombre';
    const now = new Date().toISOString();
    const createdAt = typeof body.createdAt === 'string' ? body.createdAt : now;
    const updatedAt = now;

    db.prepare(
      `INSERT INTO raffle_sessions (
        id, name, created_at, updated_at,
        participants_json, columns_json, prizes_json, winners_json,
        config_json, tickets_json, ticket_config_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        updated_at = excluded.updated_at,
        participants_json = excluded.participants_json,
        columns_json = excluded.columns_json,
        prizes_json = excluded.prizes_json,
        winners_json = excluded.winners_json,
        config_json = excluded.config_json,
        tickets_json = excluded.tickets_json,
        ticket_config_json = excluded.ticket_config_json`
    ).run(
      id,
      name,
      createdAt,
      updatedAt,
      JSON.stringify(Array.isArray(body.participants) ? body.participants : []),
      JSON.stringify(Array.isArray(body.columns) ? body.columns : []),
      JSON.stringify(Array.isArray(body.prizes) ? body.prizes : []),
      JSON.stringify(Array.isArray(body.winners) ? body.winners : []),
      JSON.stringify(body.config || {}),
      JSON.stringify(Array.isArray(body.tickets) ? body.tickets : []),
      JSON.stringify(body.ticketConfig || null)
    );

    const saved = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ?')
      .get(id) as unknown as RaffleSessionRow;

    res.status(201).json({ session: rowToSession(saved) });
  });

  router.put('/sessions/:id', requireAuth, (req, res) => {
    const id = req.params.id;
    const existing = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ?')
      .get(id) as unknown as RaffleSessionRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Sesión no encontrada.' });
      return;
    }

    const body = req.body || {};
    const now = new Date().toISOString();

    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
    const participantsJson =
      body.participants !== undefined ? JSON.stringify(body.participants) : existing.participants_json;
    const columnsJson =
      body.columns !== undefined ? JSON.stringify(body.columns) : existing.columns_json;
    const prizesJson =
      body.prizes !== undefined ? JSON.stringify(body.prizes) : existing.prizes_json;
    const winnersJson =
      body.winners !== undefined ? JSON.stringify(body.winners) : existing.winners_json;
    const configJson =
      body.config !== undefined ? JSON.stringify(body.config) : existing.config_json;
    const ticketsJson =
      body.tickets !== undefined ? JSON.stringify(body.tickets) : existing.tickets_json;
    const ticketConfigJson =
      body.ticketConfig !== undefined ? JSON.stringify(body.ticketConfig) : existing.ticket_config_json;

    db.prepare(
      `UPDATE raffle_sessions SET
        name = ?,
        updated_at = ?,
        participants_json = ?,
        columns_json = ?,
        prizes_json = ?,
        winners_json = ?,
        config_json = ?,
        tickets_json = ?,
        ticket_config_json = ?
      WHERE id = ?`
    ).run(
      name,
      now,
      participantsJson,
      columnsJson,
      prizesJson,
      winnersJson,
      configJson,
      ticketsJson,
      ticketConfigJson,
      id
    );

    const updated = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ?')
      .get(id) as unknown as RaffleSessionRow;

    res.json({ session: rowToSession(updated) });
  });

  router.delete('/sessions/:id', requireAuth, (req, res) => {
    const id = req.params.id;
    db.prepare('DELETE FROM raffle_sessions WHERE id = ?').run(id);
    const activeId = getSetting<string | null>('active_session_id', null);
    if (activeId === id) {
      setSetting('active_session_id', null);
    }
    res.json({ ok: true });
  });

  // --- Settings Routes ---
  router.put('/settings/active-session', requireAuth, (req, res) => {
    const activeSessionId =
      typeof req.body?.activeSessionId === 'string' ? req.body.activeSessionId : null;
    setSetting('active_session_id', activeSessionId);
    res.json({ ok: true, activeSessionId });
  });

  router.put('/settings/customization', requireAuth, (req, res) => {
    const customization = req.body?.customization;
    if (!customization || typeof customization !== 'object') {
      res.status(400).json({ error: 'Configuración visual inválida.' });
      return;
    }
    setSetting('customization', customization);
    res.json({ ok: true });
  });

  router.post('/settings/reset', requireAuth, (req: AuthenticatedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password && req.userEmail && !verifyUserCredentials(req.userEmail, password)) {
      res.status(403).json({ error: 'Contraseña incorrecta.' });
      return;
    }
    db.prepare('DELETE FROM raffle_sessions').run();
    db.prepare('DELETE FROM app_settings').run();
    res.json({ ok: true });
  });

  return router;
}
