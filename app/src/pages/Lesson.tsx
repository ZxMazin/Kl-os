import { useMemo, useState } from 'react';
import { go, type Store } from '../lib/hooks';
import { CURRICULUM, TOPIC_BY_ID, VOCAB_SETS } from '../lib/content';
import { DRILLS } from '../lib/drills';
import { IntroCard, PreTest, TheoryPager, VocabPreview } from '../components/Theory';
import { RuleSheet } from '../components/Rich';
import { speak, ttsAvailable } from '../lib/speech';
import {
  applySkip,
  bookQuizItems,
  completeLesson,
  deckSession,
  lessonById,
  lessonGrammarItems,
  scoreOf,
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
import { WritingPage } from './Write';
import { answerXp } from '../lib/xp';
import { t } from '../lib/i18n';

export interface Finish {
  (o: { score: number; xp: number; ms: number; passed?: boolean; detail?: string }): void;
}

function sessionXp(r: SessionResult) {
  return r.outcomes.reduce((n, o) => n + answerXp({ source: o.item.source, correct: o.outcome.correct } as any), 0);
}

export function LessonRunner({ id, store }: { id: string; store: Store }) {
  const lesson = lessonById(id);
  const [attempt, setAttempt] = useState(0);
  const [out, setOut] = useState<{ o: LessonOutcome; levelUp: Level | null } | null>(null);
  // théorie avant les exercices (sautée quand on réessaie la leçon)
  const [learn, setLearn] = useState(true);
  // prétest « Devine d'abord » : seulement la première fois qu'on ouvre une leçon de grammaire
  const [pre, setPre] = useState(() => lesson?.kind === 'grammar' && !store.lessons[lesson.id] && store.settings.pretest !== false);
  const close = () => go('/');

  const vocab = useMemo(
    () => (lesson?.kind === 'vocab' ? deckSession(lesson.deck!, store.cards, lesson.level, 10) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson?.id, attempt, store.loaded],
  );
  const items = useMemo(() => {
    if (!lesson) return [];
    switch (lesson.kind) {
      case 'grammar':
        return lessonGrammarItems(lesson.topic!, lesson.level!, store.lessons, 10);
      case 'vocab':
        return vocab?.items ?? [];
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
          setLearn(false);
          setAttempt((a) => a + 1);
        }}
      />
    );

  const key = `${lesson.id}-${attempt}`;
  const topic = lesson.kind === 'grammar' ? TOPIC_BY_ID.get(lesson.topic!) : lesson.kind === 'drill' ? TOPIC_BY_ID.get(DRILLS.find((d) => d.id === lesson.drill)?.topic ?? '') : undefined;
  const done = () => setLearn(false);

  // ---------- Prétest, puis théorie ----------
  if (learn && pre && attempt === 0) {
    const pool = items.filter((x) => !x.label && x.ex.type !== 'classify').slice(0, 2).map((x) => x.ex);
    if (pool.length)
      return (
        <LessonFrame onClose={close} key={`p-${key}`}>
          <PreTest items={pool} onDone={() => setPre(false)} />
        </LessonFrame>
      );
  }
  if (learn) {
    if (topic && (lesson.kind === 'grammar' || lesson.kind === 'drill'))
      return (
        <LessonFrame onClose={close} key={`t-${key}`}>
          <TheoryPager topic={topic} onDone={done} intro={lesson.kind === 'drill' ? t('Rappel de la règle avant le drill chronométré.', 'Kurze Wiederholung der Regel vor dem Zeit-Drill.') : undefined} />
        </LessonFrame>
      );
    if (lesson.kind === 'vocab' && vocab)
      return (
        <LessonFrame onClose={close} key={`t-${key}`}>
          <VocabPreview cards={vocab.cards} title={lesson.title} onDone={done} />
        </LessonFrame>
      );
    if (lesson.kind === 'set') {
      const set = VOCAB_SETS.find((x) => x.id === lesson.set);
      if (set)
        return (
          <LessonFrame onClose={close} key={`t-${key}`}>
            <IntroCard icon="puzzle" title={set.title} text={set.summary} onDone={done} />
          </LessonFrame>
        );
    }
    if (lesson.kind === 'checkpoint')
      return (
        <LessonFrame onClose={close} key={`t-${key}`}>
          <IntroCard icon="trophy" title={lesson.title} text={t('Un contrôle de 15 questions sur tout le niveau. Il faut 80 % pour valider le niveau. Pas de théorie ici : montre ce que tu sais !', 'Ein Test mit 15 Fragen zum ganzen Niveau. Du brauchst 80 %, um das Niveau abzuschliessen. Keine Theorie hier: Zeig, was du kannst!')} onDone={done} />
        </LessonFrame>
      );
  }
  const theoryNode = topic ? <RuleSheet blocks={topic.rule} speak={ttsAvailable() ? (x) => speak(x) : undefined} /> : undefined;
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
          theory={theoryNode}
          onFinish={(r) => finish({ score: scoreOf(r), xp: sessionXp(r), ms: r.ms })}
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
    case 'write':
      return (
        <LessonFrame onClose={close} key={key}>
          <WritingPage id={lesson.write!} onComplete={finish} />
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
        title={out.passed ? t(`Bienvenue au niveau ${level}`, `Willkommen auf Niveau ${level}`, `Welcome to level ${level}`) : t(`Test d’accès au niveau ${level}`, `Zugangstest für Niveau ${level}`, `Access test for level ${level}`)}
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
      lesson={{ title: t(`Test d’accès au niveau ${level} — 80 % pour passer`, `Zugangstest für Niveau ${level} — 80 % zum Bestehen`, `Access test for level ${level} — 80% to pass`), onClose: () => go('/') }}
      onFinish={async (r) => {
        const score = r.ok / r.total;
        const passed = score >= 0.8;
        if (passed) await applySkip(level);
        setOut({ score, xp: sessionXp(r) + (passed ? 50 : 0), ms: r.ms, passed, detail: passed ? t(`Toutes les leçons avant ${level} sont validées.`, `Alle Lektionen vor ${level} sind abgeschlossen.`, `All lessons before ${level} are complete.`) : undefined });
      }}
    />
  );
}
