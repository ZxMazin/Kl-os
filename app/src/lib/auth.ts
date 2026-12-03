import { useEffect, useState } from 'react';
import { api, loadAuth, saveAuth, type AuthState, type User } from './api';
import { switchDatabase } from './db';

type L = (a: AuthState | null) => void;
const listeners = new Set<L>();
let state: AuthState | null = loadAuth();

export const dbNameFor = (a: AuthState | null) => (a ? `kleos-u${a.user.id}` : 'kleos');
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

export async function login(username: string, password: string) {
  const r = await api<{ token: string; user: User }>('auth/login', { method: 'POST', body: { username, password } });
  set({ token: r.token, user: r.user });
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
