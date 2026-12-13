// 時間軸明細列表：明細頁、待辦頁共用。
import { catBg } from './CatIcon';
import { Icon } from './Icon';
import { colorOf } from '../categoryStyle';
import type { AppData, Transaction } from '../data/types';
import { statEffect, kindLookup, dayKey } from '../data/calc';
import { accountName, categoryOf } from '../selectors';
import { ACCOUNT_KIND_ICON } from '../icons';
import { money, mdLabel, weekday, hm, shortDay } from '../format';
import { GESTURE } from '../config';
import { vibrate } from '../gestures/haptics';
import { blockClicks } from '../gestures/guard';
import { displayExpr } from '../calcExpr';
import { prevBalanceOf, type PrevBalanceTable } from '../data/prevBalance';
import { useEffect, useRef } from 'preact/hooks';
import { attachTxDrag, type TxDragOptions } from '../gestures/txDrag';

interface Props {
  data: AppData;
  txs: Transaction[];
  onTap: (t: Transaction) => void;
  /** 多選模式 */
  selected?: Set<string>;
  empty?: string;
  /** 長按一筆（待辦頁用來進入多選） */
  onLongPress?: (t: Transaction, at: LongPressAt) => void;
  /** 2.3 記帳前餘額查表（明細頁給；不給＝不顯示） */
  prevBal?: PrevBalanceTable | null;
  /** 2.5 明細頁：長按拖曳換位置／拖去刪除／長按放開進多選（不給＝沒有這些手勢） */
  drag?: TxDragOptions;
  /** 每天小計：'expense'＝收、支各一個（預設，現行）；'net'＝只顯示淨額（收入－支出，正綠負紅） */
  daySum?: 'expense' | 'net';
  /** 判斷哪些紀錄要標紅（預算逾期用）；不給＝都不標 */
  isOverdue?: (t: Transaction) => boolean;
}

/** 長按判斷：時間與移動門檻沿用 config.ts 的手勢設定 */
// 狀態放在外面：長按觸發後畫面會重畫，放在函式裡會被重設（同時只會有一根手指在按）
let lpTimer: ReturnType<typeof setTimeout> | undefined;
let lpX0 = 0, lpY0 = 0;
let lpFired = false;

/** 3.6.5 長按觸發時手指在哪（環形選單用：放球的位置、接手後續移動） */
export interface LongPressAt {
  x: number;
  y: number;
  pointerId: number;
}

function longPressHandlers(t: Transaction, cb?: (t: Transaction, at: LongPressAt) => void) {
  if (!cb) return {};
  const cancel = () => clearTimeout(lpTimer);
  return {
    onPointerDown: (e: PointerEvent) => {
      lpX0 = e.clientX;
      lpY0 = e.clientY;
      lpFired = false;
      cancel();
      const pointerId = e.pointerId;
      lpTimer = setTimeout(() => {
        lpFired = true;
        vibrate(GESTURE.liftVibrateMs);
        cb(t, { x: lpX0, y: lpY0, pointerId });
      }, GESTURE.longPressMs);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - lpX0, e.clientY - lpY0) > GESTURE.moveTolerancePx) cancel();
    },
    onPointerUp: () => {
      cancel();
      // 長按後放開手指的那一下，不要再算成點擊
      if (lpFired) blockClicks(GESTURE.afterDropCooldownMs);
      lpFired = false;
    },
    onPointerCancel: cancel,
    onPointerLeave: cancel,
  };
}

export function TxList({ data, txs, onTap, selected, empty, onLongPress, prevBal, drag, daySum, isOverdue }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const hasDrag = !!drag;
  const hasRows = txs.length > 0;
  useEffect(() => {
    if (!hasDrag || !hasRows || !rootRef.current) return;
    // 用 ref 拿最新的設定，手勢只需要掛一次
    return attachTxDrag(rootRef.current, {
      canDrag: (id) => dragRef.current?.canDrag(id) ?? false,
      onPick: (id) => dragRef.current?.onPick(id),
      onLift: () => dragRef.current?.onLift(),
      onEnd: () => dragRef.current?.onEnd(),
      onDrop: (id, s) => dragRef.current?.onDrop(id, s),
      onTrash: (id) => dragRef.current?.onTrash(id),
      onCantDrag: (id) => dragRef.current?.onCantDrag(id),
      ring: (id, x, y) => dragRef.current?.ring?.(id, x, y) ?? null,
    });
  }, [hasDrag, hasRows]);
  // 同一時間的兩筆：後記的在上面（和「記帳前餘額」的先後一致）
  const sorted = [...txs].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt));
  if (sorted.length === 0) return <div class="empty-list">{empty ?? '沒有紀錄'}</div>;

  const kindOf = kindLookup(data.accounts);
  const groups: { day: string; items: Transaction[] }[] = [];
  for (const t of sorted) {
    const k = dayKey(t.occurredAt);
    if (groups.length === 0 || groups[groups.length - 1].day !== k) groups.push({ day: k, items: [] });
    groups[groups.length - 1].items.push(t);
  }

  return (
    <div class="timeline" ref={rootRef}>
      {groups.map((g) => {
        const date = new Date(g.items[0].occurredAt);
        let inc = 0, exp = 0;
        for (const t of g.items) {
          const e = statEffect(t, kindOf);
          if (!e) continue;
          if (e.type === 'income') inc += e.amount;
          else exp += e.amount;
        }
        let lastHour = -1;
        return (
          <div class="day" key={g.day} data-day={g.day}>
            <div class="day-head">
              <span class="day-date">{mdLabel(date)} <span class="muted">{weekday(date)}</span></span>
              <span class="day-sum">
                {daySum === 'net' ? (
                  inc - exp !== 0 && <span class={inc - exp > 0 ? 'income' : 'expense'}>淨 {inc - exp > 0 ? '+' : '-'}{money(Math.abs(inc - exp))}</span>
                ) : (
                  <>
                    {inc > 0 && <span class="income">收 {money(inc)}</span>}
                    {exp > 0 && <span class="expense">支 {money(exp)}</span>}
                  </>
                )}
              </span>
            </div>
            {g.items.map((t) => {
              const d = new Date(t.occurredAt);
              const h = d.getHours();
              const mark = h !== lastHour;
              lastHour = h;
              return (
                <div class="tl-row" key={t.id} data-id={t.id}>
                  <div class="tl-axis">
                    {mark && <span class="tl-hour">{String(h).padStart(2, '0')}:00</span>}
                    <span class="tl-dot" />
                  </div>
                  <TxCard data={data} t={t} onTap={onTap} selected={selected?.has(t.id)} selectable={!!selected} onLongPress={onLongPress} prevBal={prevBal} overdue={!!isOverdue?.(t)} />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** 沒有分類的小帳戶紀錄（配息、費用、利息）的顯示 */
const SOURCE_LABEL: Record<string, [string, string]> = {
  'invest-dividend': ['banknote', '配息'],
  'invest-fee': ['receipt-text', '費用'],
  'saving-interest': ['coins', '利息'],
};

/** 一筆紀錄要顯示的圖示、標題、金額字串與樣式（TxCard 與首頁最近紀錄共用；只整理顯示，不算金額） */
export function txView(data: AppData, t: Transaction) {
  const acc = data.accounts.find((a) => a.id === (t.type === 'reimburse_in' ? t.toAccountId : t.accountId));
  let icon = '？', title = '', amt = '', cls = '';
  let bg: string | undefined;
  let fg: string | undefined;
  let catName: string | undefined;
  if (t.type === 'transfer') {
    icon = 'arrow-left-right';
    title = `${accountName(data, t.accountId)} ⇄ ${accountName(data, t.toAccountId)}`;
    amt = money(t.amount);
    cls = 'transfer';
  } else if (t.type === 'reimburse_in') {
    icon = 'undo-2';
    title = `${t.reimburseKind === 'advance' ? '先付收回' : '報帳入帳'} → ${accountName(data, t.toAccountId)}`;
    amt = '+' + money(t.amount);
    cls = 'reimb-in';
  } else if (t.type === 'owed_repay') {
    // 還朋友錢：從帳戶扣款；用一般帳戶還算支出（補強批）
    icon = 'corner-up-right';
    title = '還朋友錢';
    amt = '-' + money(t.amount);
    cls = acc?.kind === 'bank' ? 'expense' : 'transfer';
  } else if (t.type === 'adjust') {
    icon = 'scale';
    title = '校正';
    amt = (t.adjustDir === 'down' ? '-' : '+') + money(t.amount);
    cls = 'transfer';
  } else if (t.type === 'valuation') {
    icon = 'trending-up';
    title = '更新市值';
    amt = money(t.amount);
    cls = 'transfer';
  } else if (!t.categoryId && t.source && SOURCE_LABEL[t.source]) {
    icon = SOURCE_LABEL[t.source][0];
    title = SOURCE_LABEL[t.source][1];
    amt = (t.type === 'expense' ? '-' : '+') + money(t.amount);
    cls = t.type;
  } else {
    const c = categoryOf(data, t.categoryId);
    icon = c?.icon ?? '？';
    if (c) { bg = catBg(c.color); fg = colorOf(c.color); }
    catName = c?.name;
    title = c?.name ?? '（已刪除分類）';
    amt = (t.type === 'expense' || t.type === 'owed' ? '-' : '+') + money(t.amount);
    // 朋友付記帳當天不算支出（還錢那天才算），用灰色
    cls = t.type === 'owed' ? 'transfer' : t.type;
  }
  return { icon, title, amt, cls, bg, fg, acc, catName };
}

export function TxCard({ data, t, onTap, selected, selectable, onLongPress, prevBal, withDay, overdue }: { data: AppData; t: Transaction; onTap: (t: Transaction) => void; selected?: boolean; selectable: boolean; onLongPress?: (t: Transaction, at: LongPressAt) => void; prevBal?: PrevBalanceTable | null; /** 2.4 首頁：時間前面加「今天／昨天／11/18」 */ withDay?: boolean; /** 逾期（標紅） */ overdue?: boolean }) {
  const d = new Date(t.occurredAt);
  const { icon, title, amt, cls, bg, fg, acc } = txView(data, t);
  // 記帳前餘額：轉帳那列沒有帳戶欄位，這版先不顯示；不動餘額的（未付預算、先欠）查不到＝不顯示
  const prev = prevBal && acc && t.type !== 'transfer' ? prevBalanceOf(prevBal, t.id, acc.id) : undefined;
  // 報帳／預算標示：未結案＝彩色外框＋「報」「預」；結案＝拿掉外框，留淺色「已報」「已付」。色弱靠小字辨識
  let flag: { cls: string; text: string } | null = null;
  let frame = '';
  // 我先付、朋友付比照：未結案「墊」「借」＋外框；結案淺色「已收」「已還」
  if (t.reimbursable && t.reimburseKind === 'advance') {
    if (t.reimburseStatus === 'done') flag = { cls: 'done', text: '已收' };
    else {
      flag = { cls: 'advance', text: '先付' };
      frame = ' tag-advance';
    }
  } else if (t.type === 'owed') {
    if (t.owedStatus === 'paid') flag = { cls: 'done', text: '已還' };
    else {
      flag = { cls: 'owed', text: '先欠' };
      frame = ' tag-owed';
    }
  } else if (t.reimbursable) {
    if (t.reimburseStatus === 'done') flag = { cls: 'done', text: '已報' };
    else {
      flag = { cls: 'reimb', text: '報' };
      frame = ' tag-reimb';
    }
  } else if (t.budget) {
    if (t.budgetStatus === 'paid') flag = { cls: 'done', text: '已付' };
    else {
      flag = { cls: 'budget', text: '預' };
      frame = ' tag-budget';
    }
  }
  return (
    <button class={`tx-card${frame}${overdue ? ' overdue' : ''}${selected ? ' selected' : ''}`} data-tx={t.id} onClick={() => onTap(t)} {...longPressHandlers(t, onLongPress)}>
      {selectable && <span class={`check${selected ? ' on' : ''}`}>{selected ? <Icon name="check" size={14} /> : ''}</span>}
      <span class={`tx-icon ${cls}`} style={bg ? { background: bg, color: fg } : undefined}><Icon name={icon} size={20} /></span>
      <span class="tx-mid">
        <span class="tx-title">
          {title}
          {t.note && t.type !== 'reimburse_in' && <span class="tx-note"> · {t.note}</span>}
        </span>
        <span class="tx-sub">
          {withDay && <>{shortDay(d)} </>}{hm(d)}
          {t.type !== 'transfer' && acc && <> · <Icon name={ACCOUNT_KIND_ICON[acc.kind]} size={12} class="sub-kind-icon" /> {acc.name}{prev !== undefined && <span class="tx-prev">{money(prev)}</span>}</>}
          {t.type === 'adjust' && <span class="badge calib">不計收支</span>}
          {t.type === 'owed' && <> · 別人先付</>}
          {t.recurringId && !t.budget && <> · 定期</>}
          {t.calcExpr && <span class="tx-expr"> · {displayExpr(t.calcExpr)}</span>}
          {flag && <span class={`tx-flag ${flag.cls}`}>{flag.text}</span>}
          {t.budget && t.recurringKind && <span class="tx-flag fixed"><Icon name={t.recurringKind === 'charge' ? 'repeat' : 'calendar-clock'} size={10} />{t.recurringKind === 'charge' ? '扣款' : '定期'}</span>}
        </span>
      </span>
      <span class={`tx-amt ${cls}`}>{amt}</span>
    </button>
  );
}
