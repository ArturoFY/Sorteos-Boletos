import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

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
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  app.use(express.json({ limit: '5mb' }));

  // REST fallback endpoints for screen sharing state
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

  app.post('/api/screen/:roomCode', (req, res) => {
    const code = normalizeRoomCode(req.params.roomCode);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const room = getOrCreateRoom(code);
    room.state = req.body?.state ?? req.body;
    room.updatedAt = Date.now();

    const payload = JSON.stringify({
      type: 'state:sync',
      roomCode: code,
      state: room.state,
    });

    let viewerCount = 0;
    room.clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        if (client.role === 'viewer') viewerCount++;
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

    // Send initial state if available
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
        if (msg.type === 'state:update' && msg.state) {
          room.state = msg.state;
          room.updatedAt = Date.now();

          const syncMsg = JSON.stringify({
            type: 'state:sync',
            roomCode,
            state: room.state,
          });

          room.clients.forEach((client) => {
            if (client.ws !== ws && client.ws.readyState === WebSocket.OPEN) {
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

  if (process.env.NODE_ENV !== 'production') {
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
  });
}

startServer();
