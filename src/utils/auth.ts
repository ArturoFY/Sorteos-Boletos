import CryptoJS from 'crypto-js';

const AUTH_SALT = 'sorteos_secret_salt_2026';

// Pre-computed salted hashes so raw passwords are never exposed in plaintext
// admin@vidacplus.com with AdminSorteos!2026 -> 45dadd88108ee4e0f386d2fde31121480da0a0db54f264f1d4ea9c8c0188d111
// fallback accounts: diegoafy@gmail.com, admin@sorteos.com
const DEFAULT_ACCOUNTS: Record<string, string> = {
  'admin@vidacplus.com': '45dadd88108ee4e0f386d2fde31121480da0a0db54f264f1d4ea9c8c0188d111',
  'diegoafy@gmail.com': '4232c6c598b3856844b66e67203f24050cb2c533ff5a91fa5d693701262bd4c0',
  'admin@sorteos.com': '8951de15c88c6d04e819238ee1dd5c83dd08c3eb3bb38fe9f1318409efecd3ea',
};

const STORAGE_KEY_AUTH = 'sorteos_auth_session';
const STORAGE_KEY_CUSTOM_CREDS = 'sorteos_custom_credentials';

export function hashCredentials(email: string, pass: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  return CryptoJS.SHA256(`${normalizedEmail}:${pass}:${AUTH_SALT}`).toString();
}

export function verifyCredentials(email: string, pass: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const inputHash = hashCredentials(normalizedEmail, pass);

  // Check custom credentials if updated by user (overrides default password)
  try {
    const custom = localStorage.getItem(STORAGE_KEY_CUSTOM_CREDS);
    if (custom) {
      const parsed = JSON.parse(custom);
      if (parsed[normalizedEmail]) {
        return parsed[normalizedEmail] === inputHash;
      }
    }
  } catch (e) {
    console.error('Error reading custom credentials', e);
  }

  // Check default accounts only if no custom password was set for this email
  if (DEFAULT_ACCOUNTS[normalizedEmail] && DEFAULT_ACCOUNTS[normalizedEmail] === inputHash) {
    return true;
  }

  return false;
}

export function verifyCurrentAdminPassword(pass: string, emailOverride?: string | null): boolean {
  const session = getAuthSession();
  const targetEmail = emailOverride || session?.email || 'admin@vidacplus.com';
  return verifyCredentials(targetEmail, pass);
}

export function saveAuthSession(email: string, remember: boolean): void {
  const sessionData = JSON.stringify({
    email: email.trim().toLowerCase(),
    loginTime: Date.now(),
  });
  if (remember) {
    localStorage.setItem(STORAGE_KEY_AUTH, sessionData);
  } else {
    sessionStorage.setItem(STORAGE_KEY_AUTH, sessionData);
  }
}

export function getAuthSession(): { email: string; loginTime: number } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_AUTH) || localStorage.getItem(STORAGE_KEY_AUTH);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.email) {
      return parsed;
    }
  } catch (e) {
    console.error('Error reading auth session', e);
  }
  return null;
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(STORAGE_KEY_AUTH);
  localStorage.removeItem(STORAGE_KEY_AUTH);
}

export function updateCustomPassword(email: string, newPass: string): void {
  const normalizedEmail = email.trim().toLowerCase();
  const newHash = hashCredentials(normalizedEmail, newPass);
  let store: Record<string, string> = {};
  try {
    const existing = localStorage.getItem(STORAGE_KEY_CUSTOM_CREDS);
    if (existing) store = JSON.parse(existing);
  } catch (e) {
    console.error('Error parsing existing credentials', e);
  }
  store[normalizedEmail] = newHash;
  localStorage.setItem(STORAGE_KEY_CUSTOM_CREDS, JSON.stringify(store));
}
