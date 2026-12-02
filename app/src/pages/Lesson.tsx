import { useMemo, useState } from 'react';
import { go, type Store } from '../lib/hooks';
import { CURRICULUM } from '../lib/content';
import {
  applySkip,
  bookQuizItems,
  completeLesson,
  deckItems,
  grammarItems,
  lessonById,
  sectionTestItems,
  setItems,
} from '../lib/lessons';
import { sectionsBefore } from '../lib/path';
import type { Level } from '../lib/types';
import { Session, type SessionResult } from '../components/Session';
import { LessonFrame, ResultScreen, type LessonOutcome } from '../components/LessonFrame';
import { DrillRun, NotFound } from './Grammar';
import { GamePlay } from './Games';
import { DiscussLesson, PronLesson } from './Oral';
import { BookPage } from './Book';
import { answerXp } from '../lib/xp';

export interface Finish {
  (o: { score: number; xp: number; ms: number; passed?: boolean; detail?: string }): void;
}

function sessionXp(r: SessionResult) {
  return r.outcomes.reduce((t, o) => t + answerXp({ source: o.item.source, correct: o.outcome.correct } as any), 0);
}

export function LessonRunner({ id, store }: { id: string; store: Store }) {
  const lesson = lessonById(id);
  const [attempt, setAttempt] = useState(0);
  const [out, setOut] = useState<{ o: LessonOutcome; levelUp: Level | null } | null>(null);
  const close = () => go('/');

  const items = useMemo(() => {
    if (!lesson) return [];
    switch (lesson.kind) {
      case 'grammar':
        return grammarItems(lesson.topic!, lesson.level!, 10);
      case 'vocab':
        return deckItems(lesson.deck!, store.cards, lesson.level, 10);
      case 'set':
        return setItems(lesson.set!, 10);
      case 'bookquiz':
        return bookQuizItems(lesson.book!);
      case 'checkpoint': {
        const s = CURRICULUM.find((x) => x.id === lesson.section);
        return s ? sectionTestItems([s], store.cards, 15) : [];
      }
      default:
        return [];
    }
    // nouveau tirage à chaque tentative
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson?.id, attempt, store.loaded]);

  if (!lesson) return <NotFound />;
  if (!store.loaded) return null;

  const finish: Finish = async ({ score, xp, ms, passed, detail }) => {
    const c = await completeLesson(lesson, score, passed);
    setOut({ o: { score, xp: xp + c.bonus, ms, passed: c.passed, detail }, levelUp: c.levelUp });
  };

  if (out)
    return (
      <ResultScreen
        o={out.o}
        title={lesson.title}
        levelUp={out.levelUp}
        onContinue={close}
        onRetry={() => {
          setOut(null);
          setAttempt((a) => a + 1);
        }}
      />
    );

  const key = `${lesson.id}-${attempt}`;
  switch (lesson.kind) {
    case 'grammar':
    case 'vocab':
    case 'set':
    case 'bookquiz':
    case 'checkpoint':
      return (
        <Session
          key={key}
          items={items}
          lesson={{ title: lesson.title, onClose: close }}
          onFinish={(r) => finish({ score: r.ok / r.total, xp: sessionXp(r), ms: r.ms })}
        />
      );
    case 'drill':
      return (
        <LessonFrame onClose={close} key={key}>
          <DrillRun id={lesson.drill!} seconds={store.settings.drillSeconds} embedded onComplete={finish} />
        </LessonFrame>
      );
    case 'game':
      return (
        <LessonFrame onClose={close} key={key}>
          <GamePlay id={lesson.game!} store={store} onComplete={finish} />
        </LessonFrame>
      );
    case 'speak':
      return (
        <LessonFrame onClose={close} key={key}>
          <PronLesson id={lesson.speak!} onComplete={finish} />
        </LessonFrame>
      );
    case 'discuss':
      return (
        <LessonFrame onClose={close} key={key}>
          <DiscussLesson id={lesson.scenario!} onComplete={finish} />
        </LessonFrame>
      );
    case 'book':
      return (
        <LessonFrame onClose={close} key={key}>
          <BookPage id={lesson.book!} onComplete={finish} />
        </LessonFrame>
      );
  }
  return <NotFound />;
}

/** Test pour sauter directement à un niveau. */
export function JumpTest({ level, store }: { level: Level; store: Store }) {
  const [attempt, setAttempt] = useState(0);
  const [out, setOut] = useState<LessonOutcome | null>(null);
  const items = useMemo(
    () => sectionTestItems(sectionsBefore(level), store.cards, 20),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, attempt, store.loaded],
  );
  if (!store.loaded) return null;
  if (out)
    return (
      <ResultScreen
        o={out}
        title={out.passed ? `Bienvenue au niveau ${level}` : `Test d’accès au niveau ${level}`}
        onContinue={() => go('/')}
        onRetry={() => {
          setOut(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  return (
    <Session
      key={attempt}
      items={items}
      lesson={{ title: `Test d’accès au niveau ${level} — 80 % pour passer`, onClose: () => go('/') }}
      onFinish={async (r) => {
        const score = r.ok / r.total;
        const passed = score >= 0.8;
        if (passed) await applySkip(level);
        setOut({ score, xp: sessionXp(r) + (passed ? 50 : 0), ms: r.ms, passed, detail: passed ? `Toutes les leçons avant ${level} sont validées.` : undefined });
      }}
    />
  );
}
