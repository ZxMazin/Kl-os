// Client de l'API PHP (dossier api/ sur Hostinger).
import { lang, t } from './i18n';
export interface User {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  role: 'user' | 'admin';
  avatar: string;
  createdAt: number;
  /** false tant que l'adresse e-mail n'est pas confirmée (si la vérification est active) */
  emailVerified?: boolean;
  /** double authentification par e-mail activée */
  twoFactor?: boolean;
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
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Kleos-Lang': lang() };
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
    throw new ApiError(0, t('Serveur injoignable. Vérifie ta connexion.', 'Server nicht erreichbar. Prüfe deine Verbindung.'));
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Réponse non JSON : délai dépassé chez l'hébergeur (page d'erreur 502/503/504…), ou API absente
    if (res.status >= 500 || res.status === 408)
      throw new ApiError(
        res.status,
        t(
          `Le serveur a coupé la demande (erreur ${res.status}) : elle a sans doute pris trop de temps. Réessaie dans un instant.`,
          `Der Server hat die Anfrage abgebrochen (Fehler ${res.status}): Sie hat wohl zu lange gedauert. Versuch es gleich nochmal.`,
          `The server cut the request off (error ${res.status}): it probably took too long. Try again in a moment.`,
        ),
      );
    throw new ApiError(res.status || 503, t('Le serveur de comptes n’est pas disponible ici.', 'Der Kontoserver ist hier nicht verfügbar.'));
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? t('Erreur du serveur.', 'Serverfehler.'));
  return data as T;
}

export interface ApiInfo {
  up: boolean;
  /** inscription avec vérification de l'adresse e-mail */
  emailVerification: boolean;
  /** envoi d'e-mails configuré (mot de passe oublié) */
  mail: boolean;
}
let healthCache: Promise<ApiInfo> | null = null;
/** L'API est-elle installée et joignable ? Quelles options sont actives ? (mis en cache) */
export function apiInfo(force = false): Promise<ApiInfo> {
  if (!healthCache || force)
    healthCache = api<{ ok: boolean; emailVerification?: boolean; mail?: boolean }>('health')
      .then((r) => ({ up: !!r.ok, emailVerification: !!r.emailVerification, mail: !!r.mail }))
      .catch(() => ({ up: false, emailVerification: false, mail: false }));
  return healthCache;
}
export function apiAvailable(force = false): Promise<boolean> {
  return apiInfo(force).then((i) => i.up);
}
