/**
 * The online service, as this browser has it. It is there on the live site and its previews. On a
 * developer's machine, and for a page driven by a program, there is none and every call does
 * nothing, unless a test names one first (`window.__vsOnline = 'http://localhost:…'`).
 */
import { OnlineService } from './client';

const SERVICE = 'https://onuessrzmrucbfpowety.supabase.co/functions/v1/api';
const LIVE = /^velocity-shift(-[a-z0-9-]+)?\.vercel\.app$/;

function service(): string | null {
  if (typeof window === 'undefined') return null;
  const named: unknown = (window as any).__vsOnline;
  if (typeof named === 'string') return named;
  return LIVE.test(location.hostname) && !navigator.webdriver ? SERVICE : null;
}

function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function device() {
  if (typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) return 'desktop';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
}

const nav: any = typeof navigator === 'undefined' ? {} : navigator;

export const online = new OnlineService({
  url: service(),
  fetch: (url, init) => fetch(url, init),
  beacon: (url, body) => navigator.sendBeacon(url, body),
  storage: storage(),
  now: () => Date.now(),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  random: (n) => crypto.getRandomValues(new Uint8Array(n)),
  online: () => nav.onLine !== false,
  untracked: nav.globalPrivacyControl === true || nav.doNotTrack === '1',
  device: device(),
});
