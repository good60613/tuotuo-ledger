// 統計頁的圖表，全部用 SVG 自己畫（不需外部套件，離線可用）。
import type { Totals } from '../data/calc';
import { DONUT } from '../config';

export const PALETTE = ['var(--pal-1)', 'var(--pal-2)', 'var(--pal-3)', 'var(--pal-4)', 'var(--pal-5)', 'var(--pal-6)'];

/**
 * 把各塊金額換成弧長（總和＝整圈）。太小的塊撐到最小可見寬度，多出來的長度由其他塊按比例讓出。
 * 只影響圖的畫法，不影響任何數字。
 */
export function donutArcs(values: number[], circle: number, minRatio: number = DONUT.minRatio, cap: number = DONUT.minTotalCap): number[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (total <= 0) return values.map(() => 0);
  const n = values.filter((v) => v > 0).length;
  const min = circle * Math.min(minRatio, cap / n);
  const small = new Set<number>();
  // 撐寬一些塊之後，剩下的塊會縮一點，可能又有塊掉到最小寬度以下，所以重複檢查到穩定
  for (;;) {
    const bigTotal = values.reduce((s, v, i) => (small.has(i) ? s : s + v), 0);
    const left = circle - small.size * min;
    const next = values.findIndex((v, i) => v > 0 && !small.has(i) && (v / bigTotal) * left < min);
    if (next < 0) return values.map((v, i) => (v <= 0 ? 0 : small.has(i) ? min : (v / bigTotal) * left));
    small.add(next);
  }
}

/** 甜甜圈圓餅圖。thin＝第 6 名以後的淡色小塊：用細線跟前一塊隔開 */
export function Donut({ parts, center }: { parts: { value: number; color: string; opacity?: number; thin?: boolean }[]; center: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 42, c = 2 * Math.PI * r;
  const lens = donutArcs(parts.map((p) => p.value), c);
  let acc = 0;
  const seps: number[] = [];
  return (
    <svg viewBox="0 0 110 110" class="donut" aria-hidden="true">
      <circle cx="55" cy="55" r={r} fill="none" style={{ stroke: 'var(--chart-track)' }} stroke-width="16" />
      {total > 0 &&
        parts.map((p, i) => {
          const len = lens[i];
          if (p.thin) seps.push(acc);
          const el = (
            <circle
              key={i}
              cx="55" cy="55" r={r} fill="none" style={{ stroke: p.color, strokeOpacity: p.opacity ?? 1 }} stroke-width="16"
              stroke-dasharray={`${len} ${c - len}`} stroke-dashoffset={-acc}
              transform="rotate(-90 55 55)"
            />
          );
          acc += len;
          return el;
        })}
      {seps.map((at) => (
        <circle
          key={`s${at}`}
          cx="55" cy="55" r={r} fill="none" style={{ stroke: 'var(--card)' }} stroke-width="16.5"
          stroke-dasharray={`${DONUT.separator} ${c - DONUT.separator}`} stroke-dashoffset={-at}
          transform="rotate(-90 55 55)"
        />
      ))}
      <text x="55" y="59" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">{center}</text>
    </svg>
  );
}

const W = 340, H = 150, PAD_B = 18;
/** 折線圖左邊留給數值刻度的寬度 */
const AXIS_L = 38;

/** X 軸要標哪幾個位置（第 1 天、每 5 天、最後一天） */
function axisIdx(n: number) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (i === 0 || (i + 1) % 5 === 0 || i === n - 1) out.push(i);
  // 最後兩個太近時，省略倒數第二個
  if (out.length > 2 && out[out.length - 1] - out[out.length - 2] < 3) out.splice(out.length - 2, 1);
  return out;
}

const short = (v: number) => (v >= 10000 ? `${Math.round(v / 1000) / 10}萬` : v.toLocaleString('en-US'));

export const LINE_COLOR = { expense: 'var(--expense)', income: 'var(--income)' };

/** 每日收支折線：有格線、左邊數值刻度，下方圖例標出哪個顏色是支出、哪個是收入 */
export function LineChart({ series, labels, show, upto }: { series: Totals[]; labels: string[]; show: 'both' | 'expense' | 'income'; upto?: number }) {
  const n = series.length;
  const keys = show === 'both' ? (['expense', 'income'] as const) : ([show] as const);
  const max = Math.max(1, ...series.flatMap((d) => keys.map((k) => d[k])));
  const x = (i: number) => AXIS_L + (i / Math.max(1, n - 1)) * (W - AXIS_L - 6);
  const y = (v: number) => (H - PAD_B) - (v / max) * (H - PAD_B - 12);
  const ticks = [0, 1, 2, 3, 4].map((k) => (max * k) / 4);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} class="chart" aria-hidden="true">
        {ticks.map((v, k) => (
          <g key={k}>
            <line x1={AXIS_L} x2={W - 4} y1={y(v)} y2={y(v)} style={{ stroke: k === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)' }} />
            <text x={AXIS_L - 4} y={y(v) + 3} font-size="9" text-anchor="end" style={{ fill: 'var(--muted)' }}>{short(Math.round(v))}</text>
          </g>
        ))}
        {keys.map((k) => (
          <polyline
            key={k}
            fill="none" style={{ stroke: LINE_COLOR[k] }} stroke-width="2" stroke-linejoin="round"
            points={series.slice(0, upto ?? n).map((d, i) => `${x(i)},${y(d[k])}`).join(' ')}
          />
        ))}
        {axisIdx(n).map((i) => (
          <text key={i} x={x(i)} y={H - 4} font-size="10" text-anchor="middle" style={{ fill: 'var(--muted)' }}>{labels[i]}</text>
        ))}
      </svg>
      <div class="chart-legend">
        {keys.map((k) => (
          <span key={k}><i style={{ background: LINE_COLOR[k] }} />{k === 'expense' ? '支出' : '收入'}</span>
        ))}
      </div>
    </>
  );
}

/** 每日柱狀圖：有格線和左邊數值刻度（點長條看詳細數字之後再做） */
export function BarChart({ values, labels, color }: { values: number[]; labels: string[]; color: string }) {
  const n = values.length;
  const max = Math.max(1, ...values);
  const bw = (W - AXIS_L - 6) / n;
  const y = (v: number) => (H - PAD_B) - (v / max) * (H - PAD_B - 12);
  const ticks = [0, 1, 2, 3, 4].map((k) => (max * k) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="chart" aria-hidden="true">
      {ticks.map((v, k) => (
        <g key={k}>
          <line x1={AXIS_L} x2={W - 4} y1={y(v)} y2={y(v)} style={{ stroke: k === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)' }} />
          <text x={AXIS_L - 4} y={y(v) + 3} font-size="9" text-anchor="end" style={{ fill: 'var(--muted)' }}>{short(Math.round(v))}</text>
        </g>
      ))}
      {values.map((v, i) => (
        <rect key={i} x={AXIS_L + i * bw + 1} y={y(v)} width={Math.max(1, bw - 2)} height={H - PAD_B - y(v)} rx="1.5" style={{ fill: color }} />
      ))}
      {axisIdx(n).map((i) => (
        <text key={i} x={AXIS_L + (i + 0.5) * bw} y={H - 4} font-size="10" text-anchor="middle" style={{ fill: 'var(--muted)' }}>{labels[i]}</text>
      ))}
    </svg>
  );
}
