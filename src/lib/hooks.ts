import { useCallback, useEffect, useState } from 'react';
import type { AnswerLog, DayStat, ErrorEntry, Settings, SrsState, TestResult, TierProgress, VocabCard } from './types';
import { DEFAULT_SETTINGS } from './types';
import {
  addStudySeconds,
  allAnswers,
  allDays,
  allErrors,
  allSrs,
  allTests,
  allTiers,
  customCards,
  getSettings,
  onDataChange,
} from './db';

// ---------- Routeur minimal par hash (#/grammaire/praesens) ----------
export function useRoute(): string[] {
  const read = () =>
    decodeURIComponent(window.location.hash.replace(/^#\/?/, ''))
      .split('?')[0]
      .split('/')
      .filter(Boolean);
  const [r, setR] = useState(read);
  useEffect(() => {
    const on = () => {
      setR(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
export function go(path: string) {
  window.location.hash = path.startsWith('#') ? path : `#${path}`;
}

// ---------- Données de l'élève ----------
export interface Store {
  loaded: boolean;
  answers: AnswerLog[];
  tiers: TierProgress[];
  errors: ErrorEntry[];
  srs: SrsState[];
  cards: VocabCard[];
  tests: TestResult[];
  days: DayStat[];
  settings: Settings;
}
const EMPTY: Store = {
  loaded: false,
  answers: [],
  tiers: [],
  errors: [],
  srs: [],
  cards: [],
  tests: [],
  days: [],
  settings: DEFAULT_SETTINGS,
};

export function useStore(): Store {
  const [s, setS] = useState<Store>(EMPTY);
  const load = useCallback(async () => {
    const [answers, tiers, errors, srs, cards, tests, days, settings] = await Promise.all([
      allAnswers(),
      allTiers(),
      allErrors(),
      allSrs(),
      customCards(),
      allTests(),
      allDays(),
      getSettings(),
    ]);
    setS({ loaded: true, answers, tiers, errors, srs, cards, tests, days, settings });
  }, []);
  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout> | undefined;
    // on regroupe les rafraîchissements rapprochés
    const off = onDataChange(() => {
      clearTimeout(t);
      t = setTimeout(load, 150);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, [load]);
  return s;
}

// ---------- Temps d'étude : compte le temps actif (onglet visible + interaction récente) ----------
export function useStudyTimer() {
  useEffect(() => {
    let last = Date.now();
    const mark = () => (last = Date.now());
    const evs = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const TICK = 15;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - last < 90_000) addStudySeconds(TICK);
    }, TICK * 1000);
    return () => {
      clearInterval(id);
      evs.forEach((e) => window.removeEventListener(e, mark));
    };
  }, []);
}
