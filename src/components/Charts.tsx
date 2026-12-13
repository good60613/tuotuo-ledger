// 統計頁的圖表，全部用 SVG 自己畫（不需外部套件，離線可用）。
import type { Totals } from '../data/calc';
import { DONUT } from '../config';
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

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

// ===================== 4.1 統計新圖 =====================

/** 整數、好讀的刻度：0 到 max，每格是 1／2／5 × 10ⁿ（至少 1 元） */
export function niceTicks(max: number, count = 4): number[] {
  const raw = Math.max(1, max) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p);
  const top = Math.ceil(Math.max(1, max) / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v));
  return out;
}

/** 刻度文字：一律整數、千分位（4.1.1：不再混用「萬」） */
const tickText = (v: number) => v.toLocaleString('en-US');

const moneyText = (v: number) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');

/**
 * 4.1.1 按住左右滑看數字：手指在圖上按住，跳出最近那一點的說明＋一條直線；放開就收。不做縮放，圖一直畫整期。
 * xs＝每一點在 SVG 裡的 x（跟圖的座標一樣）；tip(i)＝要顯示的文字。左右滑不會換頁（data-no-swipe），上下仍可捲。
 */
function Scrub({ xs, tip, children }: { xs: number[]; tip: (i: number) => ComponentChildren; children: ComponentChildren }) {
  const [i, setI] = useState<number | null>(null);
  const pick = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((x, k) => { if (Math.abs(x - vx) < Math.abs(xs[best] - vx)) best = k; });
    setI(xs.length ? best : null);
  };
  const pct = i === null ? 0 : (xs[i] / W) * 100;
  return (
    <div
      class="chart-scrub"
      data-no-swipe
      onPointerDown={(e) => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 抓不到就算了 */ } pick(e); }}
      onPointerMove={(e) => { if (i !== null) pick(e); }}
      onPointerUp={() => setI(null)}
      onPointerCancel={() => setI(null)}
    >
      {children}
      {i !== null && (
        <>
          <div class="scrub-line" style={{ left: `${pct}%` }} />
          <div class="scrub-tip" style={{ left: `clamp(0%, calc(${pct}% - 70px), calc(100% - 140px))` }}>{tip(i)}</div>
        </>
      )}
    </div>
  );
}

function Grid({ ticks, y }: { ticks: number[]; y: (v: number) => number }) {
  return (
    <>
      {ticks.map((v, k) => (
        <g key={k}>
          <line x1={AXIS_L} x2={W - 4} y1={y(v)} y2={y(v)} style={{ stroke: k === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)' }} />
          <text x={AXIS_L - 4} y={y(v) + 3} font-size="9" text-anchor="end" style={{ fill: 'var(--muted)' }}>{tickText(v)}</text>
        </g>
      ))}
    </>
  );
}

/**
 * 花費進度：實線＝累積支出（到今天），虛線＝照今日額度應花到的累積；實線超過虛線的那段變紅。
 */
export function SpendProgressChart({ spent, plan, labels, tips }: { spent: (number | null)[]; plan: number[]; labels: string[]; /** 按住時顯示的日期（例如 12/8） */ tips: string[] }) {
  const n = plan.length;
  const vals = [...plan, ...spent.filter((v): v is number => v !== null)];
  const ticks = niceTicks(Math.max(1, ...vals.map((v) => Math.max(0, v))));
  const max = ticks[ticks.length - 1];
  const x = (i: number) => AXIS_L + (i / Math.max(1, n - 1)) * (W - AXIS_L - 6);
  const y = (v: number) => (H - PAD_B) - (Math.max(0, v) / max) * (H - PAD_B - 12);
  // 把實線切成「沒超過／超過」兩種段，交叉點用內插切開
  const segs: { over: boolean; pts: [number, number][] }[] = [];
  const push = (over: boolean, p: [number, number]) => {
    const last = segs[segs.length - 1];
    if (last && last.over === over) last.pts.push(p);
    else segs.push({ over, pts: last ? [last.pts[last.pts.length - 1], p] : [p] });
  };
  for (let i = 0; i < n; i++) {
    const s = spent[i];
    if (s === null || s === undefined) break;
    const over = s > plan[i];
    if (i > 0) {
      const s0 = spent[i - 1] as number, p0 = plan[i - 1];
      const d0 = s0 - p0, d1 = s - plan[i];
      if ((d0 > 0) !== (d1 > 0) && d0 !== d1) {
        const t = d0 / (d0 - d1);
        const xi = i - 1 + t;
        const vi = s0 + (s - s0) * t;
        push(d0 > 0, [AXIS_L + (xi / Math.max(1, n - 1)) * (W - AXIS_L - 6), y(vi)]);
        segs.push({ over, pts: [[AXIS_L + (xi / Math.max(1, n - 1)) * (W - AXIS_L - 6), y(vi)]] });
      }
    }
    push(over, [x(i), y(s)]);
  }
  return (
    <>
      <Scrub
        xs={plan.map((_, i) => x(i))}
        tip={(i) => (
          <>
            <b>{tips[i]}</b>
            <span>累積支出 {spent[i] === null || spent[i] === undefined ? '還沒到' : moneyText(spent[i] as number)}</span>
            <span>應花到 {moneyText(plan[i])}</span>
          </>
        )}
      >
      <svg viewBox={`0 0 ${W} ${H}`} class="chart" aria-hidden="true">
        <Grid ticks={ticks} y={y} />
        <polyline fill="none" style={{ stroke: 'var(--muted)' }} stroke-width="1.5" stroke-dasharray="4 3" points={plan.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {segs.map((g, k) => (
          <polyline key={k} fill="none" style={{ stroke: g.over ? 'var(--expense)' : 'var(--income)' }} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points={g.pts.map((p) => p.join(',')).join(' ')} />
        ))}
        {axisIdx(n).map((i) => (
          <text key={i} x={x(i)} y={H - 4} font-size="10" text-anchor="middle" style={{ fill: 'var(--muted)' }}>{labels[i]}</text>
        ))}
      </svg>
      </Scrub>
      <div class="chart-legend">
        <span><i style={{ background: 'var(--income)' }} />累積支出</span>
        <span><i style={{ background: 'var(--expense)' }} />超過的部分</span>
        <span><i class="dash" />照額度應花到</span>
      </div>
    </>
  );
}

/**
 * 每日支出：每天一根長條；上方小橫線＝那天的今日額度起點。沒超過綠、超過紅。
 * quota 為 null 的日子（還沒到）不畫橫線；額度是負數時橫線畫在 0。
 */
export function QuotaBarChart({ values, quota, labels, tips }: { values: number[]; quota: (number | null)[]; labels: string[]; tips: string[] }) {
  const n = values.length;
  const ticks = niceTicks(Math.max(1, ...values, ...quota.map((q) => q ?? 0)));
  const max = ticks[ticks.length - 1];
  const bw = (W - AXIS_L - 6) / Math.max(1, n);
  const y = (v: number) => (H - PAD_B) - (Math.max(0, v) / max) * (H - PAD_B - 12);
  return (
    <>
      <Scrub
        xs={values.map((_, i) => AXIS_L + (i + 0.5) * bw)}
        tip={(i) => (
          <>
            <b>{tips[i]}</b>
            <span>支出 {moneyText(values[i])}</span>
            <span>額度 {quota[i] === null || quota[i] === undefined ? '還沒到' : moneyText(quota[i] as number)}</span>
          </>
        )}
      >
      <svg viewBox={`0 0 ${W} ${H}`} class="chart" aria-hidden="true">
        <Grid ticks={ticks} y={y} />
        {values.map((v, i) => {
          const q = quota[i];
          const over = q !== null && q !== undefined && v > q;
          return (
            <g key={i}>
              {v > 0 && <rect x={AXIS_L + i * bw + 1} y={y(v)} width={Math.max(1, bw - 2)} height={H - PAD_B - y(v)} rx="1.5" style={{ fill: over ? 'var(--expense)' : 'var(--income)' }} />}
              {q !== null && q !== undefined && <line x1={AXIS_L + i * bw} x2={AXIS_L + (i + 1) * bw} y1={y(q)} y2={y(q)} stroke-width="1.6" style={{ stroke: 'var(--text)' }} />}
            </g>
          );
        })}
        {axisIdx(n).map((i) => (
          <text key={i} x={AXIS_L + (i + 0.5) * bw} y={H - 4} font-size="10" text-anchor="middle" style={{ fill: 'var(--muted)' }}>{labels[i]}</text>
        ))}
      </svg>
      </Scrub>
      <div class="chart-legend">
        <span><i style={{ background: 'var(--income)' }} />沒超過</span>
        <span><i style={{ background: 'var(--expense)' }} />超過</span>
        <span><i style={{ background: 'var(--text)', height: '2px' }} />當天今日額度</span>
      </div>
    </>
  );
}
