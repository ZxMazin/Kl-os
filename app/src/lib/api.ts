// Client de l'API PHP (dossier api/ sur Hostinger).
export interface User {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  role: 'user' | 'admin';
  avatar: string;
  createdAt: number;
}

const BASE = './api/index.php?r=';
const AUTH_KEY = 'kleos-auth';

export class ApiError extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

export interface AuthState {
  token: string;
  user: User;
}

export function loadAuth(): AuthState | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthState) : null;
  } catch {
    return null;
  }
}
export function saveAuth(a: AuthState | null) {
  try {
    if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export async function api<T = any>(route: string, opts: { method?: string; body?: unknown; query?: Record<string, string> } = {}): Promise<T> {
  const auth = loadAuth();
  const q = opts.query ? '&' + new URLSearchParams(opts.query).toString() : '';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    headers.Authorization = `Bearer ${auth.token}`;
    headers['X-Kleos-Token'] = auth.token;
  }
  let res: Response;
  try {
    res = await fetch(BASE + route + q, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Serveur injoignable. Vérifie ta connexion.');
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Réponse non JSON : l'API n'est pas installée (ex. serveur de développement sans PHP)
    throw new ApiError(res.status || 503, 'Le serveur de comptes n’est pas disponible ici.');
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'Erreur du serveur.');
  return data as T;
}

let healthCache: Promise<boolean> | null = null;
/** L'API est-elle installée et joignable ? (résultat mis en cache) */
export function apiAvailable(force = false): Promise<boolean> {
  if (!healthCache || force)
    healthCache = api<{ ok: boolean }>('health')
      .then((r) => !!r.ok)
      .catch(() => false);
  return healthCache;
}
