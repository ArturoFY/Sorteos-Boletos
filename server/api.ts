import crypto from 'crypto';
import { Router } from 'express';
import { db, generateVerificationCode } from './db.ts';
import {
  AuthenticatedRequest,
  AuthUserContext,
  checkLoginRateLimit,
  clearLoginFailures,
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  getAuthContext,
  getClientIp,
  hashPassword,
  normalizeOperatorPermissions,
  parseCookies,
  recordLoginAudit,
  recordLoginFailure,
  requireAuth,
  requireRole,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  updateSessionActiveTenant,
  updateUserPassword,
  UserRole,
  verifyUserCredentials,
} from './auth.ts';
import { getBackupFilePath, listBackups, runDatabaseBackup } from './backup.ts';

interface RaffleSessionRow {
  id: string;
  tenant_id: string;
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

interface TicketRow {
  id: string;
  tenant_id: string;
  session_id: string;
  ticket_number: number;
  formatted_number: string;
  verification_code: string;
  nombre: string;
  telefono: string;
  country_code: string;
  status: 'issued' | 'delivered' | 'pending';
  created_by: string | null;
  created_at: string;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

function ticketRowToDto(row: TicketRow) {
  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    formattedNumber: row.formatted_number,
    verificationCode: row.verification_code,
    nombre: row.nombre,
    telefono: row.telefono,
    countryCode: row.country_code,
    status: row.status,
    createdBy: row.created_by || undefined,
    createdAt: row.created_at,
  };
}

function getSessionTickets(sessionId: string) {
  const rows = db
    .prepare('SELECT * FROM tickets WHERE session_id = ? ORDER BY ticket_number DESC')
    .all(sessionId) as unknown as TicketRow[];
  return rows.map(ticketRowToDto);
}

function findNextFreeInRange(usedSet: Set<number>, start: number, end: number | null): number | null {
  let cursor = Math.max(1, start);
  while (usedSet.has(cursor)) {
    cursor++;
    if (end !== null && cursor > end) {
      return null;
    }
  }
  if (end !== null && cursor > end) return null;
  return cursor;
}

/**
 * Prefers the next free number AFTER the highest already-emitted ticket in [start, end]
 * (e.g., if range is 1000-2000, 1030 is free, and latest is 1220 -> returns 1221).
 * Only falls back to earlier gaps [start, maxInRange) when no numbers remain after maxInRange.
 */
function findPreferredNextInRange(usedSet: Set<number>, start: number, end: number | null): number | null {
  const minBound = Math.max(1, start);
  let maxInRange: number | null = null;
  for (const num of usedSet) {
    if (num >= minBound && (end === null || num <= end)) {
      if (maxInRange === null || num > maxInRange) {
        maxInRange = num;
      }
    }
  }
  if (maxInRange !== null) {
    const afterLast = findNextFreeInRange(usedSet, maxInRange + 1, end);
    if (afterLast !== null) return afterLast;
  }
  return findNextFreeInRange(usedSet, minBound, end);
}

const TICKET_REQUIRED_COLUMNS = ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'];

function reconcileTicketsWithParticipants(
  rawParticipants: any[],
  rawColumns: string[],
  ticketConfig: Record<string, any> | null,
  allTickets: ReturnType<typeof ticketRowToDto>[]
): { participants: any[]; columns: string[]; changed: boolean; addedCount: number } {
  const safeParticipants = Array.isArray(rawParticipants) ? [...rawParticipants] : [];
  const safeColumns = Array.isArray(rawColumns) ? [...rawColumns] : [];
  if (allTickets.length === 0) {
    return { participants: safeParticipants, columns: safeColumns, changed: false, addedCount: 0 };
  }

  const prefix =
    ticketConfig && typeof ticketConfig.numberPrefix === 'string'
      ? ticketConfig.numberPrefix
      : '№ ';

  const ticketById = new Map<string, ReturnType<typeof ticketRowToDto>>();
  for (const t of allTickets) {
    ticketById.set(t.id, t);
  }

  const existingIds = new Set<string>();
  let changed = false;

  for (let i = 0; i < safeParticipants.length; i++) {
    const p = safeParticipants[i];
    if (!p || typeof p !== 'object') continue;
    const tid = p._ticketId || p._id;
    if (tid) {
      existingIds.add(String(tid));
      const matched = ticketById.get(String(tid));
      if (matched) {
        const expectedStatus = matched.status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido';
        if (p.Estado !== expectedStatus || !p._ticketId) {
          safeParticipants[i] = { ...p, _ticketId: matched.id, Estado: expectedStatus };
          changed = true;
        }
      }
    }
  }

  const missingParticipants: any[] = [];
  for (const t of allTickets) {
    if (!existingIds.has(t.id)) {
      missingParticipants.push(
        buildParticipantFromTicket(
          {
            id: t.id,
            formattedNumber: t.formattedNumber,
            verificationCode: t.verificationCode,
            nombre: t.nombre,
            telefono: t.telefono,
            countryCode: t.countryCode,
            status: t.status,
            createdAt: t.createdAt,
          },
          prefix
        )
      );
      existingIds.add(t.id);
    }
  }

  if (missingParticipants.length > 0) {
    // Prepend missing tickets (allTickets is already ordered DESC by ticket_number)
    safeParticipants.unshift(...missingParticipants);
    changed = true;
  }

  for (const col of TICKET_REQUIRED_COLUMNS) {
    if (!safeColumns.includes(col)) {
      safeColumns.push(col);
      changed = true;
    }
  }

  return {
    participants: safeParticipants,
    columns: safeColumns,
    changed,
    addedCount: missingParticipants.length,
  };
}

function rowToSession(row: RaffleSessionRow, authUser?: AuthUserContext) {
  const allTickets = getSessionTickets(row.id);
  const ticketConfig = safeParseJson<Record<string, any> | null>(row.ticket_config_json, null);

  const isOperator = authUser?.role === 'operator';
  const rangeStart = authUser?.ticketRangeStart ?? null;
  const rangeEnd = authUser?.ticketRangeEnd ?? null;

  // Operators only see tickets they created themselves (or within their assigned range)
  const visibleTickets = isOperator
    ? allTickets.filter((t) => {
        const isOwn = t.createdBy && t.createdBy.toLowerCase() === authUser.email.toLowerCase();
        const inRange =
          rangeStart !== null &&
          t.ticketNumber >= rangeStart &&
          (rangeEnd === null || t.ticketNumber <= rangeEnd);
        return Boolean(isOwn || inRange);
      })
    : allTickets;

  if (ticketConfig && typeof ticketConfig === 'object') {
    const usedSet = new Set(allTickets.map((t) => t.ticketNumber));
    if (rangeStart !== null) {
      const nextInRange = findPreferredNextInRange(usedSet, rangeStart, rangeEnd);
      ticketConfig.nextNumber = nextInRange ?? (rangeEnd ?? rangeStart);
    } else {
      const preferred = findPreferredNextInRange(usedSet, 1, null) ?? 1;
      ticketConfig.nextNumber = preferred;
    }
  }

  const operatorCanSeeParticipants =
    !isOperator ||
    Boolean(
      authUser?.permissions?.tabs?.participants ||
        authUser?.permissions?.tabs?.raffle ||
        authUser?.permissions?.tabs?.history
    );

  let participants = operatorCanSeeParticipants ? safeParseJson<any[]>(row.participants_json, []) : [];
  let columns = safeParseJson<string[]>(row.columns_json, []);

  // Automatically self-heal any tickets missing from participants_json
  if (operatorCanSeeParticipants && allTickets.length > 0) {
    const reconciled = reconcileTicketsWithParticipants(
      participants,
      columns,
      ticketConfig,
      allTickets
    );
    participants = reconciled.participants;
    columns = reconciled.columns;
    if (reconciled.changed && !isOperator) {
      try {
        db.prepare(
          'UPDATE raffle_sessions SET participants_json = ?, columns_json = ? WHERE id = ?'
        ).run(JSON.stringify(participants), JSON.stringify(columns), row.id);
      } catch {
        // Ignore non-critical background heal errors
      }
    }
  }

  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    participants,
    columns,
    prizes: safeParseJson(row.prizes_json, []),
    winners: safeParseJson(row.winners_json, []),
    config: safeParseJson<Record<string, any>>(row.config_json, {
      selectedColumns: [],
      sensitiveColumns: [],
      seed: '',
      winningAttempt: 1,
    }),
    tickets: visibleTickets,
    ticketConfig,
  };
}

function getTenantSetting<T>(tenantId: string, key: string, fallback: T): T {
  const row = db
    .prepare('SELECT value_json FROM tenant_settings WHERE tenant_id = ? AND key = ?')
    .get(tenantId, key) as { value_json: string } | undefined;
  if (!row) return fallback;
  return safeParseJson(row.value_json, fallback);
}

function setTenantSetting(tenantId: string, key: string, value: unknown): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO tenant_settings (tenant_id, key, value_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(tenant_id, key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(tenantId, key, JSON.stringify(value), now);
}

function maskPersonName(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 2) return `${part[0] || ''}*`;
      return `${part.slice(0, 2)}${'*'.repeat(Math.min(5, part.length - 2))}`;
    })
    .join(' ');
}

function buildParticipantFromTicket(
  ticket: {
    id: string;
    formattedNumber: string;
    verificationCode: string;
    nombre: string;
    telefono: string;
    countryCode: string;
    status: string;
    createdAt: string;
  },
  prefix: string
) {
  const fullPhone = ticket.telefono
    ? `${ticket.countryCode ? ticket.countryCode + ' ' : ''}${ticket.telefono}`.trim()
    : '';
  return {
    _id: ticket.id,
    _ticketId: ticket.id,
    'N° Boleto': `${prefix}${ticket.formattedNumber}`,
    Nombre: ticket.nombre,
    Teléfono: fullPhone,
    Estado: ticket.status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido',
    Fecha: new Date(ticket.createdAt).toLocaleString('es-PE'),
    Código: ticket.verificationCode,
  };
}

export function createApiRouter(): Router {
  const router = Router();

  // --- Healthcheck ---
  router.get('/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true, db: 'ok', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ ok: false, db: 'error' });
    }
  });

  // --- Public Ticket QR Verification (no login required, masked PII) ---
  router.get('/public/verify/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!code || code.length < 4 || code.length > 40) {
      res.status(400).json({ valid: false, error: 'Código de verificación inválido.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT t.*, s.name as session_name, s.ticket_config_json, s.winners_json, tn.name as tenant_name
         FROM tickets t
         JOIN raffle_sessions s ON s.id = t.session_id
         LEFT JOIN tenants tn ON tn.id = t.tenant_id
         WHERE UPPER(t.verification_code) = ?`
      )
      .get(code) as unknown as
      | (TicketRow & {
          session_name: string;
          ticket_config_json: string;
          winners_json: string;
          tenant_name: string | null;
        })
      | undefined;

    if (!row) {
      res.status(404).json({ valid: false, error: 'Boleto no encontrado o anulado.' });
      return;
    }

    const ticketConfig = safeParseJson<Record<string, any>>(row.ticket_config_json, {});
    const winners = safeParseJson<any[]>(row.winners_json, []);
    const winnerMatch = winners.find(
      (w) => w?.participant?._id === row.id || w?.participant?._ticketId === row.id
    );

    res.json({
      valid: true,
      verificationCode: row.verification_code,
      ticketNumber: row.ticket_number,
      formattedNumber: row.formatted_number,
      numberPrefix: ticketConfig.numberPrefix || '№ ',
      maskedName: maskPersonName(row.nombre),
      status: row.status,
      createdAt: row.created_at,
      sessionName: row.session_name,
      companyName: ticketConfig.companyName || row.tenant_name || 'Sorteo Oficial',
      eventTitle: ticketConfig.eventTitle || row.session_name,
      eventDate: ticketConfig.eventDate || '',
      eventTime: ticketConfig.eventTime || '',
      isWinner: Boolean(winnerMatch),
      prizeName: winnerMatch?.prize?.name || null,
    });
  });

  // --- Auth Routes ---
  router.get('/auth/me', (req, res) => {
    const ctx = getAuthContext(req);
    if (!ctx) {
      res.json({ authenticated: false, user: null, email: null });
      return;
    }
    res.json({
      authenticated: true,
      email: ctx.email,
      user: ctx,
    });
  });

  router.post('/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const remember = Boolean(req.body?.remember);
    const ip = getClientIp(req);

    if (!email || !password) {
      res.status(400).json({ error: 'Correo y contraseña requeridos.' });
      return;
    }

    const limit = checkLoginRateLimit(ip, email);
    if (!limit.allowed) {
      recordLoginAudit(email, null, ip, false, 'rate_limited');
      res.status(429).json({
        error: `Demasiados intentos fallidos. Intenta nuevamente en ${limit.retryAfterMinutes} minuto(s).`,
      });
      return;
    }

    const verified = verifyUserCredentials(email, password);
    if (!verified) {
      recordLoginFailure(ip, email);
      recordLoginAudit(email, null, ip, false, 'invalid_credentials');
      res.status(401).json({ error: 'Credenciales inválidas o cuenta desactivada.' });
      return;
    }

    clearLoginFailures(ip, email);
    recordLoginAudit(verified.email, verified.tenantId, ip, true, 'login_success');

    const { token, maxAgeMs } = createSession(verified.email, verified.tenantId, remember);
    setSessionCookie(req, res, token, maxAgeMs);

    const tenantRow = db
      .prepare('SELECT name FROM tenants WHERE id = ?')
      .get(verified.tenantId) as { name: string } | undefined;

    res.json({
      ok: true,
      email: verified.email,
      user: {
        email: verified.email,
        name: verified.name,
        role: verified.role,
        tenantId: verified.tenantId,
        activeTenantId: verified.tenantId,
        tenantName: tenantRow?.name || 'Vida C Plus',
        ticketRangeStart: verified.ticketRangeStart,
        ticketRangeEnd: verified.ticketRangeEnd,
        permissions: verified.permissions,
      },
    });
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

  // --- App State Bootstrap (Tenant-scoped) ---
  router.get('/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const rows = db
      .prepare('SELECT * FROM raffle_sessions WHERE tenant_id = ? ORDER BY updated_at DESC')
      .all(tenantId) as unknown as RaffleSessionRow[];

    const allSessions = rows.map((row) => rowToSession(row, req.authUser));
    let activeSessionId = getTenantSetting<string | null>(tenantId, 'active_session_id', null);
    let sessions = allSessions;

    // Operators (sellers) only see and stay in sessions where allowOperatorEmission !== false
    let winnerSessions = allSessions;
    if (req.authUser?.role === 'operator') {
      const openSessions = allSessions.filter((s) => s.config?.allowOperatorEmission !== false);
      sessions = openSessions;
      const activeIsOpen = openSessions.some((s) => s.id === activeSessionId);
      if (!activeIsOpen) {
        activeSessionId = openSessions[0]?.id ?? null;
      }

      const allowedIds = req.authUser.permissions?.allowedWinnerSessionIds || [];
      if (allowedIds.length > 0) {
        const allowedSet = new Set(allowedIds);
        winnerSessions = allSessions
          .filter((s) => allowedSet.has(s.id))
          .map((s) => {
            const winnerParticipantIds = new Set(
              (s.winners || []).map((w: any) => w?.participant?._id).filter(Boolean)
            );
            const winnerParticipants = (s.participants || []).filter((p: any) =>
              p?._id ? winnerParticipantIds.has(p._id) : false
            );
            return {
              ...s,
              participants: winnerParticipants,
              tickets: [],
            };
          });
      } else if (req.authUser.permissions?.tabs?.history) {
        winnerSessions = openSessions;
      } else {
        winnerSessions = [];
      }
    }

    const customization = getTenantSetting(tenantId, 'customization', null);

    res.json({
      sessions,
      winnerSessions,
      activeSessionId,
      customization,
      user: req.authUser,
    });
  });

  // --- Raffle Sessions CRUD (Tenant-scoped) ---
  router.post('/sessions', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body || {};
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `session-${Date.now()}`;
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Sorteo sin nombre';
    const now = new Date().toISOString();
    const createdAt = typeof body.createdAt === 'string' ? body.createdAt : now;
    const updatedAt = now;
    const incomingTickets = Array.isArray(body.tickets) ? body.tickets : [];

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO raffle_sessions (
          id, tenant_id, name, created_at, updated_at,
          participants_json, columns_json, prizes_json, winners_json,
          config_json, tickets_json, ticket_config_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          updated_at = excluded.updated_at,
          participants_json = excluded.participants_json,
          columns_json = excluded.columns_json,
          prizes_json = excluded.prizes_json,
          winners_json = excluded.winners_json,
          config_json = excluded.config_json,
          ticket_config_json = excluded.ticket_config_json`
      ).run(
        id,
        tenantId,
        name,
        createdAt,
        updatedAt,
        JSON.stringify(Array.isArray(body.participants) ? body.participants : []),
        JSON.stringify(Array.isArray(body.columns) ? body.columns : []),
        JSON.stringify(Array.isArray(body.prizes) ? body.prizes : []),
        JSON.stringify(Array.isArray(body.winners) ? body.winners : []),
        JSON.stringify(body.config || {}),
        '[]',
        JSON.stringify(body.ticketConfig || null)
      );

      if (incomingTickets.length > 0) {
        const insertT = db.prepare(
          `INSERT OR IGNORE INTO tickets (
            id, tenant_id, session_id, ticket_number, formatted_number,
            verification_code, nombre, telefono, country_code, status, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const t of incomingTickets) {
          const num = Number(t.ticketNumber) || 0;
          if (num <= 0) continue;
          const formatted = String(t.formattedNumber || String(num).padStart(4, '0'));
          const code =
            typeof t.verificationCode === 'string' && t.verificationCode.trim()
              ? t.verificationCode.trim()
              : generateVerificationCode(num);
          insertT.run(
            String(t.id || `ticket-${Date.now()}-${num}-${crypto.randomBytes(2).toString('hex')}`),
            tenantId,
            id,
            num,
            formatted,
            code,
            String(t.nombre || 'Participante'),
            String(t.telefono || ''),
            String(t.countryCode || '+51'),
            t.status === 'delivered' ? 'delivered' : 'issued',
            req.userEmail || null,
            String(t.createdAt || now)
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const saved = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow;

    res.status(201).json({ session: rowToSession(saved) });
  });

  router.put('/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.userRole === 'operator') {
      const a = req.authUser?.permissions?.actions;
      if (!a?.edit && !a?.delete && !a?.runRaffle) {
        res.status(403).json({ error: 'No tienes permisos para modificar esta sesión.' });
        return;
      }
    }
    const tenantId = req.tenantId!;
    const id = req.params.id;
    const existing = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Sesión no encontrada.' });
      return;
    }

    const body = req.body || {};
    const now = new Date().toISOString();

    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
    const effectiveTicketConfig =
      body.ticketConfig !== undefined
        ? body.ticketConfig
        : safeParseJson<Record<string, any> | null>(existing.ticket_config_json, null);

    let nextParticipants =
      body.participants !== undefined
        ? (Array.isArray(body.participants) ? body.participants : [])
        : safeParseJson<any[]>(existing.participants_json, []);
    let nextColumns =
      body.columns !== undefined
        ? (Array.isArray(body.columns) ? body.columns : [])
        : safeParseJson<string[]>(existing.columns_json, []);

    // Never allow a stale admin client PUT to wipe out tickets emitted by operators/sellers
    const allTickets = getSessionTickets(id);
    if (allTickets.length > 0) {
      const reconciled = reconcileTicketsWithParticipants(
        nextParticipants,
        nextColumns,
        effectiveTicketConfig,
        allTickets
      );
      nextParticipants = reconciled.participants;
      nextColumns = reconciled.columns;
    }

    const participantsJson = JSON.stringify(nextParticipants);
    const columnsJson = JSON.stringify(nextColumns);
    const prizesJson =
      body.prizes !== undefined ? JSON.stringify(body.prizes) : existing.prizes_json;
    const winnersJson =
      body.winners !== undefined ? JSON.stringify(body.winners) : existing.winners_json;
    const configJson =
      body.config !== undefined ? JSON.stringify(body.config) : existing.config_json;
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
        ticket_config_json = ?
      WHERE id = ? AND tenant_id = ?`
    ).run(
      name,
      now,
      participantsJson,
      columnsJson,
      prizesJson,
      winnersJson,
      configJson,
      ticketConfigJson,
      id,
      tenantId
    );

    const updated = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow;

    res.json({ session: rowToSession(updated, req.authUser) });
  });

  router.patch('/sessions/:id/winners/:winnerIndex/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const id = req.params.id;
    const winnerIndex = Number(req.params.winnerIndex);

    if (!Number.isInteger(winnerIndex) || winnerIndex < 0) {
      res.status(400).json({ error: 'Índice de ganador inválido.' });
      return;
    }

    if (req.authUser?.role === 'operator') {
      const perms = req.authUser.permissions;
      const allowedIds = perms?.allowedWinnerSessionIds || [];
      const canAccessSession =
        allowedIds.length > 0 ? allowedIds.includes(id) : Boolean(perms?.tabs?.history);
      const canUpdateStatus = Boolean(perms?.actions?.share || perms?.actions?.edit);
      if (!canAccessSession || !canUpdateStatus) {
        res.status(403).json({ error: 'No tienes permiso para actualizar el estado de este ganador.' });
        return;
      }
    }

    const existing = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Sesión no encontrada.' });
      return;
    }

    const winners = safeParseJson<any[]>(existing.winners_json, []);
    if (winnerIndex >= winners.length) {
      res.status(404).json({ error: 'Ganador no encontrado.' });
      return;
    }

    const body = req.body || {};
    const now = new Date().toISOString();
    const target = { ...winners[winnerIndex] };

    if (typeof body.whatsappSent === 'boolean') {
      target.whatsappSent = body.whatsappSent;
      target.whatsappSentAt = body.whatsappSent ? now : null;
    }
    if (typeof body.claimed === 'boolean') {
      target.claimed = body.claimed;
      target.claimedAt = body.claimed ? now : null;
    }

    winners[winnerIndex] = target;

    db.prepare(
      'UPDATE raffle_sessions SET winners_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?'
    ).run(JSON.stringify(winners), now, id, tenantId);

    res.json({ winner: target, winners });
  });

  // Reconcile and fetch latest tickets + participants for a session (keeps multi-seller dashboards in sync)
  router.post('/sessions/:id/sync-tickets', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const id = req.params.id;
    const existing = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Sesión no encontrada.' });
      return;
    }

    const allTickets = getSessionTickets(id);
    const ticketConfig = safeParseJson<Record<string, any> | null>(existing.ticket_config_json, null);
    const currentParticipants = safeParseJson<any[]>(existing.participants_json, []);
    const currentColumns = safeParseJson<string[]>(existing.columns_json, []);

    const reconciled = reconcileTicketsWithParticipants(
      currentParticipants,
      currentColumns,
      ticketConfig,
      allTickets
    );

    if (reconciled.changed) {
      db.prepare(
        'UPDATE raffle_sessions SET participants_json = ?, columns_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?'
      ).run(
        JSON.stringify(reconciled.participants),
        JSON.stringify(reconciled.columns),
        new Date().toISOString(),
        id,
        tenantId
      );
    }

    const updated = db
      .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
      .get(id, tenantId) as unknown as RaffleSessionRow;

    res.json({
      session: rowToSession(updated, req.authUser),
      addedCount: reconciled.addedCount,
    });
  });

  router.delete('/sessions/:id', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const id = req.params.id;
    db.prepare('DELETE FROM raffle_sessions WHERE id = ? AND tenant_id = ?').run(id, tenantId);
    const activeId = getTenantSetting<string | null>(tenantId, 'active_session_id', null);
    if (activeId === id) {
      setTenantSetting(tenantId, 'active_session_id', null);
    }
    res.json({ ok: true });
  });

  // --- Atomic Relational Tickets API (Operators + Admins + Superadmins) ---
  router.post('/sessions/:id/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const sessionId = req.params.id;
    const body = req.body || {};

    const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
    const telefono = typeof body.telefono === 'string' ? body.telefono.trim() : '';
    const countryCode = typeof body.countryCode === 'string' ? body.countryCode.trim() || '+51' : '+51';
    const status: 'issued' | 'delivered' = body.status === 'delivered' ? 'delivered' : 'issued';
    const requestedNumber = Number(body.requestedNumber) || null;

    if (!nombre) {
      res.status(400).json({ error: 'El nombre del participante es obligatorio.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const session = db
        .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
        .get(sessionId, tenantId) as unknown as RaffleSessionRow | undefined;

      if (!session) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Sesión no encontrada.' });
        return;
      }

      const sessionCfg = safeParseJson<Record<string, any>>(session.config_json, {});
      if (req.authUser?.role === 'operator' && sessionCfg.allowOperatorEmission === false) {
        db.exec('ROLLBACK');
        res.status(403).json({
          error: 'La emisión de boletos por vendedores está cerrada en esta sesión por el administrador.',
        });
        return;
      }

      const ticketConfig = safeParseJson<Record<string, any>>(session.ticket_config_json, {});
      const padding = Number(ticketConfig.numberPadding) || 4;
      const prefix = typeof ticketConfig.numberPrefix === 'string' ? ticketConfig.numberPrefix : '№ ';

      const existingNums = (
        db
          .prepare('SELECT ticket_number FROM tickets WHERE session_id = ?')
          .all(sessionId) as unknown as { ticket_number: number }[]
      ).map((r) => r.ticket_number);
      const usedSet = new Set(existingNums);
      const maxNum = existingNums.reduce((m, n) => Math.max(m, n), 0);

      const rangeStart = req.authUser?.ticketRangeStart ?? null;
      const rangeEnd = req.authUser?.ticketRangeEnd ?? null;

      let assignedNumber: number;

      if (rangeStart !== null) {
        if (requestedNumber && requestedNumber > 0) {
          if (requestedNumber < rangeStart || (rangeEnd !== null && requestedNumber > rangeEnd)) {
            db.exec('ROLLBACK');
            const rangeText =
              rangeEnd !== null
                ? `${String(rangeStart).padStart(padding, '0')} al ${String(rangeEnd).padStart(padding, '0')}`
                : `desde ${String(rangeStart).padStart(padding, '0')}`;
            res.status(400).json({ error: `Solo puedes emitir boletos dentro de tu rango asignado (${rangeText}).` });
            return;
          }
          if (usedSet.has(requestedNumber)) {
            db.exec('ROLLBACK');
            res.status(409).json({
              error: `El boleto ${prefix}${String(requestedNumber).padStart(padding, '0')} ya fue emitido. Selecciona un número libre.`,
            });
            return;
          }
          assignedNumber = requestedNumber;
        } else {
          const nextFree = findPreferredNextInRange(usedSet, rangeStart, rangeEnd);
          if (nextFree === null) {
            db.exec('ROLLBACK');
            res.status(409).json({
              error: `Ya completaste todos los boletos de tu rango asignado (${String(rangeStart).padStart(padding, '0')} - ${String(rangeEnd).padStart(padding, '0')}).`,
            });
            return;
          }
          assignedNumber = nextFree;
        }
      } else {
        if (requestedNumber && requestedNumber > 0) {
          if (usedSet.has(requestedNumber)) {
            db.exec('ROLLBACK');
            res.status(409).json({
              error: `El boleto ${prefix}${String(requestedNumber).padStart(padding, '0')} ya fue emitido. Selecciona un número libre.`,
            });
            return;
          }
          assignedNumber = requestedNumber;
        } else {
          assignedNumber = findPreferredNextInRange(usedSet, 1, null) ?? Math.max(maxNum + 1, 1);
        }
      }

      const formattedNumber = String(assignedNumber).padStart(padding, '0');
      const verificationCode = generateVerificationCode(assignedNumber);
      const id = `ticket-${Date.now()}-${assignedNumber}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO tickets (
          id, tenant_id, session_id, ticket_number, formatted_number,
          verification_code, nombre, telefono, country_code, status, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        tenantId,
        sessionId,
        assignedNumber,
        formattedNumber,
        verificationCode,
        nombre,
        telefono,
        countryCode,
        status,
        req.userEmail || null,
        now
      );

      usedSet.add(assignedNumber);

      // Atomically sync participant + columns + nextNumber in raffle_sessions
      const participants = safeParseJson<any[]>(session.participants_json, []);
      const columns = safeParseJson<string[]>(session.columns_json, []);
      const newParticipant = buildParticipantFromTicket(
        { id, formattedNumber, verificationCode, nombre, telefono, countryCode, status, createdAt: now },
        prefix
      );
      participants.unshift(newParticipant);

      for (const col of ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código']) {
        if (!columns.includes(col)) columns.push(col);
      }

      const globalNext = findPreferredNextInRange(usedSet, 1, null) ?? Math.max(assignedNumber + 1, maxNum + 1);
      if (rangeStart === null) {
        ticketConfig.nextNumber = globalNext;
      }

      db.prepare(
        `UPDATE raffle_sessions
         SET participants_json = ?, columns_json = ?, ticket_config_json = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      ).run(
        JSON.stringify(participants),
        JSON.stringify(columns),
        JSON.stringify(ticketConfig),
        now,
        sessionId,
        tenantId
      );

      db.exec('COMMIT');

      const userNextNumber =
        rangeStart !== null
          ? findPreferredNextInRange(usedSet, rangeStart, rangeEnd) ?? (rangeEnd ?? assignedNumber)
          : globalNext;

      const created = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as unknown as TicketRow;
      res.status(201).json({
        ticket: ticketRowToDto(created),
        participant: newParticipant,
        nextNumber: userNextNumber,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.post('/sessions/:id/tickets/batch', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const sessionId = req.params.id;
    const items = Array.isArray(req.body?.tickets) ? req.body.tickets : [];

    if (items.length === 0) {
      res.status(400).json({ error: 'No se recibieron boletos para emitir.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const session = db
        .prepare('SELECT * FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
        .get(sessionId, tenantId) as unknown as RaffleSessionRow | undefined;

      if (!session) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Sesión no encontrada.' });
        return;
      }

      const sessionCfg = safeParseJson<Record<string, any>>(session.config_json, {});
      if (req.authUser?.role === 'operator' && sessionCfg.allowOperatorEmission === false) {
        db.exec('ROLLBACK');
        res.status(403).json({
          error: 'La emisión de boletos por vendedores está cerrada en esta sesión por el administrador.',
        });
        return;
      }

      const ticketConfig = safeParseJson<Record<string, any>>(session.ticket_config_json, {});
      const padding = Number(ticketConfig.numberPadding) || 4;
      const prefix = typeof ticketConfig.numberPrefix === 'string' ? ticketConfig.numberPrefix : '№ ';
      const participants = safeParseJson<any[]>(session.participants_json, []);
      const columns = safeParseJson<string[]>(session.columns_json, []);

      const existingRows = db
        .prepare('SELECT ticket_number FROM tickets WHERE session_id = ?')
        .all(sessionId) as unknown as { ticket_number: number }[];
      const usedNumbers = new Set(existingRows.map((r) => r.ticket_number));
      let maxNum = existingRows.reduce((m, r) => Math.max(m, r.ticket_number), 0);

      const rangeStart = req.authUser?.ticketRangeStart ?? null;
      const rangeEnd = req.authUser?.ticketRangeEnd ?? null;
      let cursor =
        rangeStart !== null
          ? rangeStart
          : Math.max(maxNum + 1, Number(ticketConfig.nextNumber) || 1);

      const insertStmt = db.prepare(
        `INSERT INTO tickets (
          id, tenant_id, session_id, ticket_number, formatted_number,
          verification_code, nombre, telefono, country_code, status, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const createdTickets: ReturnType<typeof ticketRowToDto>[] = [];
      const createdParticipants: any[] = [];
      let skippedDuplicates = 0;
      const now = new Date().toISOString();

      for (let i = 0; i < items.length; i++) {
        const item = items[i] || {};
        const nombre = typeof item.nombre === 'string' ? item.nombre.trim() : '';
        if (!nombre) continue;

        let ticketNumber: number;
        const requested = Number(item.ticketNumber) || 0;
        if (requested > 0) {
          if (rangeStart !== null && (requested < rangeStart || (rangeEnd !== null && requested > rangeEnd))) {
            skippedDuplicates++;
            continue;
          }
          if (usedNumbers.has(requested)) {
            skippedDuplicates++;
            continue;
          }
          ticketNumber = requested;
        } else {
          while (usedNumbers.has(cursor)) cursor++;
          if (rangeStart !== null && rangeEnd !== null && cursor > rangeEnd) {
            skippedDuplicates++;
            continue;
          }
          ticketNumber = cursor++;
        }

        usedNumbers.add(ticketNumber);
        if (ticketNumber > maxNum) maxNum = ticketNumber;

        const formattedNumber = String(ticketNumber).padStart(padding, '0');
        const verificationCode =
          typeof item.verificationCode === 'string' && item.verificationCode.trim()
            ? item.verificationCode.trim()
            : generateVerificationCode(ticketNumber);
        const id = `ticket-${Date.now()}-${ticketNumber}-${crypto.randomBytes(2).toString('hex')}`;
        const telefono = typeof item.telefono === 'string' ? item.telefono.trim() : '';
        const countryCode = typeof item.countryCode === 'string' ? item.countryCode.trim() || '+51' : '+51';
        const status: 'issued' | 'delivered' = item.status === 'delivered' ? 'delivered' : 'issued';
        const createdAt = typeof item.createdAt === 'string' ? item.createdAt : now;

        insertStmt.run(
          id,
          tenantId,
          sessionId,
          ticketNumber,
          formattedNumber,
          verificationCode,
          nombre,
          telefono,
          countryCode,
          status,
          req.userEmail || null,
          createdAt
        );

        const dto = {
          id,
          ticketNumber,
          formattedNumber,
          verificationCode,
          nombre,
          telefono,
          countryCode,
          status,
          createdBy: req.userEmail || undefined,
          createdAt,
        };
        createdTickets.push(dto);
        createdParticipants.push(buildParticipantFromTicket(dto, prefix));
      }

      const nextNumber = Math.max(maxNum + 1, cursor);
      ticketConfig.nextNumber = nextNumber;

      const updatedParticipants = [...createdParticipants, ...participants];
      for (const col of ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código']) {
        if (!columns.includes(col)) columns.push(col);
      }

      db.prepare(
        `UPDATE raffle_sessions
         SET participants_json = ?, columns_json = ?, ticket_config_json = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      ).run(
        JSON.stringify(updatedParticipants),
        JSON.stringify(columns),
        JSON.stringify(ticketConfig),
        now,
        sessionId,
        tenantId
      );

      db.exec('COMMIT');

      res.status(201).json({
        importedTickets: createdTickets.sort((a, b) => b.ticketNumber - a.ticketNumber),
        participants: createdParticipants,
        skippedDuplicates,
        nextNumber,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.patch('/sessions/:id/tickets/:ticketId', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { id: sessionId, ticketId } = req.params;
    const status: 'issued' | 'delivered' = req.body?.status === 'delivered' ? 'delivered' : 'issued';

    db.exec('BEGIN IMMEDIATE');
    try {
      const session = db
        .prepare('SELECT participants_json FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
        .get(sessionId, tenantId) as { participants_json: string } | undefined;

      if (!session) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Sesión no encontrada.' });
        return;
      }

      if (req.userRole === 'operator') {
        const owned = db
          .prepare('SELECT created_by FROM tickets WHERE id = ? AND session_id = ? AND tenant_id = ?')
          .get(ticketId, sessionId, tenantId) as { created_by: string | null } | undefined;
        if (!owned || (owned.created_by || '').toLowerCase() !== (req.userEmail || '').toLowerCase()) {
          db.exec('ROLLBACK');
          res.status(403).json({ error: 'Solo puedes modificar boletos emitidos por ti.' });
          return;
        }
      }

      db.prepare('UPDATE tickets SET status = ? WHERE id = ? AND session_id = ? AND tenant_id = ?').run(
        status,
        ticketId,
        sessionId,
        tenantId
      );

      const participants = safeParseJson<any[]>(session.participants_json, []).map((p) =>
        p._ticketId === ticketId || p._id === ticketId
          ? { ...p, Estado: status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido' }
          : p
      );

      db.prepare('UPDATE raffle_sessions SET participants_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?').run(
        JSON.stringify(participants),
        new Date().toISOString(),
        sessionId,
        tenantId
      );

      db.exec('COMMIT');
      res.json({ ok: true, status });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.delete('/sessions/:id/tickets/:ticketId', requireAuth, (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { id: sessionId, ticketId } = req.params;

    db.exec('BEGIN IMMEDIATE');
    try {
      const session = db
        .prepare('SELECT participants_json FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
        .get(sessionId, tenantId) as { participants_json: string } | undefined;

      if (!session) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Sesión no encontrada.' });
        return;
      }

      if (req.userRole === 'operator') {
        const owned = db
          .prepare('SELECT created_by FROM tickets WHERE id = ? AND session_id = ? AND tenant_id = ?')
          .get(ticketId, sessionId, tenantId) as { created_by: string | null } | undefined;
        if (!owned || (owned.created_by || '').toLowerCase() !== (req.userEmail || '').toLowerCase()) {
          db.exec('ROLLBACK');
          res.status(403).json({ error: 'Solo puedes eliminar boletos emitidos por ti.' });
          return;
        }
      }

      db.prepare('DELETE FROM tickets WHERE id = ? AND session_id = ? AND tenant_id = ?').run(
        ticketId,
        sessionId,
        tenantId
      );

      const participants = safeParseJson<any[]>(session.participants_json, []).filter(
        (p) => p._ticketId !== ticketId && p._id !== ticketId
      );

      db.prepare('UPDATE raffle_sessions SET participants_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?').run(
        JSON.stringify(participants),
        new Date().toISOString(),
        sessionId,
        tenantId
      );

      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.delete('/sessions/:id/tickets', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const sessionId = req.params.id;

    db.exec('BEGIN IMMEDIATE');
    try {
      const session = db
        .prepare('SELECT participants_json, ticket_config_json FROM raffle_sessions WHERE id = ? AND tenant_id = ?')
        .get(sessionId, tenantId) as { participants_json: string; ticket_config_json: string } | undefined;

      if (!session) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Sesión no encontrada.' });
        return;
      }

      db.prepare('DELETE FROM tickets WHERE session_id = ? AND tenant_id = ?').run(sessionId, tenantId);
      const participants = safeParseJson<any[]>(session.participants_json, []).filter((p) => !p._ticketId);
      const ticketConfig = safeParseJson<Record<string, any>>(session.ticket_config_json, {});
      ticketConfig.nextNumber = 1;

      db.prepare(
        'UPDATE raffle_sessions SET participants_json = ?, ticket_config_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?'
      ).run(JSON.stringify(participants), JSON.stringify(ticketConfig), new Date().toISOString(), sessionId, tenantId);

      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // --- Tenant Settings ---
  router.put('/settings/active-session', requireAuth, (req: AuthenticatedRequest, res) => {
    const activeSessionId =
      typeof req.body?.activeSessionId === 'string' ? req.body.activeSessionId : null;
    setTenantSetting(req.tenantId!, 'active_session_id', activeSessionId);
    res.json({ ok: true, activeSessionId });
  });

  router.put('/settings/customization', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const customization = req.body?.customization;
    if (!customization || typeof customization !== 'object') {
      res.status(400).json({ error: 'Configuración visual inválida.' });
      return;
    }
    setTenantSetting(req.tenantId!, 'customization', customization);
    res.json({ ok: true });
  });

  router.post('/settings/reset', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    db.prepare('DELETE FROM tickets WHERE tenant_id = ?').run(tenantId);
    db.prepare('DELETE FROM raffle_sessions WHERE tenant_id = ?').run(tenantId);
    db.prepare('DELETE FROM tenant_settings WHERE tenant_id = ?').run(tenantId);
    res.json({ ok: true });
  });

  // --- Team & User Management (admin for own tenant, superadmin for any) ---
  router.get('/admin/users', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.tenant_id, u.active,
                u.ticket_range_start, u.ticket_range_end, u.permissions_json, u.created_at, t.name as tenant_name
         FROM users u
         LEFT JOIN tenants t ON t.id = u.tenant_id
         WHERE u.tenant_id = ?
         ORDER BY u.id ASC`
      )
      .all(req.tenantId!) as unknown as any[];

    const users = rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      tenant_id: r.tenant_id,
      tenant_name: r.tenant_name,
      active: r.active,
      ticket_range_start: r.ticket_range_start,
      ticket_range_end: r.ticket_range_end,
      permissions: normalizeOperatorPermissions(r.permissions_json, r.role),
      created_at: r.created_at,
    }));

    res.json({ users });
  });

  router.post('/admin/users', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : 'Operador';
    const requestedRole: UserRole =
      req.body?.role === 'admin' || req.body?.role === 'operator' || req.body?.role === 'superadmin'
        ? req.body.role
        : 'operator';

    const role: UserRole =
      req.userRole === 'superadmin'
        ? requestedRole
        : requestedRole === 'superadmin'
        ? 'admin'
        : requestedRole;

    const targetTenantId =
      req.userRole === 'superadmin' && typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()
        ? req.body.tenantId.trim()
        : req.tenantId!;

    const rawStart = req.body?.ticketRangeStart;
    const rawEnd = req.body?.ticketRangeEnd;
    const ticketRangeStart = rawStart !== '' && rawStart !== null && rawStart !== undefined ? Number(rawStart) : null;
    const ticketRangeEnd = rawEnd !== '' && rawEnd !== null && rawEnd !== undefined ? Number(rawEnd) : null;

    if (ticketRangeStart !== null && (!Number.isInteger(ticketRangeStart) || ticketRangeStart < 1)) {
      res.status(400).json({ error: 'El número inicial del rango debe ser un entero mayor o igual a 1.' });
      return;
    }
    if (ticketRangeEnd !== null && (!Number.isInteger(ticketRangeEnd) || ticketRangeEnd < 1)) {
      res.status(400).json({ error: 'El número final del rango debe ser un entero mayor o igual a 1.' });
      return;
    }
    if (ticketRangeStart !== null && ticketRangeEnd !== null && ticketRangeEnd < ticketRangeStart) {
      res.status(400).json({ error: 'El número final del rango no puede ser menor que el inicial.' });
      return;
    }

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Correo electrónico inválido.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) {
      res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
      return;
    }

    const normalizedPermissions = normalizeOperatorPermissions(req.body?.permissions, role);
    const permissionsJson = role === 'operator' ? JSON.stringify(normalizedPermissions) : null;

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (email, password_hash, tenant_id, role, name, active, ticket_range_start, ticket_range_end, permissions_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
    ).run(email, hashPassword(password), targetTenantId, role, name, ticketRangeStart, ticketRangeEnd, permissionsJson, now, now);

    const created = db
      .prepare(
        'SELECT id, email, name, role, tenant_id, active, ticket_range_start, ticket_range_end, permissions_json, created_at FROM users WHERE email = ?'
      )
      .get(email) as any;

    res.status(201).json({
      user: {
        ...created,
        permissions: normalizeOperatorPermissions(created?.permissions_json, created?.role),
      },
    });
  });

  router.patch('/admin/users/:id', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const userId = Number(req.params.id);
    const target = db
      .prepare('SELECT id, email, role, tenant_id, active, name, ticket_range_start, ticket_range_end, permissions_json FROM users WHERE id = ?')
      .get(userId) as
      | {
          id: number;
          email: string;
          role: UserRole;
          tenant_id: string;
          active: number;
          name: string;
          ticket_range_start: number | null;
          ticket_range_end: number | null;
          permissions_json: string | null;
        }
      | undefined;

    if (!target || (req.userRole !== 'superadmin' && target.tenant_id !== req.tenantId)) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (target.email === req.userEmail && req.body?.active === false) {
      res.status(400).json({ error: 'No puedes desactivar tu propia cuenta.' });
      return;
    }

    const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : target.active;
    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : target.name;
    const role: UserRole =
      req.body?.role === 'admin' || req.body?.role === 'operator'
        ? req.body.role
        : target.role;

    const ticketRangeStart =
      req.body?.ticketRangeStart !== undefined
        ? req.body.ticketRangeStart === '' || req.body.ticketRangeStart === null
          ? null
          : Number(req.body.ticketRangeStart)
        : target.ticket_range_start;

    const ticketRangeEnd =
      req.body?.ticketRangeEnd !== undefined
        ? req.body.ticketRangeEnd === '' || req.body.ticketRangeEnd === null
          ? null
          : Number(req.body.ticketRangeEnd)
        : target.ticket_range_end;

    if (ticketRangeStart !== null && (!Number.isInteger(ticketRangeStart) || ticketRangeStart < 1)) {
      res.status(400).json({ error: 'El número inicial del rango debe ser un entero mayor o igual a 1.' });
      return;
    }
    if (ticketRangeEnd !== null && (!Number.isInteger(ticketRangeEnd) || ticketRangeEnd < 1)) {
      res.status(400).json({ error: 'El número final del rango debe ser un entero mayor o igual a 1.' });
      return;
    }
    if (ticketRangeStart !== null && ticketRangeEnd !== null && ticketRangeEnd < ticketRangeStart) {
      res.status(400).json({ error: 'El número final del rango no puede ser menor que el inicial.' });
      return;
    }

    const effectiveRole: UserRole = target.role === 'superadmin' ? 'superadmin' : role;
    const permissionsJson =
      req.body?.permissions !== undefined
        ? effectiveRole === 'operator'
          ? JSON.stringify(normalizeOperatorPermissions(req.body.permissions, 'operator'))
          : null
        : target.permissions_json;

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE users SET active = ?, name = ?, role = ?, ticket_range_start = ?, ticket_range_end = ?, permissions_json = ?, updated_at = ? WHERE id = ?'
    ).run(
      active,
      name,
      effectiveRole,
      ticketRangeStart,
      ticketRangeEnd,
      permissionsJson,
      now,
      userId
    );

    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        hashPassword(req.body.newPassword),
        now,
        userId
      );
    }

    res.json({ ok: true });
  });

  router.delete('/admin/users/:id', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const userId = Number(req.params.id);
    const target = db
      .prepare('SELECT id, email, role, tenant_id FROM users WHERE id = ?')
      .get(userId) as { id: number; email: string; role: UserRole; tenant_id: string } | undefined;

    if (!target || (req.userRole !== 'superadmin' && target.tenant_id !== req.tenantId)) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (target.email === req.userEmail || target.role === 'superadmin') {
      res.status(400).json({ error: 'No puedes eliminar esta cuenta.' });
      return;
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    res.json({ ok: true });
  });

  // --- Audit Logs ---
  router.get('/admin/audit-logs', requireAuth, requireRole('superadmin', 'admin'), (req: AuthenticatedRequest, res) => {
    const logs =
      req.userRole === 'superadmin'
        ? db.prepare('SELECT * FROM login_audit_logs ORDER BY id DESC LIMIT 50').all()
        : db
            .prepare('SELECT * FROM login_audit_logs WHERE tenant_id = ? OR tenant_id IS NULL ORDER BY id DESC LIMIT 50')
            .all(req.tenantId!);

    res.json({ logs });
  });

  // --- SQLite Backups ---
  router.get('/admin/backups', requireAuth, requireRole('superadmin', 'admin'), (_req, res) => {
    res.json({ backups: listBackups() });
  });

  router.post('/admin/backups/run', requireAuth, requireRole('superadmin', 'admin'), (_req, res) => {
    try {
      const backup = runDatabaseBackup('manual');
      res.status(201).json({ backup, backups: listBackups() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Error al generar respaldo.' });
    }
  });

  router.get('/admin/backups/:filename', requireAuth, requireRole('superadmin'), (req, res) => {
    const filePath = getBackupFilePath(req.params.filename);
    if (!filePath) {
      res.status(404).json({ error: 'Respaldo no encontrado.' });
      return;
    }
    res.download(filePath);
  });

  // --- SaaS Tenants Management (Superadmin only) ---
  router.get('/admin/tenants', requireAuth, requireRole('superadmin'), (_req, res) => {
    const tenants = db
      .prepare(
        `SELECT t.*,
          (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) as users_count,
          (SELECT COUNT(*) FROM raffle_sessions s WHERE s.tenant_id = t.id) as sessions_count,
          (SELECT COUNT(*) FROM tickets tk WHERE tk.tenant_id = t.id) as tickets_count
         FROM tenants t
         ORDER BY t.created_at ASC`
      )
      .all();

    res.json({ tenants });
  });

  router.post('/admin/tenants', requireAuth, requireRole('superadmin'), (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const adminEmail = typeof req.body?.adminEmail === 'string' ? req.body.adminEmail.trim().toLowerCase() : '';
    const adminPassword = typeof req.body?.adminPassword === 'string' ? req.body.adminPassword : '';

    if (!name) {
      res.status(400).json({ error: 'El nombre de la empresa es obligatorio.' });
      return;
    }

    const baseSlug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'empresa';
    const id = `tenant-${Date.now()}`;
    const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        'INSERT INTO tenants (id, name, slug, active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)'
      ).run(id, name, slug, now, now);

      if (adminEmail && adminPassword.length >= 6) {
        const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
        if (exists) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: 'El correo del administrador ya está registrado.' });
          return;
        }
        db.prepare(
          `INSERT INTO users (email, password_hash, tenant_id, role, name, active, created_at, updated_at)
           VALUES (?, ?, ?, 'admin', ?, 1, ?, ?)`
        ).run(adminEmail, hashPassword(adminPassword), id, `Admin ${name}`, now, now);
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(id);
    res.status(201).json({ tenant });
  });

  router.patch('/admin/tenants/:id', requireAuth, requireRole('superadmin'), (req, res) => {
    const id = req.params.id;
    const existing = db.prepare('SELECT * FROM tenants WHERE id = ?').get(id) as
      | { id: string; name: string; active: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Empresa no encontrada.' });
      return;
    }

    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : existing.name;
    const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
    db.prepare('UPDATE tenants SET name = ?, active = ?, updated_at = ? WHERE id = ?').run(
      name,
      active,
      new Date().toISOString(),
      id
    );
    res.json({ ok: true });
  });

  router.post('/admin/switch-tenant', requireAuth, requireRole('superadmin'), (req: AuthenticatedRequest, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const tenant = db.prepare('SELECT id, name FROM tenants WHERE id = ?').get(tenantId) as
      | { id: string; name: string }
      | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Empresa no encontrada.' });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (token) {
      updateSessionActiveTenant(token, tenant.id);
    }

    res.json({ ok: true, tenant });
  });

  return router;
}
