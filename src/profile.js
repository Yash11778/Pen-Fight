// Client side of player profiles: token kept in localStorage, small fetch helpers.
import { useEffect, useState } from 'react';

export const AVATAR_COLORS = ['#ff4d4d', '#2f7dff', '#22a35a', '#f0a020', '#8a5fbf', '#e0559b', '#16a3a3', '#5d6b7a'];
const KEY = 'penProfileToken';
let current = null;
const listeners = new Set();
const setCurrent = (p) => { current = p; listeners.forEach((f) => f(p)); };

export const token = () => localStorage.getItem(KEY);

async function call(method, path, data) {
  const headers = { 'Content-Type': 'application/json' };
  if (token()) headers.Authorization = 'Bearer ' + token();
  let res;
  try { res = await fetch(path, { method, headers, body: data ? JSON.stringify(data) : undefined }); }
  catch { throw new Error('No connection. Check your internet and try again.'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path === '/api/me') { localStorage.removeItem(KEY); setCurrent(null); }
    throw new Error(json.error || 'Something went wrong.');
  }
  return json;
}

export async function signIn(kind, fields) {
  const { token: t, profile } = await call('POST', '/api/' + kind, fields);
  localStorage.setItem(KEY, t);
  setCurrent(profile);
  return profile;
}
export async function signOut() {
  try { await call('POST', '/api/logout'); } catch {}
  localStorage.removeItem(KEY);
  setCurrent(null);
}
export async function refresh() {
  if (!token()) return setCurrent(null);
  try { setCurrent((await call('GET', '/api/me')).profile); } catch {}
}
export async function updateProfile(fields) { setCurrent((await call('PATCH', '/api/me', fields)).profile); }
export async function recordLocal(won) {
  if (!token()) return;
  try { setCurrent((await call('POST', '/api/local-result', { won })).profile); } catch {}
}
export const leaderboard = () => call('GET', '/api/leaderboard');

/** React hook: the signed-in profile (null for guests), kept in sync across the app. */
export function useProfile() {
  const [p, setP] = useState(current);
  useEffect(() => { listeners.add(setP); return () => listeners.delete(setP); }, []);
  return p;
}
refresh();
