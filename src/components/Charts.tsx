interface Pt {
  label: string;
  value: number | null; // 0..1 ou valeur brute
}

/** Courbe simple (valeurs 0..1 affichées en %). */
export function LineChart({ points, height = 160, percent = true }: { points: Pt[]; height?: number; percent?: boolean }) {
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 10, t: 10, b: 24 };
  const max = percent ? 1 : Math.max(1, ...points.map((p) => p.value ?? 0));
  const x = (i: number) => pad.l + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const segs: string[] = [];
  let cur = '';
  points.forEach((p, i) => {
    if (p.value === null) {
      if (cur) segs.push(cur);
      cur = '';
    } else cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segs.push(cur);
  const ticks = [0, 0.5, 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t * max)} y2={y(t * max)} />
          <text x={pad.l - 6} y={y(t * max) + 4} textAnchor="end">
            {percent ? `${Math.round(t * 100)}%` : Math.round(t * max)}
          </text>
        </g>
      ))}
      {segs.map((d, i) => <path key={i} className="line" d={d} />)}
      {points.map((p, i) =>
        p.value === null ? null : (
          <circle key={i} className="dot" cx={x(i)} cy={y(p.value)} r={3.5}>
            <title>{`${p.label} : ${percent ? Math.round(p.value * 100) + ' %' : p.value}`}</title>
          </circle>
        ),
      )}
      {points.map((p, i) =>
        points.length <= 8 || i % Math.ceil(points.length / 8) === 0 ? (
          <text key={`l${i}`} x={x(i)} y={H - 6} textAnchor="middle">{p.label}</text>
        ) : null,
      )}
    </svg>
  );
}

/** Barres (minutes par jour) avec ligne d'objectif. */
export function BarChart({ points, goal, height = 150 }: { points: Pt[]; goal?: number; height?: number }) {
  const W = 600;
  const H = height;
  const pad = { l: 30, r: 8, t: 10, b: 22 };
  const max = Math.max(goal ?? 0, ...points.map((p) => p.value ?? 0), 1) * 1.1;
  const bw = (W - pad.l - pad.r) / points.length;
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
      <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
      {points.map((p, i) => {
        const v = p.value ?? 0;
        return (
          <g key={i}>
            <rect
              className={`barrect ${goal && v >= goal ? 'met' : ''}`}
              x={pad.l + i * bw + bw * 0.18}
              y={y(v)}
              width={bw * 0.64}
              height={Math.max(0, y(0) - y(v))}
              rx={3}
            >
              <title>{`${p.label} : ${Math.round(v)} min`}</title>
            </rect>
            {(points.length <= 14 || i % 2 === 0) && (
              <text x={pad.l + i * bw + bw / 2} y={H - 6} textAnchor="middle">{p.label}</text>
            )}
          </g>
        );
      })}
      {goal ? (
        <>
          <line className="goal" x1={pad.l} x2={W - pad.r} y1={y(goal)} y2={y(goal)} />
          <text x={pad.l - 4} y={y(goal) + 4} textAnchor="end">{goal}</text>
        </>
      ) : null}
    </svg>
  );
}

export function Ring({ value, label, sub }: { value: number; label: string; sub?: string }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="ring">
      <svg width="92" height="92" viewBox="0 0 92 92">
        <circle cx="46" cy="46" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
        <circle
          cx="46"
          cy="46"
          r={r}
          fill="none"
          stroke={v >= 1 ? 'var(--ok)' : 'var(--primary)'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
        />
      </svg>
      <div className="center">
        {label}
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}
