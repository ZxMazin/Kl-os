import { Fragment, type ReactNode } from 'react';
import type { RuleBlock } from '../lib/types';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

/** Mise en forme légère : **gras**, *italique*, ~~barré~~. */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('~~')) out.push(<del key={k++}>{t.slice(2, -2)}</del>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}

/** Partie allemande d'un exemple « Deutsch — français » (sans la mise en forme). */
export function germanPart(line: string): string {
  return line.split(/\s[—–]\s/)[0].replace(/\*\*|~~|\*/g, '').replace(/\([^)]*\)/g, '').trim();
}

export function RuleSheet({ blocks, speak }: { blocks: RuleBlock[]; speak?: (text: string) => void }) {
  return (
    <div className="rule">
      {blocks.map((b, i) => {
        if ('h' in b) return <h3 key={i}>{b.h}</h3>;
        if ('p' in b) return <p key={i}><Rich text={b.p} /></p>;
        if ('tip' in b) return <div key={i} className="tip"><Rich text={b.tip} /></div>;
        if ('list' in b)
          return (
            <ul key={i}>
              {b.list.map((l, j) => <li key={j}><Rich text={l} /></li>)}
            </ul>
          );
        if ('ex' in b)
          return (
            <ul key={i} className="examples">
              {b.ex.map((l, j) => (
                <li key={j} className={speak ? 'speakable' : undefined}>
                  {speak && (
                    <button className="ex-speak" aria-label={t('Écouter', 'Anhören')} onClick={() => speak(germanPart(l))}><Icon name="speaker" size={16} /></button>
                  )}
                  <span><Rich text={l} /></span>
                </li>
              ))}
            </ul>
          );
        if ('table' in b)
          return (
            <div key={i} className="table-wrap">
              <table>
                <thead>
                  <tr>{b.table.head.map((h, j) => <th key={j}><Rich text={h} /></th>)}</tr>
                </thead>
                <tbody>
                  {b.table.rows.map((r, j) => (
                    <tr key={j}>{r.map((c, k) => <td key={k}><Rich text={c} /></td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        return null;
      })}
    </div>
  );
}
