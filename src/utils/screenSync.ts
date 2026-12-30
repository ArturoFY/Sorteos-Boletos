import { LiveScreenState } from '../types';

const STORAGE_ROOM_CODE_KEY = 'vidacplus_screen_room_code';
const STORAGE_LATEST_STATE_PREFIX = 'vidacplus_screen_state_';
const CHANNEL_NAME = 'vidacplus_live_screen_channel';

type WireScreenState = LiveScreenState & { _slim?: boolean };

/**
 * Strips heavy base64 images & winners list during fast 'raffling' ticks
 * so each frame is < 600 bytes instead of 200-500 KB, eliminating TV queue lag.
 */
function toSlimRafflingState(state: LiveScreenState): WireScreenState {
  return {
    ...state,
    _slim: true,
    selectedPrize: state.selectedPrize
      ? {
          id: state.selectedPrize.id,
          name: state.selectedPrize.name,
          remaining: state.selectedPrize.remaining,
          total: state.selectedPrize.total,
        }
      : null,
    latestWinner: null,
    recentWinners: [],
    customization: {
      ...state.customization,
      logoUrl: null,
    },
  };
}

/**
 * Merges a slim 'raffling' tick with the last received full state so logo,
 * prize image, and recent winners stay intact without re-sending them on every tick.
 */
export function mergeScreenState(
  prev: LiveScreenState | null,
  incoming: WireScreenState
): LiveScreenState {
  if (!incoming._slim || !prev) {
    const clean = { ...incoming };
    delete clean._slim;
    return clean;
  }

  return {
    ...prev,
    ...incoming,
    _slim: undefined,
    selectedPrize: incoming.selectedPrize
      ? {
          ...incoming.selectedPrize,
          imageUrl:
            incoming.selectedPrize.imageUrl !== undefined
              ? incoming.selectedPrize.imageUrl
              : prev.selectedPrize?.id === incoming.selectedPrize.id
              ? prev.selectedPrize.imageUrl ?? null
              : null,
        }
      : prev.selectedPrize,
    recentWinners:
      incoming.recentWinners && incoming.recentWinners.length > 0
        ? incoming.recentWinners
        : prev.recentWinners,
    customization: {
      ...prev.customization,
      ...incoming.customization,
      logoUrl: incoming.customization?.logoUrl ?? prev.customization?.logoUrl ?? null,
    },
  } as LiveScreenState;
}

export function getOrCreateRoomCode(): string {
  try {
    const existing = localStorage.getItem(STORAGE_ROOM_CODE_KEY);
    if (existing && /^[A-Z0-9]{4,12}$/.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage errors
  }
  return regenerateRoomCode();
}

export function regenerateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = new Uint8Array(6);
  window.crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  try {
    localStorage.setItem(STORAGE_ROOM_CODE_KEY, code);
  } catch {
    // Ignore storage errors
  }
  return code;
}

export function getShareScreenUrl(roomCode: string): string {
  const cleanCode = roomCode.trim().toUpperCase();
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('pantalla', cleanCode);
  return url.toString();
}

export class ScreenSyncHost {
  private roomCode: string;
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private isDestroyed = false;
  private latestState: LiveScreenState | null = null;
  private lastMonotonicTs = 0;

  // Throttling & single-flight HTTP fallback to prevent lag/backlog on TVs
  private lastRafflingNetSendAt = 0;
  private pendingRafflingTimer: number | null = null;
  private pendingRafflingState: LiveScreenState | null = null;
  private httpInFlight = false;
  private pendingHttpState: WireScreenState | null = null;

  private onViewerCountChange?: (count: number) => void;
  private onConnectionChange?: (connected: boolean) => void;

  constructor(
    roomCode: string,
    options?: {
      onViewerCountChange?: (count: number) => void;
      onConnectionChange?: (connected: boolean) => void;
    }
  ) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.onViewerCountChange = options?.onViewerCountChange;
    this.onConnectionChange = options?.onConnectionChange;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          const data = event.data;
          if (data?.type === 'viewer:request_state' && data?.roomCode === this.roomCode && this.latestState) {
            this.channel?.postMessage({
              type: 'state:sync',
              roomCode: this.roomCode,
              state: this.latestState,
            });
          }
        };
      } catch {
        // Ignore if BroadcastChannel is unavailable
      }
    }

    this.connectWebSocket();
  }

  private connectWebSocket() {
    if (this.isDestroyed) return;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws-screen?room=${encodeURIComponent(this.roomCode)}&role=host`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.isDestroyed) {
          ws.close();
          return;
        }
        this.onConnectionChange?.(true);
        if (this.latestState) {
          ws.send(
            JSON.stringify({
              type: 'state:update',
              roomCode: this.roomCode,
              state: this.latestState,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'presence:count' && typeof msg.viewerCount === 'number') {
            this.onViewerCountChange?.(msg.viewerCount);
          }
        } catch {
          // Ignore parse errors
        }
      };

      ws.onclose = () => {
        this.onConnectionChange?.(false);
        if (!this.isDestroyed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      if (!this.isDestroyed) {
        this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 3000);
      }
    }
  }

  public setRoomCode(newCode: string) {
    const clean = newCode.trim().toUpperCase();
    if (clean === this.roomCode) return;
    this.roomCode = clean;
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.connectWebSocket();
    if (this.latestState) {
      this.publishState({ ...this.latestState, roomCode: clean });
    }
  }

  private flushHttpPost(wireState: WireScreenState) {
    if (this.isDestroyed) return;
    if (this.httpInFlight) {
      // Coalesce: keep ONLY the most recent state while a request is in flight
      this.pendingHttpState = wireState;
      return;
    }

    this.httpInFlight = true;
    fetch(`/api/screen/${encodeURIComponent(this.roomCode)}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: wireState }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.viewerCount === 'number') {
          this.onViewerCountChange?.(data.viewerCount);
        }
      })
      .catch(() => {
        // Ignore network errors
      })
      .finally(() => {
        this.httpInFlight = false;
        if (this.pendingHttpState && !this.isDestroyed) {
          const next = this.pendingHttpState;
          this.pendingHttpState = null;
          this.flushHttpPost(next);
        }
      });
  }

  private sendOverNetwork(state: LiveScreenState, isRafflingTick: boolean) {
    const wireState: WireScreenState = isRafflingTick ? toSlimRafflingState(state) : state;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      // Backpressure guard: drop intermediate raffling ticks if socket buffer is backed up
      if (isRafflingTick && this.ws.bufferedAmount > 32768) {
        return;
      }
      try {
        this.ws.send(
          JSON.stringify({
            type: 'state:update',
            roomCode: this.roomCode,
            state: wireState,
          })
        );
        return;
      } catch {
        // Fall through to single-flight HTTP POST
      }
    }

    this.flushHttpPost(wireState);
  }

  public publishState(rawState: LiveScreenState) {
    // Strictly monotonic timestamp guarantees viewers never apply stale frames out of order
    const now = Date.now();
    const monotonicTs = Math.max(now, this.lastMonotonicTs + 1);
    this.lastMonotonicTs = monotonicTs;
    const state: LiveScreenState = { ...rawState, updatedAt: monotonicTs };

    this.latestState = state;
    const isRaffling = state.phase === 'raffling';

    // 1. Same-origin instant sync via BroadcastChannel (0ms, no serialization lag)
    try {
      this.channel?.postMessage({
        type: 'state:sync',
        roomCode: this.roomCode,
        state: isRaffling ? toSlimRafflingState(state) : state,
      });
    } catch {
      // Ignore
    }

    // 2. Persist full state to localStorage ONLY on non-raffling phases (avoids 22x/sec sync disk writes)
    if (!isRaffling) {
      try {
        localStorage.setItem(`${STORAGE_LATEST_STATE_PREFIX}${this.roomCode}`, JSON.stringify(state));
      } catch {
        // Ignore quota errors
      }
    }

    // 3. Network sync (WebSocket or single-flight HTTP):
    //    - Critical phases (winner, al-agua, countdown, idle, manual-decision) fire IMMEDIATELY.
    //    - Fast 'raffling' ticks are throttled to ~7.5 FPS (every 130ms) with slim <600B payload.
    if (!isRaffling) {
      if (this.pendingRafflingTimer) {
        clearTimeout(this.pendingRafflingTimer);
        this.pendingRafflingTimer = null;
      }
      this.pendingRafflingState = null;
      this.sendOverNetwork(state, false);
      return;
    }

    const RAFFLING_THROTTLE_MS = 130;
    const elapsed = now - this.lastRafflingNetSendAt;
    if (elapsed >= RAFFLING_THROTTLE_MS) {
      this.lastRafflingNetSendAt = now;
      this.pendingRafflingState = null;
      if (this.pendingRafflingTimer) {
        clearTimeout(this.pendingRafflingTimer);
        this.pendingRafflingTimer = null;
      }
      this.sendOverNetwork(state, true);
    } else {
      this.pendingRafflingState = state;
      if (!this.pendingRafflingTimer) {
        this.pendingRafflingTimer = window.setTimeout(() => {
          this.pendingRafflingTimer = null;
          if (this.pendingRafflingState && !this.isDestroyed) {
            const toSend = this.pendingRafflingState;
            this.pendingRafflingState = null;
            this.lastRafflingNetSendAt = Date.now();
            this.sendOverNetwork(toSend, true);
          }
        }, RAFFLING_THROTTLE_MS - elapsed);
      }
    }
  }

  public destroy() {
    this.isDestroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.pendingRafflingTimer) {
      clearTimeout(this.pendingRafflingTimer);
    }
    this.pendingRafflingState = null;
    this.pendingHttpState = null;
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}

export class ScreenSyncViewer {
  private roomCode: string;
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private isDestroyed = false;
  private currentState: LiveScreenState | null = null;
  private lastAppliedTs = 0;
  private onStateUpdate: (state: LiveScreenState) => void;
  private onConnectionChange?: (connected: boolean) => void;
  private storageHandler: ((e: StorageEvent) => void) | null = null;

  constructor(
    roomCode: string,
    options: {
      onStateUpdate: (state: LiveScreenState) => void;
      onConnectionChange?: (connected: boolean) => void;
    }
  ) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.onStateUpdate = options.onStateUpdate;
    this.onConnectionChange = options.onConnectionChange;

    // 1. Load cached state immediately if on same browser
    try {
      const cached = localStorage.getItem(`${STORAGE_LATEST_STATE_PREFIX}${this.roomCode}`);
      if (cached) {
        const parsed = JSON.parse(cached) as WireScreenState;
        if (parsed && parsed.roomCode === this.roomCode) {
          this.applyIncoming(parsed);
        }
      }
    } catch {
      // Ignore
    }

    // 2. Listen to storage events for same-device multi-window sync
    this.storageHandler = (e: StorageEvent) => {
      if (e.key === `${STORAGE_LATEST_STATE_PREFIX}${this.roomCode}` && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as WireScreenState;
          if (parsed) {
            this.applyIncoming(parsed);
          }
        } catch {
          // Ignore
        }
      }
    };
    window.addEventListener('storage', this.storageHandler);

    // 3. BroadcastChannel for instant 0ms same-browser tab/projector sync
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          const data = event.data;
          if (data?.type === 'state:sync' && data?.roomCode === this.roomCode && data?.state) {
            this.applyIncoming(data.state);
            this.onConnectionChange?.(true);
          }
        };
        this.channel.postMessage({
          type: 'viewer:request_state',
          roomCode: this.roomCode,
        });
      } catch {
        // Ignore
      }
    }

    // 4. WebSocket connection for cross-device live sync
    this.connectWebSocket();

    // 5. Initial HTTP fetch + periodic fallback poll (ONLY when WS is not open)
    this.fetchStateHttp();
    this.pollTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.fetchStateHttp();
      }
    }, 1500);
  }

  private applyIncoming(incoming: WireScreenState) {
    const ts = Number(incoming.updatedAt) || 0;
    if (ts > 0 && ts < this.lastAppliedTs) {
      return;
    }
    if (ts > 0) {
      this.lastAppliedTs = ts;
    }
    const merged = mergeScreenState(this.currentState, incoming);
    this.currentState = merged;
    this.onStateUpdate(merged);
  }

  private fetchStateHttp() {
    if (this.isDestroyed) return;
    fetch(`/api/screen/${encodeURIComponent(this.roomCode)}?t=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.state) {
          this.applyIncoming(data.state);
          this.onConnectionChange?.(true);
        }
      })
      .catch(() => {
        // Ignore
      });
  }

  private connectWebSocket() {
    if (this.isDestroyed) return;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws-screen?room=${encodeURIComponent(this.roomCode)}&role=viewer`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.isDestroyed) {
          ws.close();
          return;
        }
        this.onConnectionChange?.(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'state:sync' && msg.state) {
            this.applyIncoming(msg.state);
            this.onConnectionChange?.(true);
          }
        } catch {
          // Ignore
        }
      };

      ws.onclose = () => {
        if (!this.isDestroyed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      if (!this.isDestroyed) {
        this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 2500);
      }
    }
  }

  public destroy() {
    this.isDestroyed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.storageHandler) {
      window.removeEventListener('storage', this.storageHandler);
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}
