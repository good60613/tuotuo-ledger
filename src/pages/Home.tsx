import { useLayoutEffect, useEffect, useRef, useState } from 'preact/hooks';
import { PageLayout } from '../components/PageLayout';
import { useAppState, setState, openOverlay, showToast, jumpPage, TODO_PAGE, pageIndex, getState, updateData } from '../store';
import { touchesAccount, allBalances, spendableTotal, totals, periodKey, dayKey, pendingBudgetByAccount, pendingBudgetTotal, pendingOwedTotal, dailyAllowance, todayQuota } from '../data/calc';
import { dailyAvgOn } from '../features';
import { bankAccounts, accountName } from '../selectors';
import { ballDropTarget, OpError } from '../data/ops';
import { canReassign, reassignAccount, restoreTxs, shownAccountId } from '../data/reassign';
import { KIND_LABEL, type Account, type AccountKind } from '../data/types';
import { AccountCard } from '../components/AccountCard';
import { Balls } from '../components/Balls';
import { SideNotes, type SideNote } from '../components/SideNotes';
import type { DropTarget } from '../gestures/cardDrag';
import { money, mdLabel, weekday } from '../format';
import { TxCard, type LongPressAt } from '../components/TxList';
import { openTx, quickEntry, clearSampleAndStart, askDeleteTxs } from '../actions';
import { pickQuoteMood } from '../quotes';
import { tapCounter, quoteEgg } from '../eggs';
import { coinSrc, resolveCoin, type CoinPick } from '../coins';
import { HOME, HOME_SUM, BOTTOM_BAR, DAILY_QUOTA, EGG } from '../config';
import { Icon } from '../components/Icon';
import { LottieIcon } from '../components/LottieIcon';
import { AmountFlash } from '../components/AmountFlash';
import { CloudBar } from '../components/CloudBar';
import { openRing, ringOpen, type Ring } from '../gestures/ring';
import type { Transaction } from '../data/types';

/**
 * 最近紀錄：依發生時間由新到舊。
 * 4.1：還沒到日子的（例如下個月才扣款的預算）排在今天的紀錄後面、昨天的前面，不擠在最上面。
 */
export function recentTxs(txs: Transaction[], n: number, now: Date = new Date()): Transaction[] {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const today0 = tomorrow - 86400000;
  // 未來的放在「今天 0 點前一點點」的位置；同樣是未來的，近的在前
  const key = (t: Transaction) => {
    const x = Date.parse(t.occurredAt);
    return x >= tomorrow ? today0 - 1 - (x - tomorrow) / 1e6 : x;
  };
  return [...txs].sort((a, b) => key(b) - key(a) || b.createdAt.localeCompare(a.createdAt)).slice(0, n);
}

export function HomePage() {
  const s = useAppState();
  const d = s.data;
  const bal = allBalances(d);
  const budgetBy = pendingBudgetByAccount(d);
  const budgetSum = pendingBudgetTotal(d);
  const owedSum = pendingOwedTotal(d);
  const now = new Date();
  const m = totals(d, { period: periodKey(now, d.settings.settleDay) });
  const t = totals(d, { day: dayKey(now) });
  const [lifted, setLifted] = useState<Account | null>(null);
  /** 4.2 首頁「記一筆」的 Lottie 點擊動畫 */
  const [addPlay, setAddPlay] = useState(0);
  /** 2.4：拿起的是小帳戶球（只能放到紀錄上）；lifted 是那顆球的預設帳戶（可能沒有） */
  const [liftBall, setLiftBall] = useState<string | null>(null);
  const [hover, setHover] = useState<DropTarget | null>(null);
  const lifting = !!lifted || !!liftBall;
  /** 3.6.4 長按帳戶卡時彈出的環形選單（3.6.5 改用共用的 gestures/ring.ts；拿起小帳戶球時沒有） */
  const ringRef = useRef<Ring | null>(null);
  const liftName = lifted?.name ?? (liftBall ? KIND_LABEL[liftBall as AccountKind] : '');

  // 2.4 拖拖小語：每次回到首頁（換頁回來、關掉記帳頁等畫面回來）換一句
  const onHome = s.page === pageIndex('首頁') && s.overlays.length === 0;
  const [quote, setQuote] = useState(() => pickQuoteMood(d));
  useEffect(() => {
    if (onHome) setQuote(pickQuoteMood(getState().data));
  }, [onHome]);

  // 3.6 點小語立即換一句；一直連點有彩蛋
  const quoteTaps = useRef(tapCounter());
  const quoteEnding = useRef<ReturnType<typeof setTimeout>>();
  const stopEnding = () => {
    clearTimeout(quoteEnding.current);
    quoteEnding.current = undefined;
  };
  useEffect(() => stopEnding, [onHome]);
  const tapQuote = () => {
    if (quoteEnding.current !== undefined) return; // 「歸零」那兩秒內先不理
    const n = quoteTaps.current.tap();
    const egg = quoteEgg(n);
    if (egg === null) {
      setQuote((q) => {
        let next = pickQuoteMood(getState().data);
        for (let i = 0; i < 10 && next.text === q.text; i++) next = pickQuoteMood(getState().data);
        return next;
      });
      return;
    }
    setQuote((q) => ({ ...q, text: egg }));
    if (n >= EGG.quoteEnd) {
      quoteTaps.current.reset();
      quoteEnding.current = setTimeout(() => {
        quoteEnding.current = undefined;
        setQuote((q) => ({ ...q, text: EGG.quoteAfterEnd }));
      }, EGG.quoteEndDelayMs);
    }
  };

  const ballFirst = (kind: string) => ballDropTarget(d, kind as AccountKind);
  const banks = bankAccounts(d);

  // ---- 版面：卡片區最多 3 排，超過在卡片區內捲動；最近紀錄依剩餘空間決定筆數 ----
  const cardsRef = useRef<HTMLDivElement>(null);
  const recentRef = useRef<HTMLDivElement>(null);
  const liftedRef = useRef(false);
  liftedRef.current = lifting;
  const [cardsMax, setCardsMax] = useState<number | null>(null);
  const [recentN, setRecentN] = useState(0);
  // 3.6.5 最近紀錄收合（見下面 expand／collapse）：foldH＝展開時紀錄框往上蓋多高；foldPhase：none／up／closing
  const [foldH, setFoldH] = useState<number | null>(null);
  const [foldPhase, setFoldPhase] = useState<'none' | 'up' | 'closing'>('none');
  const foldRef = useRef(false);
  const foldHRef = useRef(foldH);
  foldHRef.current = foldH;
  const foldPhaseRef = useRef(foldPhase);
  foldPhaseRef.current = foldPhase;
  const cardRows = Math.ceil(banks.length / 2);
  // 3.6.4 螢幕太矮、最近紀錄放不到 recentMinRows 筆時，帳戶區自動變矮（在帳戶區裡捲動）
  const scrollable = banks.length > HOME.maxCardRows * 2 || (cardsMax !== null && cardRows > 1);
  useLayoutEffect(() => {
    const measure = () => {
      const cardsEl = cardsRef.current;
      const first = cardsEl?.querySelector('.card') as HTMLElement | null;
      const box = recentRef.current;
      const listAvail = box ? box.clientHeight - BOTTOM_BAR.navInsetPx - HOME.recentHeadPx - HOME.recentPadPx - HOME.quoteRowPx : 0;
      // 拿起時中間區換成放置區、收起時帳戶區看不到：這兩種時候不重算帳戶區高度
      if (first && cardsEl && !liftedRef.current && !foldRef.current) {
        const rowsH = (n: number) => first.offsetHeight * n + HOME.cardGapPx * (n - 1);
        const natural = rowsH(cardRows);
        const base = rowsH(Math.min(cardRows, HOME.maxCardRows));
        // 帳戶區是正常高度（base）時，最近紀錄有多少空間；不夠 recentMinRows 筆就把差的從帳戶區扣
        const availAtBase = listAvail - (base - cardsEl.offsetHeight);
        const deficit = HOME.recentMinRows * HOME.recentRowPx + 4 - availAtBase; // 多留 4px，免得最後一列被切到
        const cap = deficit > 0 ? Math.max(first.offsetHeight, base - deficit) : base;
        setCardsMax(cap < natural ? Math.round(cap) : null);
      }
      // 2.4：扣掉最底下小語列的高度；用 floor 只放得下的整列，最後一列不會被外框切到
      // 3.6.4 收起帳戶區時紀錄框長高，筆數上限放寬到整個框
      if (box && !liftedRef.current) setRecentN(Math.max(0, Math.min(foldRef.current ? HOME.recentMax : HOME.recentCount, Math.floor(listAvail / HOME.recentRowPx))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (recentRef.current) ro.observe(recentRef.current);
    if (cardsRef.current) ro.observe(cardsRef.current);
    return () => ro.disconnect();
  }, [banks.length, scrollable]);
  // 2.5：框內可以上下滑，最多 recentMax 筆；框的高度固定是 recentN 筆（拿起時放置區佔小語列的位置，高度不變）
  // 4.1 長按（拿起）帳戶卡時，下方改成只看這個帳戶的最近紀錄
  const recent = recentTxs(lifted && !liftBall ? d.transactions.filter((x) => touchesAccount(x, lifted.id)) : d.transactions, HOME.recentMax, now);
  const listRef = useRef<HTMLDivElement>(null);
  // 回到首頁時捲回最上面（新記的那筆在最上面）
  useEffect(() => {
    if (onHome && listRef.current) listRef.current.scrollTop = 0;
  }, [onHome]);
  // 3.6.5 最近紀錄收合：往上滑就展開（紀錄框整塊往上蓋住帳戶區）；展開後滑到最上面再往下拉就收回。
  // 不再用計時自動縮回。動畫只動 transform（WAAPI），版面只在開始／結束各變一次，手機上比較順。
  const acctsRef = useRef<HTMLDivElement>(null);
  const liftingRef = useRef(lifting);
  liftingRef.current = lifting;
  const foldAnim = useRef<Animation | null>(null);
  const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const expand = () => {
    if (foldRef.current || !acctsRef.current) return;
    const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--home-gap')) || HOME.gapPx;
    foldRef.current = true;
    setFoldH(acctsRef.current.offsetHeight + gap);
    setFoldPhase('up');
  };
  const collapse = () => {
    if (foldPhaseRef.current !== 'up' || foldH === null) return;
    const el = recentRef.current;
    setFoldPhase('closing');
    if (!el || reduce()) return finishCollapse();
    foldAnim.current?.cancel();
    const a = el.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${foldHRef.current}px)` }], {
      duration: HOME.recentFoldMs,
      easing: 'cubic-bezier(.4, 0, .2, 1)',
      fill: 'forwards',
    });
    foldAnim.current = a;
    a.onfinish = finishCollapse;
    // 保險：動畫沒跑完（例如切到背景）時間到也收好
    setTimeout(() => foldPhaseRef.current === 'closing' && finishCollapse(), HOME.recentFoldMs + 150);
  };
  const finishCollapse = () => {
    foldRef.current = false;
    setFoldH(null);
    setFoldPhase('none');
  };
  // 展開：版面一次到位（紀錄框變高、往上蓋），再從原來的位置滑上去；收回結束時拿掉動畫（同一幀換回原版面）
  useLayoutEffect(() => {
    const el = recentRef.current;
    if (!el) return;
    if (foldPhase === 'none') {
      foldAnim.current?.cancel();
      foldAnim.current = null;
    } else if (foldPhase === 'up' && foldH !== null && !foldAnim.current && !reduce()) {
      const a = el.animate([{ transform: `translateY(${foldH}px)` }, { transform: 'translateY(0)' }], {
        duration: HOME.recentFoldMs,
        easing: 'cubic-bezier(.2, 0, 0, 1)',
      });
      foldAnim.current = a;
      a.onfinish = () => {
        if (foldAnim.current === a) foldAnim.current = null;
      };
    }
  }, [foldPhase, foldH]);
  useEffect(() => {
    if (!onHome && foldRef.current) finishCollapse();
  }, [onHome]);
  const foldFns = useRef({ expand, collapse });
  foldFns.current = { expand, collapse };
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let y0 = 0;
    let anchor: number | null = null;
    const busy = () => liftingRef.current || ringOpen();
    const start = (e: TouchEvent) => {
      y0 = e.touches[0]?.clientY ?? 0;
      anchor = null;
    };
    const move = (e: TouchEvent) => {
      if (busy()) return;
      const y = e.touches[0]?.clientY ?? 0;
      if (!foldRef.current) {
        // 手指往上滑（看更舊的）而且紀錄還有沒露出來的 → 展開
        if (y0 - y > HOME.foldStartPx && el.scrollHeight > el.clientHeight + 1) foldFns.current.expand();
        return;
      }
      // 已展開：到最上面了還繼續往下拉 → 收回
      if (el.scrollTop > 0) {
        anchor = null;
        return;
      }
      if (anchor === null) anchor = y;
      if (y - anchor > HOME.foldPullPx) foldFns.current.collapse();
    };
    const wheel = (e: WheelEvent) => {
      if (busy()) return;
      if (e.deltaY > 0 && !foldRef.current && el.scrollHeight > el.clientHeight + 1) foldFns.current.expand();
      else if (e.deltaY < 0 && foldRef.current && el.scrollTop <= 0) foldFns.current.collapse();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('wheel', wheel);
    };
  }, []);
  // 拿起帳戶卡／球時：手指靠近紀錄框上下緣就自動捲動，才拖得到框外的紀錄
  useEffect(() => {
    if (!lifting) return;
    let y = -1, x = -1, raf = 0;
    const mv = (e: PointerEvent) => { x = e.clientX; y = e.clientY; };
    const tick = () => {
      const el = listRef.current;
      if (el && y >= 0) {
        const r = el.getBoundingClientRect();
        if (x >= r.left && x <= r.right) {
          if (y >= r.top - HOME.recentEdgePx && y < r.top + HOME.recentEdgePx) el.scrollTop -= HOME.recentScrollPx;
          else if (y > r.bottom - HOME.recentEdgePx && y <= r.bottom + HOME.recentEdgePx) el.scrollTop += HOME.recentScrollPx;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', mv);
    raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('pointermove', mv); cancelAnimationFrame(raf); };
  }, [lifting]);

  const hint = (() => {
    if (!lifting) return '';
    if (!hover) return liftBall ? '拖到紀錄上 ＝ 改成這個帳戶；空白處 ＝ 取消' : '放到空白處 ＝ 取消';
    if (hover.kind === 'tx') {
      const tx = d.transactions.find((x) => x.id === hover.id);
      if (!lifted) return `還沒有「${liftName}」帳戶`;
      if (tx && shownAccountId(d, tx) === lifted.id) return '已經是這個帳戶';
      return `放開 ＝ 這筆改成 ${lifted.name}`;
    }
    if (!lifted) return '';
    switch (hover.kind) {
      case 'expense':
        return `放開 ＝ 記一筆支出（${lifted.name}）`;
      case 'income':
        return `放開 ＝ 記一筆收入（${lifted.name}）`;
      case 'transfer':
        return `放開 ＝ 從 ${lifted.name} 轉帳`;
      case 'account':
        return hover.id === lifted.id ? '放回原位 ＝ 取消' : `放開 ＝ 轉帳 ${lifted.name} → ${accountName(d, hover.id)}`;
      case 'ball': {
        const a = ballFirst(hover.ballKind);
        return a ? `放開 ＝ 轉帳 ${lifted.name} → ${a.name}` : `還沒有「${KIND_LABEL[hover.ballKind as AccountKind]}」帳戶`;
      }
    }
  })();

  // 點一下卡片：進明細頁並切到該帳戶
  const onTap = (acc: Account, target?: EventTarget | null) => {
    // 4.1 點卡片上的「預」標：直接到待辦的預算分頁
    if (target instanceof Element && target.closest('.card-budget')) {
      setState({ todoTab: 'budget' });
      jumpPage(TODO_PAGE);
      return;
    }
    setState({ detail: { accountId: acc.id, categoryId: null, day: null, period: null } });
    jumpPage(pageIndex('明細'));
  };

  /** 2.4：改那筆的帳戶。不跳確認，提示條給〔復原〕；同一個帳戶不做事 */
  const reassign = (acc: Account | null, txId: string, kindLabel: string) => {
    if (!acc) {
      showToast(`還沒有「${kindLabel}」帳戶，請到設定新增`);
      return;
    }
    try {
      const r = reassignAccount(getState().data, txId, acc.id);
      if (!r) return;
      updateData(() => r.data);
      showToast(`已改成 ${acc.name}`, () => {
        updateData((x) => restoreTxs(x, r.olds));
        showToast('已復原');
      });
    } catch (e) {
      showToast(e instanceof OpError ? e.message : '改帳戶失敗');
    }
  };

  const ballDrag = {
    onLift: (kind: string) => {
      setLiftBall(kind);
      setLifted(ballFirst(kind) ?? null);
      setHover(null);
      setState({ dragging: true });
    },
    onHover: setHover,
    onDrop: (kind: string, target: DropTarget) => {
      if (target.kind === 'tx') reassign(ballFirst(kind) ?? null, target.id, KIND_LABEL[kind as AccountKind]);
    },
    onEnd: () => {
      setLiftBall(null);
      setLifted(null);
      setHover(null);
      setState({ dragging: false });
    },
  };

  /** 3.6.4／3.6.5 長按帳戶卡的環形選單：收入、支出、轉帳（放開後點；0.4.2 起一拖卡片就收掉） */
  const openCardRing = (acc: Account, rect: DOMRect): Ring =>
    openRing({
      place: { kind: 'side', rect },
      items: [
        { key: 'income', label: '收入', icon: 'plus', tone: 'income', drop: 'income' },
        { key: 'expense', label: '支出', icon: 'minus', tone: 'expense', drop: 'expense' },
        { key: 'transfer', label: '轉帳', icon: 'arrow-left-right', tone: 'transfer', drop: 'transfer' },
      ],
      onPick: (k) => {
        if (k === 'transfer') openOverlay({ kind: 'entry', mode: 'transfer', accountId: acc.id, toAccountId: null });
        else openOverlay({ kind: 'entry', mode: k as 'income' | 'expense', accountId: acc.id });
      },
    });
  const closeCardRing = () => {
    ringRef.current?.close();
    ringRef.current = null;
  };

  /** 3.6.5 長按最近紀錄的一筆：編輯、刪除 */
  const onRecentHold = (tx: Transaction, at: LongPressAt) => {
    const r = openRing({
      place: { kind: 'point', x: at.x, y: at.y },
      items: [
        { key: 'edit', label: '編輯', icon: 'pencil', tone: 'edit' },
        { key: 'delete', label: '刪除', icon: 'trash-2', tone: 'delete' },
      ],
      onPick: (k) => (k === 'edit' ? openTx(tx) : void askDeleteTxs([tx.id])),
    });
    setState({ dragging: true });
    r.track(at.pointerId, () => setState({ dragging: false }));
  };

  const onDrop = (acc: Account, target: DropTarget) => {
    closeCardRing();
    if (target.kind === 'tx') {
      reassign(acc, target.id, '');
    } else if (target.kind === 'expense' || target.kind === 'income') {
      openOverlay({ kind: 'entry', mode: target.kind, accountId: acc.id });
    } else if (target.kind === 'transfer') {
      openOverlay({ kind: 'entry', mode: 'transfer', accountId: acc.id, toAccountId: null });
    } else if (target.kind === 'account') {
      openOverlay({ kind: 'entry', mode: 'transfer', accountId: acc.id, toAccountId: target.id });
    } else {
      const to = ballFirst(target.ballKind);
      if (!to) {
        showToast(`還沒有「${KIND_LABEL[target.ballKind as AccountKind]}」帳戶，請到設定新增`);
        return;
      }
      openOverlay({ kind: 'entry', mode: 'transfer', accountId: acc.id, toAccountId: to.id });
    }
  };

  // 剩餘可用右側小字欄：預算、朋友付（同樣式、同位置；開關關掉時未還的朋友付仍顯示）
  const sideItems: SideNote[] = [];
  if (budgetSum > 0) {
    sideItems.push({
      key: 'budget',
      label: '預算',
      amount: budgetSum,
      tone: 'budget',
      onClick: () => {
        setState({ todoTab: 'budget' });
        jumpPage(TODO_PAGE);
      },
    });
  }
  if (owedSum > 0) {
    sideItems.push({
      key: 'owed',
      label: '先欠',
      amount: owedSum,
      tone: 'owed',
      onClick: () => {
        setState({ todoTab: 'owed' });
        jumpPage(TODO_PAGE);
      },
    });
  }

  // 2.6：剩餘可用、平均／日、右側小字欄三塊放不下時（金額很大、字體較寬），一起等比例縮小，不切字
  const sumTopRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const top = sumTopRef.current;
    if (!top) return;
    const fit = () => {
      top.style.setProperty('--amt-k', '1');
      for (let i = 0; i < 3; i++) {
        const kids = [...top.children] as HTMLElement[];
        const gap = parseFloat(getComputedStyle(top).columnGap) || 0;
        const need = kids.reduce((s, c) => s + c.scrollWidth, 0) + gap * (kids.length - 1);
        const k = parseFloat(top.style.getPropertyValue('--amt-k')) || 1;
        if (need <= top.clientWidth) break;
        top.style.setProperty('--amt-k', String(Math.max(HOME_SUM.minFitK, Math.floor(k * (top.clientWidth / need) * 0.98 * 100) / 100)));
      }
      // 本月、今日那一列也一樣：任一欄放不下就兩欄一起縮（字比較寬的字體會用到）
      const rows = top.parentElement?.querySelector<HTMLElement>('.sum-rows');
      if (rows) {
        rows.style.setProperty('--row-k', '1');
        const r = Math.min(1, ...[...rows.querySelectorAll<HTMLElement>('.sum-vals')].map((v) => (v.clientWidth / v.scrollWidth) * 0.98));
        if (r < 1) rows.style.setProperty('--row-k', String(Math.max(HOME_SUM.minFitK, Math.floor(r * 100) / 100)));
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(top);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      ro.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  });

  const spendable = spendableTotal(d);
  // 小＝即時的平均／日；大＝今日額度（4.1：每天 0 點的 $/日 為起點，之後支出扣、收入加）
  const avg = dailyAvgOn(d.settings) ? dailyAllowance(spendable, now, d.settings.settleDay) : null;
  const quota = avg === null ? null : todayQuota(d, now);
  const sumVars = {
    '--sum-avg': `${HOME.sum.avgPx}px`,
    '--amt-budget': `${HOME.amount.budgetPx}px`,
    '--amt-k': '1',
    '--sum-mini': `${DAILY_QUOTA.miniPx}px`,
    '--sum-gap': `${HOME_SUM.gapPx}px`,
    '--sum-big': `${HOME.sum.bigPx}px`,
    '--sum-label': `${HOME.sum.labelPx}px`,
    '--sum-row': `${HOME.sum.rowPx}px`,
  } as Record<string, string>;
  // 本月、今日：支出（紅）與收入（綠）；數字都用上面已算好的 m、t
  // 4.1 沒有收支：只顯示淡淡的 $0，不帶正負號
  const pair = (x: { expense: number; income: number }) =>
    x.expense === 0 && x.income === 0 ? (
      <div class="sum-vals">
        <span class="sum-zero">{money(0)}</span>
      </div>
    ) : (
      <div class="sum-vals">
        <span class="expense">-{money(x.expense)}</span>
        <span class="income">+{money(x.income)}</span>
      </div>
    );

  return (
    <PageLayout
      class={`home${lifted ? ' lifting' : ''}`}
      head={
        <>
          <header class="home-head">
            <div class="home-title">記一下</div>
            {/* 3.0：還是範例資料時提醒，可以一鍵清空開始記自己的 */}
            {d.settings.sample && (
              <button class="sample-chip" onClick={() => void clearSampleAndStart()}>
                範例資料<span class="sample-chip-x">清空</span>
              </button>
            )}
            <div class="home-date muted">
              {mdLabel(now)} {weekday(now)}
            </div>
          </header>

          {/* 3.5 雲端備份斷線提示（放在最上方，避開拖球、拖紀錄的區域） */}
          <CloudBar cloud={s.cloud} />

          {/* 剩餘可用大卡（毛玻璃） */}
          <div class="home-sum glass" style={sumVars}>
            <div class="sum-top" ref={sumTopRef}>
              <div class="sum-main">
                <div class="sum-label">剩餘可用</div>
                <div class="sum-big-row">
                  <div class="sum-big">{money(spendable)}</div>
                  {avg !== null && <span class={`sum-mini${avg < 0 ? ' neg' : ''}`}>{money(avg)}{DAILY_QUOTA.miniSuffix}</span>}
                </div>
              </div>
              {/* 3.6 今日額度（原本平均／日的位置；跟小的平均／日同一個設定開關） */}
              {quota !== null && (
                <div class="sum-avg">
                  <div class="sum-label">{DAILY_QUOTA.title}</div>
                  <div class={`sum-avg-val${quota < 0 ? ' neg' : ''}`}>{money(quota)}</div>
                </div>
              )}
              {sideItems.length > 0 && <div class="amt-divider" />}
              <SideNotes items={sideItems} />
            </div>
            <div class="sum-rows">
              {/* 3.6 剛記的那一筆：浮在上下兩列的分隔線上 */}
              {s.amountFlash?.page === '首頁' && s.overlays.length === 0 && <AmountFlash key={s.amountFlash.id} flash={s.amountFlash} />}
              <div class="sum-col">
                <span class="sum-label">本月</span>
                {pair(m)}
              </div>
              <div class="sum-col">
                <span class="sum-label">今日</span>
                {pair(t)}
              </div>
            </div>
          </div>
        </>
      }
    >
      {/* 3.6.4 帳戶區（卡片＋小帳戶球）：在最近紀錄裡滑動時收起，讓紀錄框往上長 */}
      <div ref={acctsRef} class={`home-accts${foldPhase === 'up' ? ' folded' : ''}`} style={{ '--fold-ms': `${HOME.recentFoldMs}ms` }}>
      <div class="home-accts-in">
      <div
        ref={cardsRef}
        class={`cards${scrollable ? ' scrollable' : ''}`}
        style={cardsMax ? { maxHeight: `${cardsMax}px` } : undefined}
      >
        {banks.map((a) => (
          <AccountCard
            key={a.id}
            account={a}
            balance={bal.get(a.id) ?? 0}
            budget={budgetBy.get(a.id) ?? 0}
            onTap={onTap}
            onLift={(acc) => {
              setLifted(acc);
              setHover(null);
              const el = cardsRef.current?.querySelector(`[data-drop="account:${acc.id}"]`);
              if (el) ringRef.current = openCardRing(acc, el.getBoundingClientRect());
              setState({ dragging: true });
            }}
            onHover={setHover}
            // 0.4.2 開始拖卡片就收掉三顆球，不擋路；沒移動就放開才留著給人點
            onDragStart={() => {
              ringRef.current?.dismiss();
              ringRef.current = null;
            }}
            onDrop={onDrop}
            onEnd={() => {
              // 放開了：放在球或別張卡上會在 onDrop 收掉；沒放到東西 → 球留著浮動、可以點
              const r = ringRef.current;
              if (r) setTimeout(() => {
                if (ringRef.current === r) ringRef.current = null;
                r.float();
              }, 0);
              setLifted(null);
              setHover(null);
              setState({ dragging: false });
            }}
          />
        ))}
        {banks.length === 0 && <div class="empty">還沒有一般帳戶，請到「設定」新增</div>}
      </div>

      <Balls data={d} droppable drag={ballDrag} />
      </div>
      </div>


      {/* 最近紀錄：實心卡，貼在導覽列上方、填滿剩下的高度。
          2.4：每列用明細頁的紀錄列；拿起帳戶卡時上方出現一排「支出／收入」放置區，下面的紀錄可當放置目標（改帳戶） */}
      <div
        class={`home-recent${foldH !== null ? ' folded' : ''}`}
        ref={recentRef}
        style={{ minHeight: `${HOME.dropZoneMinPx + HOME.dragHintPx}px`, '--fold-h': `${foldH ?? 0}px` }}
      >
        <div
          class="recent-card"
          style={{
            '--recent-head': `${HOME.recentHeadPx}px`,
            '--recent-pad': `${HOME.recentPadPx}px`,
            '--recent-row': `${HOME.recentRowPx}px`,
            '--recent-card': `${HOME.recentCardPx}px`,
            '--quote-row': `${HOME.quoteRowPx}px`,
            '--lift-zone': `${HOME.liftZonePx}px`,
          } as Record<string, string>}
        >
          {lifting ? (
            <div class="recent-head drag-hint show">{hint}</div>
          ) : (
            <div class="recent-head">
              <b>最近紀錄</b>
              {recent.length > recentN && <span class="muted small">滑動看更多</span>}
            </div>
          )}
          {lifting && !liftBall && (
            <div class="home-zones lift">
              <div class="drop-zone zone-expense" data-drop="expense">
                <span class="zone-icon"><Icon name="minus" size={20} /></span>支出
              </div>
              <div class="drop-zone zone-income" data-drop="income">
                <span class="zone-icon"><Icon name="plus" size={20} /></span>收入
              </div>
            </div>
          )}
          <div class="recent-list" ref={listRef} style={{ maxHeight: `${recentN * HOME.recentRowPx}px` }}>
            {recent.map((x) => (
              <div key={x.id} class={`recent-slot${canReassign(x) ? '' : ' no-drop'}`} data-drop={canReassign(x) ? `tx:${x.id}` : undefined}>
                <TxCard data={d} t={x} onTap={openTx} selectable={false} withDay onLongPress={onRecentHold} />
              </div>
            ))}
            {recent.length === 0 && <div class="recent-empty muted small">還沒有紀錄</div>}
          </div>
          {!lifting && (
            <div class="quote-row">
              <button class="quote-tap" onClick={tapQuote} aria-label="換一句小語">
                <img class="quote-logo" src={coinSrc(resolveCoin(d.settings.coinHome as CoinPick | undefined, quote.mood))} alt="" />
                <span class="quote-text">{quote.text}</span>
              </button>
              <button class="quote-quick" onPointerDown={() => setAddPlay((n) => n + 1)} onClick={() => quickEntry(null)}>
                <LottieIcon name="fab-add" icon="plus" size={16} play={addPlay} /> 記一筆
              </button>
            </div>
          )}
        </div>
      </div>
    </PageLayout>
  );
}
