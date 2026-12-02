import { useEffect, useState } from 'react';

// Installation de l'app (Chrome / Edge sur ordinateur et Android ; Safari : menu Partager)
let deferred: any = null;
const subs = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    subs.forEach((s) => s());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    subs.forEach((s) => s());
  });
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: window-controls-overlay)').matches || (navigator as any).standalone === true;
}
export function platform(): 'ios' | 'mac-safari' | 'other' {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return 'mac-safari';
  return 'other';
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return {
    canPrompt: !!deferred,
    installed: isStandalone(),
    platform: platform(),
    async prompt() {
      if (!deferred) return false;
      deferred.prompt();
      const r = await deferred.userChoice;
      deferred = null;
      force((x) => x + 1);
      return r?.outcome === 'accepted';
    },
  };
}
