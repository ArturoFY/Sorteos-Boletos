import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createApiRouter } from './server/api.ts';
import {
  getSessionEmailFromToken,
  parseCookies,
  requireAuth,
  seedDefaultUsers,
  SESSION_COOKIE_NAME,
} from './server/auth.ts';
import { getDbPath } from './server/db.ts';
import { startBackupScheduler } from './server/backup.ts';
import { isSmartTvOrLegacyBrowser, renderSmartTvHtml } from './server/tvPage.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RoomData {
  state: any;
  updatedAt: number;
  clients: Set<{ ws: WebSocket; role: 'host' | 'viewer' }>;
}

const rooms = new Map<string, RoomData>();

function normalizeRoomCode(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
}

function getOrCreateRoom(code: string): RoomData {
  let room = rooms.get(code);
  if (!room) {
    room = {
      state: null,
      updatedAt: Date.now(),
      clients: new Set(),
    };
    rooms.set(code, room);
  }
  return room;
}

function broadcastPresence(roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;

  let viewerCount = 0;
  room.clients.forEach((client) => {
    if (client.role === 'viewer' && client.ws.readyState === WebSocket.OPEN) {
      viewerCount++;
    }
  });

  const payload = JSON.stringify({
    type: 'presence:count',
    roomCode,
    viewerCount,
  });

  room.clients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  });
}

async function startServer() {
  seedDefaultUsers();
  startBackupScheduler();

  const app = express();
  const server = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Respect X-Forwarded-Proto / X-Forwarded-For behind Apache2 / reverse proxy
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  // Lightweight gzip compression for JSON API payloads (> 2 KB)
  app.use('/api', (req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (!acceptEncoding.includes('gzip')) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: any) => {
      const jsonStr = JSON.stringify(body);
      if (jsonStr.length < 2048) {
        return origJson(body);
      }
      const compressed = zlib.gzipSync(jsonStr, { level: 6 });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      return res.send(compressed);
    }) as any;
    next();
  });

  // Mount REST API (auth, sessions, tickets, settings, health)
  app.use('/api', createApiRouter());

  // Public REST endpoint for screen viewers (TV/Projector)
  app.get('/api/screen/:roomCode', (req, res) => {
    const code = normalizeRoomCode(req.params.roomCode);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const room = rooms.get(code);
    let viewerCount = 0;
    if (room) {
      room.clients.forEach((c) => {
        if (c.role === 'viewer' && c.ws.readyState === WebSocket.OPEN) {
          viewerCount++;
        }
      });
    }
    res.json({
      roomCode: code,
      state: room?.state || null,
      viewerCount,
      updatedAt: room?.updatedAt || null,
    });
  });

  function mergeIncomingRoomState(prevState: any, incoming: any): any {
    if (!incoming || typeof incoming !== 'object') return prevState;
    if (!incoming._slim || !prevState) {
      const clean = { ...incoming };
      delete clean._slim;
      return clean;
    }
    return {
      ...prevState,
      ...incoming,
      _slim: undefined,
      selectedPrize: incoming.selectedPrize
        ? {
            ...incoming.selectedPrize,
            imageUrl:
              incoming.selectedPrize.imageUrl !== undefined
                ? incoming.selectedPrize.imageUrl
                : prevState.selectedPrize?.id === incoming.selectedPrize.id
                ? prevState.selectedPrize.imageUrl ?? null
                : null,
          }
        : prevState.selectedPrize,
      recentWinners:
        Array.isArray(incoming.recentWinners) && incoming.recentWinners.length > 0
          ? incoming.recentWinners
          : prevState.recentWinners || [],
      customization: {
        ...(prevState.customization || {}),
        ...(incoming.customization || {}),
        logoUrl:
          incoming.customization?.logoUrl ?? prevState.customization?.logoUrl ?? null,
      },
    };
  }

  // Authenticated REST endpoint for screen host updates
  app.post('/api/screen/:roomCode', requireAuth, (req, res) => {
    const code = normalizeRoomCode(req.params.roomCode);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const room = getOrCreateRoom(code);
    const incoming = req.body?.state ?? req.body;
    const incomingTs = Number(incoming?.updatedAt) || 0;
    const prevTs = Number(room.state?.updatedAt) || 0;

    if (incomingTs > 0 && prevTs > 0 && incomingTs < prevTs) {
      res.json({ ok: true, ignoredStale: true });
      return;
    }

    room.state = mergeIncomingRoomState(room.state, incoming);
    room.updatedAt = Date.now();

    // Broadcast slim payload as-is when raffling so TVs receive <600B packets
    const isSlimRaffling = Boolean(incoming?._slim && incoming?.phase === 'raffling');
    const payload = JSON.stringify({
      type: 'state:sync',
      roomCode: code,
      state: isSlimRaffling ? incoming : room.state,
    });

    let viewerCount = 0;
    room.clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        if (client.role === 'viewer') viewerCount++;
        if (isSlimRaffling && client.ws.bufferedAmount > 32768) return;
        client.ws.send(payload);
      }
    });

    res.json({ ok: true, viewerCount });
  });

  // WebSocket Server for real-time screen projection
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '', `http://${request.headers.host}`);
      if (url.pathname === '/ws-screen') {
        const role = url.searchParams.get('role') === 'host' ? 'host' : 'viewer';
        if (role === 'host') {
          const cookies = parseCookies(request.headers.cookie);
          const email = getSessionEmailFromToken(cookies[SESSION_COOKIE_NAME]);
          if (!email) {
            socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
            socket.destroy();
            return;
          }
        }
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, request) => {
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    const roomCode = normalizeRoomCode(url.searchParams.get('room') || '');
    const role: 'host' | 'viewer' = url.searchParams.get('role') === 'host' ? 'host' : 'viewer';

    if (!roomCode) {
      ws.close();
      return;
    }

    const room = getOrCreateRoom(roomCode);
    const clientEntry = { ws, role };
    room.clients.add(clientEntry);

    // Send initial full state if available
    if (room.state && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'state:sync',
          roomCode,
          state: room.state,
        })
      );
    }

    broadcastPresence(roomCode);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'state:update' && msg.state && role === 'host') {
          const incoming = msg.state;
          const incomingTs = Number(incoming?.updatedAt) || 0;
          const prevTs = Number(room.state?.updatedAt) || 0;
          if (incomingTs > 0 && prevTs > 0 && incomingTs < prevTs) {
            return;
          }

          room.state = mergeIncomingRoomState(room.state, incoming);
          room.updatedAt = Date.now();

          const isSlimRaffling = Boolean(incoming?._slim && incoming?.phase === 'raffling');
          const syncMsg = JSON.stringify({
            type: 'state:sync',
            roomCode,
            state: isSlimRaffling ? incoming : room.state,
          });

          room.clients.forEach((client) => {
            if (client.ws !== ws && client.ws.readyState === WebSocket.OPEN) {
              if (isSlimRaffling && client.ws.bufferedAmount > 32768) return;
              client.ws.send(syncMsg);
            }
          });
        } else if (msg.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong' }));
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      room.clients.delete(clientEntry);
      broadcastPresence(roomCode);
    });

    ws.on('error', () => {
      room.clients.delete(clientEntry);
      broadcastPresence(roomCode);
    });
  });

  // Dedicated ultra-compatible Smart TV page (Samsung Tizen, LG WebOS, legacy browsers)
  app.get('/tv/:roomCode', (req, res) => {
    const code = normalizeRoomCode(req.params.roomCode);
    if (!code) {
      res.redirect('/');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(renderSmartTvHtml(code));
  });

  // Auto-serve Smart TV HTML when opening ?pantalla=CODE on Smart TVs or older Chromium
  app.get('/', (req, res, next) => {
    const rawRoom = typeof req.query.pantalla === 'string' ? req.query.pantalla : '';
    const code = normalizeRoomCode(rawRoom);
    const ua = String(req.headers['user-agent'] || '');
    if (code && (req.query.tv === '1' || isSmartTvOrLegacyBrowser(ua))) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(renderSmartTvHtml(code));
      return;
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    console.log(`SQLite database: ${getDbPath()}`);
  });

  const shutdown = () => {
    console.log('Shutting down server gracefully...');
    wss.close();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
