export type UserRole = 'superadmin' | 'admin' | 'operator';

export interface AuthUser {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
  activeTenantId: string;
  tenantName: string;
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
