import { useEffect, useState } from 'react';
import { api, loadAuth, saveAuth, type AuthState, type User } from './api';
import { switchDatabase } from './db';
import { dbSuffix } from './subject';

type L = (a: AuthState | null) => void;
const listeners = new Set<L>();
let state: AuthState | null = loadAuth();

export const dbNameFor = (a: AuthState | null) => (a ? `kleos-u${a.user.id}` : 'kleos') + dbSuffix();
// la base locale correspond au compte connecté dès le démarrage
switchDatabase(dbNameFor(state));

function set(a: AuthState | null) {
  state = a;
  saveAuth(a);
  switchDatabase(dbNameFor(a));
  listeners.forEach((l) => l(a));
}

export function getAuth() {
  return state;
}

export function useAuth(): AuthState | null {
  const [a, setA] = useState(state);
  useEffect(() => {
    listeners.add(setA);
    return () => void listeners.delete(setA);
  }, []);
  return a;
}

// ---------- Double authentification : appareils de confiance ----------
const DEVICES_KEY = 'kleos-devices';
function deviceTokens(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DEVICES_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(-10) : [];
  } catch {
    return [];
  }
}
function rememberDevice(t: string) {
  try {
    localStorage.setItem(DEVICES_KEY, JSON.stringify([...deviceTokens().filter((x) => x !== t), t].slice(-10)));
  } catch {
    /* stockage indisponible : le code sera redemandé */
  }
}

/** Étape 2 en attente : le mot de passe est bon, un code a été envoyé par e-mail. */
export interface TwoFactorChallenge {
  ticket: string;
  email: string;
}

/** Connexion : renvoie l'utilisateur, ou un défi « code par e-mail » si l'appareil est nouveau. */
export async function login(username: string, password: string): Promise<User | TwoFactorChallenge> {
  const r = await api<{ token?: string; user?: User; twoFactor?: boolean; ticket?: string; email?: string }>('auth/login', {
    method: 'POST',
    body: { username, password, devices: deviceTokens() },
  });
  if (r.twoFactor) return { ticket: r.ticket!, email: r.email ?? '' };
  set({ token: r.token!, user: r.user! });
  return r.user!;
}

export async function verifyLogin(ticket: string, code: string, remember: boolean) {
  const r = await api<{ token: string; user: User; device?: string }>('auth/login-verify', { method: 'POST', body: { ticket, code, remember } });
  if (r.device) rememberDevice(r.device);
  set({ token: r.token, user: r.user });
  return r.user;
}

export async function resendLoginCode(ticket: string) {
  return api<TwoFactorChallenge>('auth/login-resend', { method: 'POST', body: { ticket } });
}

export async function setTwoFactor(enabled: boolean, password?: string) {
  const r = await api<{ user: User }>('me/two-factor', { method: 'POST', body: { enabled, password } });
  if (state) set({ ...state, user: r.user });
  return r.user;
}

export async function register(p: { username: string; password: string; displayName: string; email?: string; invite?: string }) {
  const r = await api<{ token: string; user: User; firstAdmin: boolean; mailError?: string | null }>('auth/register', { method: 'POST', body: p });
  set({ token: r.token, user: r.user });
  return r;
}

export async function logout() {
  try {
    await api('auth/logout', { method: 'POST' });
  } catch {
    /* hors ligne : on déconnecte localement */
  }
  set(null);
}

/** Rafraîchit le profil ; déconnecte si le jeton n'est plus valide. */
export async function refreshMe() {
  if (!state) return;
  try {
    const r = await api<{ user: User }>('me');
    set({ ...state, user: r.user });
  } catch (e: any) {
    if (e?.status === 401 || e?.status === 403) set(null);
  }
}

export async function updateMe(body: Record<string, string>) {
  const r = await api<{ user: User }>('me', { method: 'PUT', body });
  if (state) set({ ...state, user: r.user });
  return r.user;
}

/** Quitter le mode invité sans compte : rien à faire, la base « kleos » est utilisée. */
export const GUEST_KEY = 'kleos-guest-ok';
export function guestAccepted(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return true;
  }
}
export function acceptGuest() {
  try {
    localStorage.setItem(GUEST_KEY, '1');
  } catch {
    /* */
  }
}

// ---------- Vérification de l'e-mail ----------
export async function verifyEmail(code: string) {
  const r = await api<{ user: User }>('auth/verify', { method: 'POST', body: { code } });
  if (state) set({ ...state, user: r.user });
  return r.user;
}
export async function resendCode() {
  await api('auth/resend', { method: 'POST' });
}

// ---------- Mot de passe oublié ----------
export async function forgotPassword(username: string) {
  await api('auth/forgot', { method: 'POST', body: { username } });
}
export async function resetPassword(username: string, code: string, password: string) {
  const r = await api<{ token: string; user: User }>('auth/reset', { method: 'POST', body: { username, code, password } });
  set({ token: r.token, user: r.user });
  return r.user;
}
