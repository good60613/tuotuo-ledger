// 3.3 B2 動畫系統：集中放動畫數值與工具。
// - MOTION：基礎數值（毫秒＋緩動曲線）；STYLE_MOTION[風格]：四種風格各自的倍率／覆蓋值
// - applyMotionVars(風格)：把數值寫成 :root 的 CSS 變數（--mo-*），styles.css 與 ui-*.css 全部用變數，切風格即時生效
// - ghostOut(元素, 種類)：離場殘影。畫面狀態照常「立刻」關閉（store 的時序不動、返回鍵不受影響），
//   只是在元素卸載的瞬間複製一份它的樣子放在原位播退場動畫，播完就移除（純視覺、沒有互動）。
// - 系統開了「減少動態效果」：不做殘影，所有 --mo-*-ms 降到 1ms（只留極短淡入）。
import { useLayoutEffect } from 'preact/hooks';
import { PAGER } from './config';
import type { UiStyleId } from './data/types';

/** 一組完整的動畫數值（毫秒與緩動曲線，另含位移距離與對話框起始縮放） */
export interface MotionSet {
  pageMs: number; pageEase: string;
  pushMs: number; pushEase: string;
  popMs: number; popEase: string;
  sheetInMs: number; sheetInEase: string;
  sheetOutMs: number; sheetOutEase: string;
  dialogInMs: number; dialogInEase: string;
  dialogOutMs: number; dialogOutEase: string;
  backdropMs: number;
  pressMs: number; pressEase: string;
  /** 子視窗／選單進場的位移距離（px） */
  shiftPx: number;
  /** 對話框進場起始縮放（1＝不縮放） */
  dialogScale: number;
  /** 換頁「流動感」：新頁面縮放／淡入用的柔順（可略過衝）曲線；只給 scale／opacity 用，不給整條 track 位移 */
  flowEase: string;
  /** 沒在看的頁面縮小到多少（1＝不縮放）、淡到多少透明度。切過來時回到 1／1 */
  pageScale: number; pageFade: number;
  /** 打開「記一筆」：起始縮放（1＝不縮放）、起始圓角（px，0＝不用 clip-path）、起始往下位移（px，像素風用） */
  entryScale: number; entryRadiusPx: number; entryDy: number;
}

const OUT = 'cubic-bezier(.4, 0, 1, 1)'; // 離場：先慢後快
const SMOOTH = 'cubic-bezier(.22, .8, .3, 1)'; // 進場：柔順 ease-out
const FLOW = 'cubic-bezier(.3, 1.2, .5, 1)'; // 流動感：帶一點點過衝的柔順曲線（只給 scale／opacity）

/** 基礎數值（毛玻璃＝現行感覺再順一點）。換頁時間沿用 config 的 PAGER.animMs */
export const MOTION = {
  page: { ms: PAGER.animMs, ease: SMOOTH },
  push: { ms: 230, ease: SMOOTH },
  pop: { ms: 190, ease: OUT },
  sheetIn: { ms: 260, ease: SMOOTH },
  sheetOut: { ms: 200, ease: OUT },
  dialogIn: { ms: 200, ease: SMOOTH },
  dialogOut: { ms: 150, ease: OUT },
  backdrop: { ms: 200 },
  press: { ms: 90, ease: 'ease-out' },
  shiftPx: 28,
  dialogScale: 0.94,
} as const;

const r = (n: number) => Math.max(1, Math.round(n));

/** 以基礎數值乘上倍率 k，再套用各風格想覆蓋的緩動／位移 */
function build(k: number, o: Partial<{
  pageEase: string; pushEase: string; inEase: string; outEase: string; sheetEase: string; pressEase: string;
  shiftPx: number; dialogScale: number;
  flowEase: string; pageScale: number; pageFade: number; entryScale: number; entryRadiusPx: number; entryDy: number;
}> = {}): MotionSet {
  const inE = o.inEase ?? SMOOTH;
  const outE = o.outEase ?? OUT;
  return {
    pageMs: r(MOTION.page.ms * k), pageEase: o.pageEase ?? inE,
    pushMs: r(MOTION.push.ms * k), pushEase: o.pushEase ?? inE,
    popMs: r(MOTION.pop.ms * k), popEase: outE,
    sheetInMs: r(MOTION.sheetIn.ms * k), sheetInEase: o.sheetEase ?? inE,
    sheetOutMs: r(MOTION.sheetOut.ms * k), sheetOutEase: outE,
    dialogInMs: r(MOTION.dialogIn.ms * k), dialogInEase: o.sheetEase ?? inE,
    dialogOutMs: r(MOTION.dialogOut.ms * k), dialogOutEase: outE,
    backdropMs: r(MOTION.backdrop.ms * k),
    pressMs: r(MOTION.press.ms * Math.min(k, 1.1)), pressEase: o.pressEase ?? MOTION.press.ease,
    shiftPx: o.shiftPx ?? MOTION.shiftPx,
    dialogScale: o.dialogScale ?? MOTION.dialogScale,
    flowEase: o.flowEase ?? FLOW,
    pageScale: o.pageScale ?? 0.97, pageFade: o.pageFade ?? 0.6,
    entryScale: o.entryScale ?? 0.85, entryRadiusPx: o.entryRadiusPx ?? 28, entryDy: o.entryDy ?? 0,
  };
}

/** 四種風格各自的動畫個性 */
export const STYLE_MOTION: Record<UiStyleId, MotionSet> = {
  // 毛玻璃：柔順 ease-out
  // 4.2：預設主題記一筆展開不用 clip-path 圓角（全螢幕裁切在中低階手機容易掉格），只用縮放＋淡入
  glass: build(1, { entryRadiusPx: 0 }),
  // 簡約扁平：短而俐落（約 0.75×），純淡入＋小位移
  flat: build(0.75, { inEase: 'cubic-bezier(.3, .7, .3, 1)', shiftPx: 12, dialogScale: 0.98, flowEase: 'cubic-bezier(.3, .7, .3, 1)', pageScale: 0.985, pageFade: 0.75, entryScale: 0.94, entryRadiusPx: 0 }),
  // 手帳紙本：舒緩（1.1×），ease-in-out，輕微上浮
  paper: build(1.1, { inEase: 'cubic-bezier(.45, 0, .25, 1)', outEase: 'cubic-bezier(.45, 0, .55, 1)', shiftPx: 18, dialogScale: 0.96, flowEase: 'cubic-bezier(.45, 0, .25, 1)', pageScale: 0.975, entryScale: 0.9, entryRadiusPx: 20 }),
  // 像素復古：階梯、純位移、無彈性。3.3 實測：換頁用階梯會像掉格（卡卡的），所以換頁維持平滑，只有選單／對話框／子畫面用階梯
  pixel: build(1, { inEase: 'steps(8, end)', outEase: 'steps(6, end)', pageEase: SMOOTH, pressEase: 'steps(2, end)', shiftPx: 24, dialogScale: 1, flowEase: SMOOTH, pageScale: 0.98, entryScale: 1, entryRadiusPx: 0, entryDy: 24 }),
};

/** 系統是否開了「減少動態效果」 */
export function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

let currentStyle: UiStyleId = 'glass';

/** 取得某風格實際生效的數值；減少動態時所有毫秒都是 0 */
export function resolveMotion(id: UiStyleId, reduced: boolean = prefersReducedMotion()): MotionSet {
  const m = STYLE_MOTION[id] ?? STYLE_MOTION.glass;
  if (!reduced) return m;
  return {
    ...m,
    pageMs: 0, pushMs: 0, popMs: 0, sheetInMs: 0, sheetOutMs: 0,
    dialogInMs: 0, dialogOutMs: 0, backdropMs: 0, pressMs: 0,
    shiftPx: 0, dialogScale: 1,
    pageScale: 1, pageFade: 1, entryScale: 1, entryRadiusPx: 0, entryDy: 0,
  };
}

/** 把動畫數值寫成 :root 的 CSS 變數（沒有 document＝不做事）。減少動態時毫秒寫 1ms */
export function applyMotionVars(id: UiStyleId): MotionSet {
  currentStyle = STYLE_MOTION[id] ? id : 'glass';
  const m = resolveMotion(currentStyle);
  if (typeof document === 'undefined') return m;
  const st = document.documentElement?.style;
  if (!st) return m;
  const ms = (n: number) => Math.max(1, n) + 'ms';
  const set = (k: string, v: string) => st.setProperty('--mo-' + k, v);
  set('page-ms', ms(m.pageMs)); set('page-ease', m.pageEase);
  set('push-ms', ms(m.pushMs)); set('push-ease', m.pushEase);
  set('pop-ms', ms(m.popMs)); set('pop-ease', m.popEase);
  set('sheet-in-ms', ms(m.sheetInMs)); set('sheet-in-ease', m.sheetInEase);
  set('sheet-out-ms', ms(m.sheetOutMs)); set('sheet-out-ease', m.sheetOutEase);
  set('dialog-in-ms', ms(m.dialogInMs)); set('dialog-in-ease', m.dialogInEase);
  set('dialog-out-ms', ms(m.dialogOutMs)); set('dialog-out-ease', m.dialogOutEase);
  set('backdrop-ms', ms(m.backdropMs));
  set('press-ms', ms(m.pressMs)); set('press-ease', m.pressEase);
  set('shift', m.shiftPx + 'px');
  set('dialog-scale', String(m.dialogScale));
  set('flow-ease', m.flowEase);
  set('page-scale', String(m.pageScale)); set('page-fade', String(m.pageFade));
  set('entry-scale', String(m.entryScale)); set('entry-r', m.entryRadiusPx + 'px'); set('entry-dy', m.entryDy + 'px');
  return m;
}

/** 換頁容器（.track）用的 transition 字串：與 CSS 變數同一組值（變數還沒寫入時退回 PAGER.animMs） */
export const pageTransition = (): string =>
  `transform var(--mo-page-ms, ${PAGER.animMs}ms) var(--mo-page-ease, ${SMOOTH})`;

export type GhostKind = 'sub' | 'entry' | 'sheet' | 'dialog';

/** 殘影要存活多久（毫秒）；0＝不做 */
function ghostMs(kind: GhostKind, m: MotionSet): number {
  if (kind === 'sheet') return Math.max(m.sheetOutMs, 0);
  if (kind === 'dialog') return Math.max(m.dialogOutMs, 0);
  return m.popMs;
}

/**
 * 離場殘影：複製元素目前的樣子，以同樣 class 加上 .ghost-out 放在原位（緊接在原元素後面），
 * 播完退場動畫後移除。沒有 document、沒有 cloneNode、減少動態時一律安全略過（回傳 null，不丟錯）。
 * 殘影沒有 id、不能聚焦、不吃點擊。
 */
export function ghostOut(el: Element | null | undefined, kind: GhostKind): HTMLElement | null {
  try {
    if (typeof document === 'undefined' || !el || typeof el.cloneNode !== 'function') return null;
    const parent = el.parentNode;
    if (!parent || typeof parent.insertBefore !== 'function') return null;
    const m = resolveMotion(currentStyle);
    const ms = ghostMs(kind, m);
    if (ms <= 0) return null; // 減少動態
    const g = el.cloneNode(true) as HTMLElement;
    g.classList?.add('ghost-out');
    g.setAttribute?.('aria-hidden', 'true');
    g.setAttribute?.('inert', '');
    if (g.style) g.style.pointerEvents = 'none';
    g.removeAttribute?.('id');
    g.querySelectorAll?.('[id]').forEach((n) => n.removeAttribute('id'));
    g.querySelectorAll?.('button, input, select, textarea, a, [tabindex]').forEach((n) => n.setAttribute('tabindex', '-1'));
    parent.insertBefore(g, el.nextSibling);
    let done = false;
    const rm = () => {
      if (done) return;
      done = true;
      try { g.remove(); } catch { /* 已經被移除 */ }
    };
    g.addEventListener?.('animationend', (e) => { if (e.target === g) rm(); });
    setTimeout(rm, ms + 80); // 保險：動畫沒跑（背景分頁、被關掉）也一定移除
    return g;
  } catch {
    return null;
  }
}

/**
 * 元件用：元素卸載時做離場殘影。
 * `when` 可選：回傳 false 就不做（例如疊層「換成另一個」而不是「關掉」時）。
 */
export function useGhostOut(ref: { current: Element | null }, kind: GhostKind, when?: () => boolean) {
  useLayoutEffect(
    () => () => {
      const el = ref.current;
      if (el && (!when || when())) ghostOut(el, kind);
    },
    [],
  );
}

// ---------------- 「記一筆」從按鈕位置展開 ----------------
/** 展開起點記憶：點下去的按鈕中心（視窗座標）。超過這個毫秒數就當作不是點按鈕開的，改從右下角展開 */
export const ENTRY_ORIGIN = { staleMs: 2500, fallbackX: 0.88, fallbackY: 0.92 } as const;

let lastTap: { x: number; y: number; t: number } | null = null;

/** 算出疊層的 transform-origin（px，相對疊層左上角）。純函式，方便測試 */
export function entryOriginFor(
  rect: { left: number; top: number; width: number; height: number },
  tap: { x: number; y: number; t: number } | null,
  now: number,
): string {
  if (tap && now - tap.t <= ENTRY_ORIGIN.staleMs) {
    const x = Math.min(Math.max(tap.x - rect.left, 0), rect.width);
    const y = Math.min(Math.max(tap.y - rect.top, 0), rect.height);
    return `${Math.round(x)}px ${Math.round(y)}px`;
  }
  return `${Math.round(rect.width * ENTRY_ORIGIN.fallbackX)}px ${Math.round(rect.height * ENTRY_ORIGIN.fallbackY)}px`;
}

/** 疊層元素掛上時呼叫：把展開起點寫到 transform-origin（離場殘影會複製到，所以關閉時反向收回同一點） */
export function applyEntryOrigin(el: HTMLElement | null) {
  try {
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = entryOriginFor(r, lastTap, Date.now());
  } catch { /* 略過 */ }
}

// ---------------- 圖示點到時動一下（只播一次） ----------------
/** 圖示小動作的手感（毫秒、位移、角度）。簡約扁平一律只做縮放彈一下 */
export const ICON_POP = {
  ms: 380,
  /** 簡約扁平：scale 1→.9→1.05→1 */
  flatMs: 260,
  /** 錢包／卡片：左右搖的角度（度） */
  wiggleDeg: 12,
  /** 撲滿：上下彈的高度（px） */
  hopPx: 6,
  /** 投資箭頭：往右上衝的距離（px） */
  dashPx: 4,
  /** 電子卡波紋：放大倍率 */
  pulseScale: 1.28,
  /** 分類圖示：彈跳高度（px） */
  bouncePx: 5,
} as const;

type PopKind = 'wiggle' | 'hop' | 'dash' | 'pulse' | 'bounce';
const POP_BY_ICON: Record<string, PopKind> = {
  wallet: 'wiggle', 'credit-card': 'wiggle', landmark: 'wiggle',
  'piggy-bank': 'hop', 'trending-up': 'dash', nfc: 'pulse',
};

/** 圖示動畫的 keyframes（只動 transform）。純函式，方便測試 */
export function popFrames(kind: PopKind | 'flat'): Keyframe[] {
  const P = ICON_POP;
  switch (kind) {
    case 'flat': return [{ transform: 'scale(1)' }, { transform: 'scale(.9)', offset: 0.3 }, { transform: 'scale(1.05)', offset: 0.7 }, { transform: 'scale(1)' }];
    case 'wiggle': return [{ transform: 'rotate(0)' }, { transform: `rotate(${-P.wiggleDeg}deg)`, offset: 0.2 }, { transform: `rotate(${P.wiggleDeg}deg)`, offset: 0.5 }, { transform: `rotate(${-P.wiggleDeg / 2}deg)`, offset: 0.75 }, { transform: 'rotate(0)' }];
    case 'hop': return [{ transform: 'translateY(0) scale(1,1)' }, { transform: `translateY(${-P.hopPx}px) scale(.94,1.08)`, offset: 0.35 }, { transform: 'translateY(0) scale(1.1,.88)', offset: 0.65 }, { transform: 'translateY(0) scale(1,1)' }];
    case 'dash': return [{ transform: 'translate(0,0)' }, { transform: `translate(${P.dashPx}px,${-P.dashPx}px) scale(1.12)`, offset: 0.4 }, { transform: 'translate(0,0) scale(1)' }];
    case 'pulse': return [{ transform: 'scale(1)' }, { transform: `scale(${P.pulseScale})`, offset: 0.4 }, { transform: 'scale(.96)', offset: 0.75 }, { transform: 'scale(1)' }];
    default: return [{ transform: 'translateY(0) scale(1,1)' }, { transform: `translateY(${-P.bouncePx}px) scale(.95,1.06)`, offset: 0.35 }, { transform: 'translateY(0) scale(1.08,.92)', offset: 0.7 }, { transform: 'translateY(0) scale(1,1)' }];
  }
}

/** 點到哪種容器、要動哪個圖示（選擇器都是現有 class，不用改元件） */
const POP_TARGETS: { box: string; icon: string }[] = [
  { box: '.card[data-drop^="account:"]', icon: '.acc-icon svg.icon, .acc-icon.badge' },
  { box: '.ball', icon: '.ball-dot svg.icon' },
  { box: '.cat-grid .cat', icon: '.cat-icon' },
  { box: '.bar-row', icon: '.bar-icon' },
];

function playPop(el: Element, style: string) {
  const a = (el as HTMLElement).getAnimations?.();
  a?.forEach((x) => { if ((x as Animation & { __pop?: boolean }).__pop) x.cancel(); });
  const flat = style === 'flat';
  const name = el.getAttribute('data-ic') ?? '';
  const kind: PopKind | 'flat' = flat ? 'flat' : POP_BY_ICON[name] ?? 'bounce';
  const anim = el.animate(popFrames(kind), { duration: flat ? ICON_POP.flatMs : ICON_POP.ms, easing: 'ease-out' });
  (anim as Animation & { __pop?: boolean }).__pop = true;
}

/**
 * 全 App 只裝一次：capture 階段、passive 地「偷看」pointerdown（不擋、不改任何手勢）：
 * 1. 記下點的按鈕中心，給「記一筆」展開用；2. 點到帳戶卡／子帳戶球／分類圖示時播一次小動畫（WAAPI，播完自動回原狀）。
 * 系統開了減少動態時兩者都不做。回傳解除函式。
 */
export function installTapFx(): () => void {
  if (typeof document === 'undefined') return () => {};
  const onDown = (e: PointerEvent) => {
    try {
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      if (prefersReducedMotion()) return;
      const btn = t.closest('button, [role="button"], .card, .ball, a');
      if (btn) {
        const r = btn.getBoundingClientRect();
        lastTap = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: Date.now() };
      }
      const style = document.documentElement.dataset.style ?? 'glass';
      for (const p of POP_TARGETS) {
        const box = t.closest(p.box);
        if (!box) continue;
        const icon = box.querySelector(p.icon);
        if (!icon || typeof (icon as HTMLElement).animate !== 'function') return;
        playPop(icon, style); // 分類動整個圖示底（沒有 data-ic ＝預設彈跳）；帳戶／球動 svg（依 data-ic 分種類）
        return;
      }
    } catch { /* 動畫失敗不影響操作 */ }
  };
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  return () => document.removeEventListener('pointerdown', onDown, { capture: true });
}

// ---------------- 捲動區上下緣淡出 ----------------
/** 要淡出的捲動容器（只有目前顯示的那一頁；其他頁不加，省一塊全螢幕 mask 圖層）。淡出高度在 config GLASS.edgeFadePx */
const FADE_SELECTORS = '.page[aria-hidden="false"], .todo-list, .home-recent .recent-list';

/** 依捲動位置算出上／下要淡出幾 px（內容沒溢出＝null，不加 mask）。純函式，方便測試 */
export function edgeFadeFor(top: number, client: number, scroll: number, fadePx: number): { ft: number; fb: number } | null {
  if (scroll <= client + 2) return null;
  return { ft: top > 2 ? fadePx : 0, fb: top + client < scroll - 2 ? fadePx : 0 };
}

function updateFade(el: HTMLElement, fadePx: number) {
  const f = edgeFadeFor(el.scrollTop, el.clientHeight, el.scrollHeight, fadePx);
  if (!f) {
    if (el.classList.contains('fade-y')) { el.classList.remove('fade-y'); el.style.removeProperty('--ft'); el.style.removeProperty('--fb'); }
    return;
  }
  el.classList.add('fade-y');
  const ft = f.ft + 'px', fb = f.fb + 'px';
  if (el.style.getPropertyValue('--ft') !== ft) el.style.setProperty('--ft', ft);
  if (el.style.getPropertyValue('--fb') !== fb) el.style.setProperty('--fb', fb);
}

/**
 * 全 App 只裝一次：捲動時（capture、passive）與畫面內容變動時（MutationObserver，rAF 合併）更新淡出狀態。
 * 沒溢出的容器不會有 mask；到頂／到底那一側不淡。回傳解除函式。
 */
export function installEdgeFade(fadePx: number): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
  let raf = 0;
  const all = () => {
    raf = 0;
    document.querySelectorAll<HTMLElement>('.fade-y').forEach((e) => { if (!e.matches(FADE_SELECTORS)) { e.classList.remove('fade-y'); e.style.removeProperty('--ft'); e.style.removeProperty('--fb'); } });
    document.querySelectorAll<HTMLElement>(FADE_SELECTORS).forEach((e) => updateFade(e, fadePx));
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(all); };
  const onScroll = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (t && t.matches && t.matches(FADE_SELECTORS)) updateFade(t, fadePx);
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', schedule);
  const mo = new MutationObserver(schedule);
  const root = document.getElementById('app') ?? document.body;
  mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-hidden'] });
  schedule();
  return () => {
    document.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('resize', schedule);
    mo.disconnect();
  };
}
