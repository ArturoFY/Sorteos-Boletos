export type UserRole = 'superadmin' | 'admin' | 'operator';

export interface AuthUser {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
  activeTenantId: string;
  tenantName: string;
  ticketRangeStart?: number | null;
  ticketRangeEnd?: number | null;
}

export interface AuthSession {
  authenticated: boolean;
  email: string | null;
  user: AuthUser | null;
}

export async function fetchAuthSession(): Promise<AuthSession> {
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return { authenticated: false, email: null, user: null };
    const data = await res.json();
    return {
      authenticated: Boolean(data?.authenticated),
      email: data?.email ?? null,
      user: data?.user ?? null,
    };
  } catch {
    return { authenticated: false, email: null, user: null };
  }
}

const REMEMBERED_LOGIN_KEY = 'sorteoflow_remembered_login';

export interface RememberedCredentials {
  email: string;
  password: string;
  remember: boolean;
}

export function getRememberedCredentials(): RememberedCredentials | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_LOGIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.email === 'string' && typeof parsed.password === 'string') {
      return {
        email: parsed.email,
        password: parsed.password,
        remember: true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRememberedCredentials(email: string, password: string): void {
  try {
    localStorage.setItem(
      REMEMBERED_LOGIN_KEY,
      JSON.stringify({ email: email.trim(), password, remember: true })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRememberedCredentials(): void {
  try {
    localStorage.removeItem(REMEMBERED_LOGIN_KEY);
  } catch {
    // Ignore
  }
}

export async function loginWithCredentials(
  email: string,
  password: string,
  remember: boolean
): Promise<{ ok: boolean; email?: string; user?: AuthUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, remember }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Credenciales inválidas.' };
    }
    if (remember) {
      saveRememberedCredentials(email, password);
    } else {
      clearRememberedCredentials();
    }
    return { ok: true, email: data.email, user: data.user };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor.' };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function verifyCurrentAdminPassword(password: string): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/verify-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.valid);
  } catch {
    return false;
  }
}

export async function updateCustomPassword(
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || 'No se pudo actualizar la contraseña.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Error de conexión al actualizar la contraseña.' };
  }
}
