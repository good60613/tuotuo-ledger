// 4.2 產生拖拖自己的 Lottie 點擊動畫（原創，不用外部素材，沒有授權問題）。
// 用法：node tools/gen-lottie.mjs → 寫到 src/assets/lottie/*.json
// 座標用 24×24（跟 Lucide 圖示一樣），線寬 2、圓角端點；顏色在畫面上用 CSS 改成 currentColor，這裡的黑色只是占位。
// 每個動畫的「最後一格」必須跟靜態圖示一模一樣，播完換回靜態圖示才不會跳。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const FR = 60;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'lottie');

// ---------- 小工具 ----------
const EASE_OUT = { i: { x: [0.2], y: [1] }, o: { x: [0.4], y: [0] } };
const EASE_BACK = { i: { x: [0.3], y: [1.4] }, o: { x: [0.4], y: [0] } }; // 稍微衝過頭再回來
const stat = (k) => ({ a: 0, k });
/** 動畫屬性：kf＝[[幀, 值], …]，值可以是數字或陣列 */
const anim = (kf, ease = EASE_OUT) => ({
  a: 1,
  k: kf.map(([t, v], idx) => {
    const s = Array.isArray(v) ? v : [v];
    if (idx === kf.length - 1) return { t, s };
    const n = s.length;
    const e = { i: { x: Array(n).fill(ease.i.x[0]), y: Array(n).fill(ease.i.y[0]) }, o: { x: Array(n).fill(ease.o.x[0]), y: Array(n).fill(ease.o.y[0]) } };
    return { t, s, ...e };
  }),
});
const BLACK = [0, 0, 0, 1];
const stroke = (w = 2) => ({ ty: 'st', c: stat(BLACK), o: stat(100), w: stat(w), lc: 2, lj: 2, ml: 4 });
const fill = () => ({ ty: 'fl', c: stat(BLACK), o: stat(100), r: 1 });
const line = (pts, closed = false) => ({ ty: 'sh', ks: stat({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts, c: closed }) });
const trim = (e, s = stat(0)) => ({ ty: 'tm', s, e, o: stat(0), m: 1 });
const tr = (o = {}) => ({ ty: 'tr', p: o.p ?? stat([0, 0]), a: o.a ?? stat([0, 0]), s: o.s ?? stat([100, 100]), r: o.r ?? stat(0), o: o.o ?? stat(100) });
const group = (items, t) => ({ ty: 'gr', it: [...items, tr(t)] });
const layer = (ind, shapes, ks = {}, op) => ({
  ddd: 0, ind, ty: 4, nm: `l${ind}`, sr: 1, ao: 0, ip: 0, op, st: 0, bm: 0,
  ks: { o: ks.o ?? stat(100), r: ks.r ?? stat(0), p: ks.p ?? stat([12, 12, 0]), a: ks.a ?? stat([12, 12, 0]), s: ks.s ?? stat([100, 100, 100]) },
  shapes,
});
const comp = (nm, op, layers) => ({ v: '5.7.4', fr: FR, ip: 0, op, w: 24, h: 24, nm, ddd: 0, assets: [], layers });

// ---------- 記一筆（＋）：轉 90 度、縮一下再彈出，四顆小點往外噴後消失 ----------
function fabAdd() {
  const op = 40;
  const plus = layer(1, [group([line([[5, 12], [19, 12]]), line([[12, 5], [12, 19]]), stroke(2)])], {
    r: anim([[0, 0], [22, 90]], EASE_BACK),
    s: anim([[0, [100, 100, 100]], [6, [78, 78, 100]], [18, [116, 116, 100]], [30, [100, 100, 100]]]),
  }, op);
  // 終點 90 度的「＋」跟 0 度長得一樣，播完換回靜態圖示不會跳
  const dirs = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  const dots = dirs.map(([dx, dy], k) =>
    layer(2 + k, [group([{ ty: 'el', p: stat([0, 0]), s: stat([2.6, 2.6]) }, fill()])], {
      a: stat([0, 0, 0]),
      p: anim([[6, [12, 12, 0]], [26, [12 + dx * 9.5, 12 + dy * 9.5, 0]]]),
      o: anim([[0, 0], [7, 100], [20, 100], [30, 0]]),
      s: anim([[6, [40, 40, 100]], [16, [120, 120, 100]], [30, [60, 60, 100]]]),
    }, op),
  );
  return comp('fab-add', op, [...dots, plus]);
}

// ---------- 統計（長條圖）：軸先在，三根長條由下往上依序長出來，最後一根微微衝過頭 ----------
function navStats() {
  const op = 42;
  // 跟 Lucide 一樣的軸：左下角是半徑 2 的圓角
  const k = 0.5523 * 2;
  const axisPath = { ty: 'sh', ks: stat({ v: [[3, 3], [3, 19], [5, 21], [21, 21]], i: [[0, 0], [0, 0], [-k, 0], [0, 0]], o: [[0, 0], [0, k], [0, 0], [0, 0]], c: false }) };
  const axis = layer(1, [group([axisPath, stroke()])], {}, op);
  const bars = [
    { x: 8, top: 14, at: 2 },
    { x: 13, top: 5, at: 8 },
    { x: 18, top: 9, at: 14 },
  ].map((b, k) => layer(2 + k, [group([line([[b.x, 17], [b.x, b.top]]), stroke(), trim(anim([[0, 0], [b.at, 0], [b.at + 16, 100]], EASE_OUT))])], {
    a: stat([b.x, 17, 0]),
    p: stat([b.x, 17, 0]),
    s: anim([[b.at + 10, [100, 100, 100]], [b.at + 18, [100, 112, 100]], [b.at + 26, [100, 100, 100]]]),
  }, op));
  return comp('nav-stats', op, [axis, ...bars]);
}

// ---------- 待辦（方框打勾）：方框縮一下再彈開，勾勾一筆畫出來 ----------
function navTodo() {
  const op = 40;
  const r = 2, x0 = 3, y0 = 3, x1 = 21, y1 = 21, c = 0.5523 * r;
  // 圓角方框（從上緣中間開始畫）
  const box = {
    ty: 'sh',
    ks: stat({
      v: [[x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r], [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r]],
      i: [[-c, 0], [0, 0], [0, -c], [0, 0], [c, 0], [0, 0], [0, c], [0, 0]],
      o: [[0, 0], [c, 0], [0, 0], [0, c], [0, 0], [-c, 0], [0, 0], [0, -c]],
      c: true,
    }),
  };
  const frame = layer(1, [group([box, stroke()])], {
    s: anim([[0, [100, 100, 100]], [7, [86, 86, 100]], [17, [106, 106, 100]], [27, [100, 100, 100]]]),
  }, op);
  const check = layer(2, [group([line([[9, 12], [11, 14], [15, 10]]), stroke(2.2), trim(anim([[0, 0], [8, 0], [24, 100]], EASE_OUT))])], {}, op);
  return comp('nav-todo', op, [frame, check]);
}

// ---------- 明細（清單）：三行由左滑進來、依序畫出，前面的點彈一下 ----------
function navDetail() {
  const op = 40;
  const ys = [6, 12, 18];
  const rows = ys.flatMap((y, k) => {
    const at = k * 5;
    const bar = layer(1 + k * 2, [group([line([[8, y], [21, y]]), stroke(), trim(anim([[0, 0], [at, 0], [at + 16, 100]], EASE_OUT))])], {
      p: anim([[at, [8, 12, 0]], [at + 18, [12, 12, 0]]], EASE_OUT),
    }, op);
    const dot = layer(2 + k * 2, [group([line([[3, y], [3.01, y]]), stroke()])], {
      a: stat([3, y, 0]),
      p: stat([3, y, 0]),
      s: anim([[at, [0, 0, 100]], [at + 8, [150, 150, 100]], [at + 16, [100, 100, 100]]], EASE_BACK),
    }, op);
    return [bar, dot];
  });
  return comp('nav-detail', op, rows);
}

fs.mkdirSync(OUT, { recursive: true });
const all = { 'fab-add': fabAdd(), 'nav-stats': navStats(), 'nav-todo': navTodo(), 'nav-detail': navDetail() };
for (const [name, data] of Object.entries(all)) {
  const file = path.join(OUT, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(`${name}.json  ${fs.statSync(file).size} bytes`);
}
