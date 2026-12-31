import type { Customization, Participant, RaffleSession } from '../types';
import type { Ticket } from '../types/ticket';
import type { AuthUser, OperatorPermissions, UserRole } from './auth';

export interface AppStateResponse {
  sessions: RaffleSession[];
  winnerSessions?: RaffleSession[];
  activeSessionId: string | null;
  customization: Customization | null;
  user?: AuthUser;
}

export interface ManagedUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  tenant_id: string;
  tenant_name?: string;
  active: number;
  ticket_range_start: number | null;
  ticket_range_end: number | null;
  permissions?: OperatorPermissions;
  created_at: string;
}

export interface ManagedTenant {
  id: string;
  name: string;
  slug: string;
  active: number;
  created_at: string;
  users_count: number;
  sessions_count: number;
  tickets_count: number;
}

export interface AuditLogItem {
  id: number;
  email: string;
  tenant_id: string | null;
  ip: string;
  success: number;
  reason: string;
  created_at: string;
}

export interface BackupItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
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

export async function syncSessionTicketsApi(
  id: string
): Promise<{ session: RaffleSession; addedCount: number }> {
  return apiFetch<{ session: RaffleSession; addedCount: number }>(
    `/api/sessions/${encodeURIComponent(id)}/sync-tickets`,
    { method: 'POST' }
  );
}

export async function updateWinnerStatusApi(
  sessionId: string,
  winnerIndex: number,
  payload: { whatsappSent?: boolean; claimed?: boolean }
): Promise<{ winner: any; winners: any[] }> {
  return apiFetch(
    `/api/sessions/${encodeURIComponent(sessionId)}/winners/${winnerIndex}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

// --- Atomic Relational Tickets API ---
export async function emitTicketApi(
  sessionId: string,
  payload: {
    nombre: string;
    telefono: string;
    countryCode: string;
    status?: 'issued' | 'delivered';
    requestedNumber?: number;
  }
): Promise<{ ticket: Ticket; participant: Participant; nextNumber: number }> {
  return apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/tickets`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function emitBatchTicketsApi(
  sessionId: string,
  tickets: Array<{
    ticketNumber?: number;
    nombre: string;
    telefono?: string;
    countryCode?: string;
    status?: 'issued' | 'delivered';
    createdAt?: string;
    verificationCode?: string;
  }>
): Promise<{
  importedTickets: Ticket[];
  participants: Participant[];
  skippedDuplicates: number;
  nextNumber: number;
}> {
  return apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/tickets/batch`, {
    method: 'POST',
    body: JSON.stringify({ tickets }),
  });
}

export async function updateTicketStatusApi(
  sessionId: string,
  ticketId: string,
  status: 'issued' | 'delivered'
): Promise<void> {
  await apiFetch(
    `/api/sessions/${encodeURIComponent(sessionId)}/tickets/${encodeURIComponent(ticketId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export async function deleteTicketApi(sessionId: string, ticketId: string): Promise<void> {
  await apiFetch(
    `/api/sessions/${encodeURIComponent(sessionId)}/tickets/${encodeURIComponent(ticketId)}`,
    { method: 'DELETE' }
  );
}

export async function clearSessionTicketsApi(sessionId: string): Promise<void> {
  await apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/tickets`, {
    method: 'DELETE',
  });
}

// --- Tenant Settings ---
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

// --- Team, Audit, Backups & SaaS Tenants ---
export async function fetchUsersApi(): Promise<ManagedUser[]> {
  const data = await apiFetch<{ users: ManagedUser[] }>('/api/admin/users');
  return data.users;
}

export async function createUserApi(payload: {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  ticketRangeStart?: number | null;
  ticketRangeEnd?: number | null;
  permissions?: OperatorPermissions;
}): Promise<ManagedUser> {
  const data = await apiFetch<{ user: ManagedUser }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function updateUserApi(
  id: number,
  payload: {
    active?: boolean;
    role?: UserRole;
    name?: string;
    newPassword?: string;
    ticketRangeStart?: number | null;
    ticketRangeEnd?: number | null;
    permissions?: OperatorPermissions;
  }
): Promise<void> {
  await apiFetch(`/api/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteUserApi(id: number): Promise<void> {
  await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
}

export async function fetchAuditLogsApi(): Promise<AuditLogItem[]> {
  const data = await apiFetch<{ logs: AuditLogItem[] }>('/api/admin/audit-logs');
  return data.logs;
}

export async function fetchBackupsApi(): Promise<BackupItem[]> {
  const data = await apiFetch<{ backups: BackupItem[] }>('/api/admin/backups');
  return data.backups;
}

export async function runBackupApi(): Promise<{ backup: BackupItem; backups: BackupItem[] }> {
  return apiFetch('/api/admin/backups/run', { method: 'POST', body: JSON.stringify({}) });
}

export async function fetchTenantsApi(): Promise<ManagedTenant[]> {
  const data = await apiFetch<{ tenants: ManagedTenant[] }>('/api/admin/tenants');
  return data.tenants;
}

export async function createTenantApi(payload: {
  name: string;
  adminEmail?: string;
  adminPassword?: string;
}): Promise<ManagedTenant> {
  const data = await apiFetch<{ tenant: ManagedTenant }>('/api/admin/tenants', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.tenant;
}

export async function updateTenantApi(
  id: string,
  payload: { name?: string; active?: boolean }
): Promise<void> {
  await apiFetch(`/api/admin/tenants/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function switchTenantApi(tenantId: string): Promise<{ ok: boolean; tenant: { id: string; name: string } }> {
  return apiFetch('/api/admin/switch-tenant', {
    method: 'POST',
    body: JSON.stringify({ tenantId }),
  });
}
