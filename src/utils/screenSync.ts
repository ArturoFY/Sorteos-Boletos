import { LiveScreenState } from '../types';

const STORAGE_ROOM_CODE_KEY = 'vidacplus_screen_room_code';
const STORAGE_LATEST_STATE_PREFIX = 'vidacplus_screen_state_';
const CHANNEL_NAME = 'vidacplus_live_screen_channel';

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

  public publishState(state: LiveScreenState) {
    this.latestState = state;

    // 1. Same-origin instant sync via BroadcastChannel & localStorage
    try {
      this.channel?.postMessage({
        type: 'state:sync',
        roomCode: this.roomCode,
        state,
      });
    } catch {
      // Ignore
    }

    try {
      localStorage.setItem(`${STORAGE_LATEST_STATE_PREFIX}${this.roomCode}`, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }

    // 2. Multi-device real-time sync via WebSocket
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(
          JSON.stringify({
            type: 'state:update',
            roomCode: this.roomCode,
            state,
          })
        );
        return;
      } catch {
        // Fall through to HTTP POST
      }
    }

    // 3. HTTP POST fallback if WebSocket is still connecting
    fetch(`/api/screen/${encodeURIComponent(this.roomCode)}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.viewerCount === 'number') {
          this.onViewerCountChange?.(data.viewerCount);
        }
      })
      .catch(() => {
        // Ignore network errors
      });
  }

  public destroy() {
    this.isDestroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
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

export class ScreenSyncViewer {
  private roomCode: string;
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private isDestroyed = false;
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
        const parsed = JSON.parse(cached) as LiveScreenState;
        if (parsed && parsed.roomCode === this.roomCode) {
          this.onStateUpdate(parsed);
        }
      }
    } catch {
      // Ignore
    }

    // 2. Listen to storage events for same-device multi-window sync
    this.storageHandler = (e: StorageEvent) => {
      if (e.key === `${STORAGE_LATEST_STATE_PREFIX}${this.roomCode}` && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as LiveScreenState;
          if (parsed) {
            this.onStateUpdate(parsed);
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
            this.onStateUpdate(data.state);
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

    // 5. Initial HTTP fetch + periodic fallback poll
    this.fetchStateHttp();
    this.pollTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.fetchStateHttp();
      }
    }, 2000);
  }

  private fetchStateHttp() {
    if (this.isDestroyed) return;
    fetch(`/api/screen/${encodeURIComponent(this.roomCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.state) {
          this.onStateUpdate(data.state);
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
            this.onStateUpdate(msg.state);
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
