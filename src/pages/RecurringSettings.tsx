import { Icon } from '../components/Icon';
// 待辦頁 → 定期分頁（3.6.2）：定期扣款＋定期預算一張清單，每條各自的開關。規則見 data/recurring.ts。
import { useState } from 'preact/hooks';
import { useAppState, updateData, showToast, confirmDanger, runRecurring } from '../store';
import {
  addRecurring, updateRecurring, removeRecurring, setRecurringEnabled, recurringProblem, nextChargeDate, scheduleLabel,
  CANCEL_VIA_LABEL, KIND_NAME, RecurringError, type RecurringInput,
} from '../data/recurring';
import { freqOf, recurringPeriodTotal } from '../data/calc';
import type { CancelVia, Recurring, RecurringFreq, RecurringKind } from '../data/types';
import { accountName, bankAccounts, categoriesOf } from '../selectors';
import { Sheet } from '../components/Sheet';
import { AccountPicker } from '../components/AccountPicker';
import { money } from '../format';

const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
const FREQ_LABEL: Record<RecurringFreq, string> = { week: '每週', month: '每月', year: '每年' };
const GROUPS: RecurringKind[] = ['charge', 'budget'];
const RULE_TEXT: Record<RecurringKind, string> = {
  charge: '規則：扣款日前一天自動建一筆預算，按「已支付」才記支出。',
  budget: '規則：到日期當天建一筆預算；上一筆還沒處理就不再建。',
};

export function RecurringPanel() {
  const d = useAppState().data;
  const [edit, setEdit] = useState<Recurring | null>(null);
  const [picking, setPicking] = useState(false);
  const [newKind, setNewKind] = useState<RecurringKind | null>(null);
  const periodTotal = recurringPeriodTotal(d);
  const sorted = [...d.recurring].sort((a, b) => a.order - b.order);

  const toggle = (r: Recurring) => {
    updateData((x) => setRecurringEnabled(x, r.id, !r.enabled));
    if (!r.enabled) runRecurring();
    showToast(r.enabled ? `已關閉「${r.name}」` : `已開啟「${r.name}」：關閉期間錯過的不補`);
  };

  return (
    <div class="todo-tab recurring">
    <section class="panel">
      <p class="muted small">本期合計 {money(periodTotal)}</p>
      {/* 4.0 兩種定期的差別（扣款、預算維持分開） */}
      <p class="muted small">扣款沒付會一期一期疊起來；預算只留一筆沒付的。</p>
      {GROUPS.map((k) => {
        const list = sorted.filter((r) => r.kind === k);
        return (
          <div key={k}>
            <h3 class="recur-group">{KIND_NAME[k]}</h3>
            {list.length === 0 && <div class="empty-list small">還沒有{KIND_NAME[k]}</div>}
            {list.map((r) => {
              const problem = recurringProblem(d, r);
              const cancel = [r.cancelVia && `取消：${CANCEL_VIA_LABEL[r.cancelVia]}`, r.cancelNote].filter(Boolean).join('｜');
              return (
                <div class="list-row" key={r.id}>
                  <button class="row-main" onClick={() => setEdit(r)}>
                    <span>{r.name}　{money(r.amount)}</span>
                    <span class={`muted small${problem ? ' warn' : ''}`}>
                      {problem ?? `${scheduleLabel(r)} · ${accountName(d, r.accountId)}${r.enabled ? ` · 下次 ${md(nextChargeDate(r))}` : ''}`}
                    </span>
                    {cancel && <span class="muted small recur-cancel">{cancel}</span>}
                  </button>
                  <button class={`fixed-switch${r.enabled ? ' on' : ''}`} role="switch" aria-checked={r.enabled} aria-label={`${r.name} 開關`} onClick={() => toggle(r)}>
                    {r.enabled ? '開' : '關'}
                  </button>
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
      <button class="fab fab-wide" onClick={() => setPicking(true)}><Icon name="plus" size={18} /> 新增定期</button>
      {picking && (
        <Sheet title="新增哪一種？" onClose={() => setPicking(false)}>
          <div class="recur-kinds">
            {GROUPS.map((k) => (
              <button key={k} class="btn secondary recur-kind" onClick={() => { setPicking(false); setNewKind(k); }}>
                <Icon name={k === 'charge' ? 'repeat' : 'calendar-clock'} size={20} />
                <span>{KIND_NAME[k]}</span>
                <span class="muted small">{k === 'charge' ? '訂閱、固定扣款' : '固定要花的錢'}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {newKind && <RecurringForm kind={newKind} existing={null} onClose={() => setNewKind(null)} />}
      {edit && <RecurringForm kind={edit.kind} existing={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function RecurringForm({ kind, existing, onClose }: { kind: RecurringKind; existing: Recurring | null; onClose: () => void }) {
  const d = useAppState().data;
  const cats = categoriesOf(d, 'expense');
  const banks = bankAccounts(d);
  const charge = kind === 'charge';
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [freq, setFreq] = useState<RecurringFreq>(existing ? freqOf(existing) : 'month');
  const [day, setDay] = useState(existing && freqOf(existing) !== 'week' ? String(existing.day) : '');
  const [weekday, setWeekday] = useState<number | undefined>(existing?.weekday);
  const [monthOfYear, setMonthOfYear] = useState(existing?.monthOfYear ?? new Date().getMonth() + 1);
  const [cancelVia, setCancelVia] = useState<CancelVia | ''>(existing?.cancelVia ?? '');
  const [cancelNote, setCancelNote] = useState(existing?.cancelNote ?? '');
  const [cat, setCat] = useState(existing?.categoryId && cats.some((c) => c.id === existing.categoryId) ? existing.categoryId : cats[0]?.id ?? '');
  const [acc, setAcc] = useState<string | null>(() => (existing && banks.some((a) => a.id === existing.accountId) ? existing.accountId : banks[0]?.id ?? null));
  const [picking, setPicking] = useState(false);
  const word = charge ? '扣' : '建';

  const input = (): RecurringInput => ({
    kind,
    name,
    amount: Number(amount),
    freq,
    weekday: freq === 'week' ? weekday : undefined,
    monthOfYear: freq === 'year' ? monthOfYear : undefined,
    day: freq === 'week' ? 1 : Number(day),
    categoryId: cat,
    accountId: acc ?? '',
    cancelVia: charge ? cancelVia || undefined : undefined,
    cancelNote: charge ? cancelNote : undefined,
  });
  const save = () => {
    try {
      if (existing) {
        updateData((x) => updateRecurring(x, existing.id, input()));
        showToast('已更新（已建的預算不會變）');
      } else {
        updateData((x) => addRecurring(x, input()).data);
        showToast(`已新增${KIND_NAME[kind]}`);
      }
      runRecurring();
      onClose();
    } catch (e) {
      showToast(e instanceof RecurringError ? e.message : '儲存失敗');
    }
  };
  const del = async () => {
    if (!existing) return;
    if (!(await confirmDanger(`刪除「${existing.name}」？`, '之後不會再自動建預算；已經建好的預算會保留。'))) return;
    updateData((x) => removeRecurring(x, existing.id));
    showToast(`已刪除${KIND_NAME[kind]}`);
    onClose();
  };

  return (
    <>
      <Sheet title={existing ? `修改${KIND_NAME[kind]}` : `新增${KIND_NAME[kind]}`} onClose={onClose}>
        {existing && <div class="field"><span>類型</span><span class="muted">{KIND_NAME[kind]}（不能更換）</span></div>}
        <label class="field">
          <span>名稱</span>
          <input value={name} maxLength={40} placeholder={charge ? '例：Spotify' : '例：剪頭髮'} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <div class="field">
          <span>週期</span>
          <div class="seg recur-seg">
            {(['week', 'month', 'year'] as const).map((f) => (
              <button key={f} class={freq === f ? 'on budget' : ''} onClick={() => setFreq(f)}>{FREQ_LABEL[f]}</button>
            ))}
          </div>
        </div>
        <label class="field">
          <span>{FREQ_LABEL[freq]}金額</span>
          <input value={amount} inputMode="numeric" onInput={(e) => setAmount(e.currentTarget.value)} />
        </label>
        {freq === 'week' && (
          <div class="field">
            <span>星期幾{word}</span>
            <div class="seg recur-seg recur-weekdays">
              {[1, 2, 3, 4, 5, 6, 0].map((w) => (
                <button key={w} class={weekday === w ? 'on budget' : ''} onClick={() => setWeekday(w)}>{'日一二三四五六'[w]}</button>
              ))}
            </div>
          </div>
        )}
        {freq === 'month' && (
          <label class="field">
            <span>每月幾號（1～31；小月沒有那天就最後一天）</span>
            <input value={day} inputMode="numeric" onInput={(e) => setDay(e.currentTarget.value)} />
          </label>
        )}
        {freq === 'year' && (
          <div class="field">
            <span>每年幾月幾號</span>
            <div class="recur-ymd">
              <select value={monthOfYear} onChange={(e) => setMonthOfYear(Number(e.currentTarget.value))}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 月</option>)}
              </select>
              <input value={day} inputMode="numeric" placeholder="幾號" onInput={(e) => setDay(e.currentTarget.value)} />
            </div>
          </div>
        )}
        <label class="field">
          <span>分類</span>
          <select value={cat} onChange={(e) => setCat(e.currentTarget.value)}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div class="field">
          <span>帳戶（只能是一般帳戶）</span>
          <button class="pill-btn" onClick={() => setPicking(true)}>{acc ? accountName(d, acc) : '選擇帳戶'} <Icon name="chevron-down" size={14} /></button>
        </div>
        {charge && (
          <>
            <label class="field">
              <span>在哪取消</span>
              <select value={cancelVia} onChange={(e) => setCancelVia(e.currentTarget.value as CancelVia | '')}>
                <option value="">不填</option>
                {(Object.keys(CANCEL_VIA_LABEL) as CancelVia[]).map((k) => <option key={k} value={k}>{CANCEL_VIA_LABEL[k]}</option>)}
              </select>
            </label>
            <label class="field">
              <span>其他備註</span>
              <input value={cancelNote} maxLength={500} placeholder="例：取消網址" onInput={(e) => setCancelNote(e.currentTarget.value)} />
            </label>
          </>
        )}
        <p class="muted small">{RULE_TEXT[kind]}</p>
        <div class="dialog-btns">
          {existing ? <button class="btn danger" onClick={del}>刪除</button> : <button class="btn secondary" onClick={onClose}>取消</button>}
          <button class="btn" onClick={save}>儲存</button>
        </div>
      </Sheet>
      {picking && <AccountPicker title="帳戶" value={acc} only={banks.map((a) => a.id)} onPick={(id) => id && setAcc(id)} onClose={() => setPicking(false)} />}
    </>
  );
}
