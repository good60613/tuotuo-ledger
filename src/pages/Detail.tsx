// 明細頁（右一）：時間軸列出每一筆。2.2：頂部浮動小條、底部篩選膠囊列（帳戶｜日期｜分類｜類型｜🔍）
import { useLayoutEffect, useState } from 'preact/hooks';
import { useAppState, setState, getState, updateData, showToast, pageIndex } from '../store';
import { JumpBack } from '../components/JumpBack';
import { AmountFlash } from '../components/AmountFlash';
import { useBackLayer } from '../backNav';
import { canMoveTx, slotTime, moveTx, type DropSlot } from '../data/txMove';
import { OpError } from '../data/ops';
import { shortDay, hm } from '../format';
import type { TxDragOptions } from '../gestures/txDrag';
import { totals, periodKey, periodRange, dayKey, touchesAccount, statEffect, kindLookup, inMainLedger } from '../data/calc';
import { Balls } from '../components/Balls';
import { TxList } from '../components/TxList';
import { BottomBar } from '../components/BottomBar';
import { CollapseHead } from '../components/CollapseHead';
import { FilterBar } from '../components/FilterBar';
import { PageLayout, Fab } from '../components/PageLayout';
import { matchSearch, matchType } from '../detailFilter';
import { openTx, quickEntry, askDeleteTxs } from '../actions';
import { openRing } from '../gestures/ring';
import { money } from '../format';
import { prevBalances } from '../data/prevBalance';
import { prevBalanceOn, detailCatGrid, detailDayNet } from '../features';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { CalibrateSheet } from './Sub';

export function DetailPage() {
  const s = useAppState();
  const d = s.data;
  // 篩選的帳戶若已被刪除，就當作「全部」
  const f = d.accounts.some((a) => a.id === s.detail.accountId) ? s.detail : { ...s.detail, accountId: null };
  const sd = d.settings.settleDay;
  const period = f.period ?? periodKey(new Date(), sd);
  const m = totals(d, { period, accountId: f.accountId });
  // 這一期結束的那天＝下一個結算日（例如「1/5」）
  const settleEnd = periodRange(period, sd).end;
  const settleText = `${settleEnd.getMonth() + 1}/${settleEnd.getDate()}`;
  const [showOpts, setShowOpts] = useState(false);
  // 4.2.2 篩選單一帳戶時可直接校正（投資標的用「更新市值」，不在這裡）
  const [calib, setCalib] = useState(false);
  const calibAcc = f.accountId ? d.accounts.find((x) => x.id === f.accountId && !(x.kind === 'invest' && x.subtype === 'holding')) ?? null : null;
  const kindOf = kindLookup(d.accounts);
  // 搜尋的範圍是全部月份，不受日期膠囊限制
  const q = (f.q ?? '').trim();
  // 0.4.1 搜尋字一改就捲回最上面，結果從摘要下方開始排（不沿用之前捲到一半的位置）
  useLayoutEffect(() => {
    if (!q) return;
    const page = document.querySelector('.page[data-page="明細"]');
    if (page) page.scrollTop = 0;
  }, [q]);

  const txs = d.transactions.filter(
    (t) =>
      (q ? matchSearch(d, t, q) : periodKey(t.occurredAt, sd) === period && (!f.day || dayKey(t.occurredAt) === f.day)) &&
      // 「全部帳戶」＝主帳：有碰到一般帳戶的紀錄（儲值同時出現在主帳和小帳戶子畫面）
      (f.accountId ? touchesAccount(t, f.accountId) : inMainLedger(t, kindOf)) &&
      (!f.categoryId || statEffect(t, kindOf)?.categoryId === f.categoryId) &&
      (!f.kind || matchType(t, f.kind)),
  );

  // ---- 2.5：拖曳換位置、拖去刪除、多選刪除 ----
  const [multi, setMulti] = useState<string[] | null>(null);
  const exitMulti = () => setMulti(null);
  useBackLayer(s.page === pageIndex('明細') && multi !== null, exitMulti);
  const toggle = (id: string) => setMulti((m) => (m ? (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]) : m));

  /** 確認後刪除（拖去垃圾桶、多選、長按選單共用；3.6.5 搬到 actions.ts）；刪完離開多選 */
  const askDelete = (ids: string[]) => askDeleteTxs(ids, exitMulti);

  const drag: TxDragOptions | undefined = multi
    ? undefined
    : {
        canDrag: (id) => {
          const t = getState().data.transactions.find((x) => x.id === id);
          return !!t && canMoveTx(t);
        },
        onPick: (id) => setMulti([id]),
        onLift: () => setState({ dragging: true }),
        onEnd: () => setState({ dragging: false }),
        onCantDrag: () => showToast('轉帳、校正這類紀錄不能拖曳換位置（長按放開可多選）'),
        onTrash: (id) => void askDelete([id]),
        // 3.6.5 長按：旁邊彈出編輯、刪除、多選（拖過去或放開後點都可以）
        ring: (id, x, y) => {
          const t = getState().data.transactions.find((v) => v.id === id);
          if (!t) return null;
          return openRing({
            place: { kind: 'point', x, y },
            items: [
              { key: 'edit', label: '編輯', icon: 'pencil', tone: 'edit' },
              { key: 'delete', label: '刪除', icon: 'trash-2', tone: 'delete' },
              { key: 'multi', label: '多選', icon: 'square-check', tone: 'multi' },
            ],
            onPick: (k) => (k === 'edit' ? openTx(t) : k === 'delete' ? void askDelete([id]) : setMulti([id])),
          });
        },
        onDrop: (id: string, slot: DropSlot) => {
          const data = getState().data;
          const at = slotTime(data, id, slot);
          if (!at) return;
          try {
            const r = moveTx(data, id, at);
            updateData(() => r.data);
            const nd = new Date(at);
            showToast(`已移到 ${shortDay(nd)} ${hm(nd)}`, () => {
              updateData((x) => ({ ...x, transactions: x.transactions.map((t) => (t.id === id ? r.old : t)) }));
              showToast('已復原');
            });
          } catch (e) {
            showToast(e instanceof OpError ? e.message : '移動失敗');
          }
        },
      };

  return (
    <PageLayout
      class={`page-pad detail has-bar${q ? ' searching' : ''}`}
      head={<CollapseHead expense={m.expense} income={m.income} middle={<>結算日 <b>{settleText}</b></>} />}
      fab={<Fab onClick={() => quickEntry(f.accountId)} label="快速記帳" />}
      bar={
        <BottomBar>
          {multi ? (
            <div class="multi-bar">
              <button class="btn secondary" onClick={exitMulti}>取消</button>
              <span class="muted small">已選 {multi.length} 筆</span>
              <button class="btn danger" disabled={multi.length === 0} onClick={() => void askDelete(multi)}>刪除（{multi.length} 筆）</button>
            </div>
          ) : (
            <FilterBar f={f} period={period} />
          )}
        </BottomBar>
      }
    >
      <JumpBack page="明細" />
      <div class="month-sum">
        {s.amountFlash?.page === '明細' && s.overlays.length === 0 && <AmountFlash key={s.amountFlash.id} flash={s.amountFlash} />}
        <div>
          <div class="amt-label">本期支出</div>
          <div class="amt-mid expense">{money(m.expense)}</div>
        </div>
        <div class="month-mid">
          <div class="amt-label">結算日</div>
          <div class="amt-sub">{settleText}</div>
        </div>
        <div>
          <div class="amt-label">本期收入</div>
          <div class="amt-mid income">{money(m.income)}</div>
        </div>
      </div>

      <Balls data={d} />

      <div class="tl-tools">
        {/* 4.2.2 從首頁點帳戶進來（篩選單一帳戶）時，這裡直接校正，不用繞去設定 */}
        {calibAcc && (
          <button class="pill-btn small tl-calib" onClick={() => setCalib(true)}>
            校正「{calibAcc.name}」
          </button>
        )}
        <button class="icon-btn" onClick={() => setShowOpts(true)} aria-label="紀錄顯示設定"><Icon name="sliders-horizontal" size={20} /></button>
      </div>

      <TxList data={d} txs={txs} onTap={multi ? (t) => toggle(t.id) : openTx} selected={multi ? new Set(multi) : undefined} drag={drag} prevBal={prevBalanceOn(d.settings) ? prevBalances(d) : null} daySum={detailDayNet(d.settings) ? 'net' : 'expense'} empty={q ? '找不到符合的紀錄' : '這個條件下沒有紀錄'} />
      {showOpts && <DetailOptions onClose={() => setShowOpts(false)} />}
      {calib && calibAcc && <CalibrateSheet accountId={calibAcc.id} name={calibAcc.name} onClose={() => setCalib(false)} />}
    </PageLayout>
  );
}

/** 紀錄區右上齒輪打開的小設定單：每天小計、卡片記前金額、分類篩選排法（都存在設定裡，缺值＝舊行為） */
function DetailOptions({ onClose }: { onClose: () => void }) {
  const st = useAppState().data.settings;
  const set = (patch: Partial<typeof st>) => updateData((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const net = detailDayNet(st);
  const prevOn = prevBalanceOn(st);
  const grid = detailCatGrid(st);
  return (
    <Sheet title="紀錄顯示設定" onClose={onClose}>
      <div class="setting-row">
        <span>每天小計顯示</span>
        <div class="mini-seg">
          <button class={net ? '' : 'on'} onClick={() => set({ detailDaySum: 'expense' })}>支出</button>
          <button class={net ? 'on' : ''} onClick={() => set({ detailDaySum: 'net' })}>淨額</button>
        </div>
      </div>
      <div class="setting-row">
        <span>卡片顯示記帳前金額</span>
        <div class="mini-seg">
          <button class={prevOn ? 'on' : ''} onClick={() => set({ showPrevBalance: true })}>開</button>
          <button class={prevOn ? '' : 'on'} onClick={() => set({ showPrevBalance: false })}>關</button>
        </div>
      </div>
      <div class="setting-row">
        <span>分類篩選顯示</span>
        <div class="mini-seg">
          <button class={grid ? 'on' : ''} onClick={() => set({ detailCatLayout: 'grid' })}>圖示</button>
          <button class={grid ? '' : 'on'} onClick={() => set({ detailCatLayout: 'list' })}>條列</button>
        </div>
      </div>
    </Sheet>
  );
}
