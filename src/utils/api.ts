import type { Customization, RaffleSession } from '../types';

export interface AppStateResponse {
  sessions: RaffleSession[];
  activeSessionId: string | null;
  customization: Customization | null;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Error HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function fetchAppState(): Promise<AppStateResponse> {
  return apiFetch<AppStateResponse>('/api/state', { method: 'GET' });
}

export async function createOrSaveSessionApi(session: RaffleSession): Promise<RaffleSession> {
  const data = await apiFetch<{ session: RaffleSession }>('/api/sessions', {
    method: 'POST',
    body: JSON.stringify(session),
  });
  return data.session;
}

export async function updateSessionApi(id: string, payload: Partial<RaffleSession>): Promise<RaffleSession> {
  const data = await apiFetch<{ session: RaffleSession }>(`/api/sessions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.session;
}

export async function deleteSessionApi(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function saveActiveSessionIdApi(activeSessionId: string | null): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/settings/active-session', {
    method: 'PUT',
    body: JSON.stringify({ activeSessionId }),
  });
}

export async function saveCustomizationApi(customization: Customization): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/settings/customization', {
    method: 'PUT',
    body: JSON.stringify({ customization }),
  });
}

export async function resetAllDataApi(): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/settings/reset', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
