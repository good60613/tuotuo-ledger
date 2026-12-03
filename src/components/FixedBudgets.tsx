// 預算頁 → 固定預算（3.6）：清單、開關、新增／修改／刪除。規則見 data/fixedBudget.ts。
import { useState } from 'preact/hooks';
import { useAppState, getState, updateData, showToast, confirmDanger, ask, runRecurring } from '../store';
import {
  addFixedBudget, updateFixedBudget, removeFixedBudget, setFixedBudgetEnabled, missedThisPeriod, growFixedNow,
  fixedList, fixedBudgetProblem, pendingOfFixed, FixedBudgetError, type FixedBudgetInput,
} from '../data/fixedBudget';
import { chargeDate } from '../data/calc';
import type { FixedBudget } from '../data/types';
import { accountName, bankAccounts, categoriesOf } from '../selectors';
import { Sheet } from './Sheet';
import { AccountPicker } from './AccountPicker';
import { Icon } from './Icon';
import { money } from '../format';

const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

/** 新增或打開開關之後：今天就是那天 → 馬上長；這一期的日期已經過了 → 問要不要現在先長一筆 */
async function afterEnable(id: string) {
  runRecurring();
  const d = getState().data;
  const missed = missedThisPeriod(d, id);
  if (!missed) return;
  const f = d.fixedBudgets!.find((x) => x.id === id)!;
  const v = await ask(`這一期要先長一筆嗎？`, `「${f.name}」這一期的日期（${md(missed)}）已經過了。要現在先圈 ${money(f.amount)} 嗎？\n選「下次再說」就等到下一次日期才長。`, [
    { label: '下次再說', value: 'no', style: 'secondary' },
    { label: '現在長一筆', value: 'yes', style: 'primary' },
  ]);
  if (v !== 'yes') return;
  try {
    updateData((x) => growFixedNow(x, id));
    showToast(`已圈 ${money(f.amount)}`);
  } catch (e) {
    showToast(e instanceof FixedBudgetError ? e.message : '新增失敗');
  }
}

export function FixedBudgetSheet({ onClose }: { onClose: () => void }) {
  const d = useAppState().data;
  const [edit, setEdit] = useState<FixedBudget | 'new' | null>(null);
  const list = fixedList(d);

  const toggle = (f: FixedBudget) => {
    updateData((x) => setFixedBudgetEnabled(x, f.id, !f.enabled));
    if (!f.enabled) void afterEnable(f.id);
  };

  return (
    <>
      <Sheet title="固定預算" onClose={onClose}>
        <p class="muted small">每月到指定日期，自動長出一筆「未付預算」。上一筆還沒處理就不會再長；沒用到就點那筆取消。</p>
        {list.length === 0 && <div class="empty-list small">還沒有固定預算</div>}
        {list.map((f) => {
          const problem = fixedBudgetProblem(d, f);
          const waiting = pendingOfFixed(d, f.id);
          return (
            <div class="list-row" key={f.id}>
              <button class="row-main" onClick={() => setEdit(f)}>
                <span>{f.name}　{money(f.amount)}</span>
                <span class={`muted small${problem ? ' warn' : ''}`}>
                  {problem ?? [`每月 ${f.day} 號`, accountName(d, f.accountId), waiting ? '有一筆未付' : f.enabled ? `下次 ${md(chargeDate(f.day, f.nextMonth))}` : ''].filter(Boolean).join(' · ')}
                </span>
              </button>
              <button class={`fixed-switch${f.enabled ? ' on' : ''}`} role="switch" aria-checked={f.enabled} aria-label={`${f.name} 開關`} onClick={() => toggle(f)}>
                {f.enabled ? '開' : '關'}
              </button>
            </div>
          );
        })}
        <button class="add-row" onClick={() => setEdit('new')}><Icon name="plus" size={16} /> 新增固定預算</button>
      </Sheet>
      {edit && <FixedForm existing={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function FixedForm({ existing, onClose }: { existing: FixedBudget | null; onClose: () => void }) {
  const d = useAppState().data;
  const cats = categoriesOf(d, 'expense');
  const banks = bankAccounts(d);
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  // 預設長出日期＝結算日
  const [day, setDay] = useState(String(existing?.day ?? d.settings.settleDay));
  const [cat, setCat] = useState(existing && cats.some((c) => c.id === existing.categoryId) ? existing.categoryId : cats[0]?.id ?? '');
  const [acc, setAcc] = useState<string | null>(() => (existing && banks.some((a) => a.id === existing.accountId) ? existing.accountId : banks[0]?.id ?? null));
  const [enabled, setEnabled] = useState(existing?.enabled ?? true);
  const [picking, setPicking] = useState(false);

  const input = (): FixedBudgetInput => ({ name, amount: Number(amount), day: Number(day), categoryId: cat, accountId: acc ?? '', enabled });
  const save = () => {
    try {
      let id = existing?.id;
      if (existing) updateData((x) => updateFixedBudget(x, existing.id, input()));
      else {
        const r = addFixedBudget(getState().data, input());
        id = r.id;
        updateData(() => r.data);
      }
      onClose();
      showToast(existing ? '已更新（已經長出來的那筆不會跟著改）' : '已新增固定預算');
      // 新增、或把開關從關改成開
      if (enabled && (!existing || !existing.enabled)) void afterEnable(id!);
      else runRecurring();
    } catch (e) {
      showToast(e instanceof FixedBudgetError ? e.message : '儲存失敗');
    }
  };
  const del = async () => {
    if (!existing) return;
    if (!(await confirmDanger(`刪除「${existing.name}」？`, '之後不會再自動長出來。已經長出來的那筆預算會留著，不用的話到清單點它取消。'))) return;
    updateData((x) => removeFixedBudget(x, existing.id));
    showToast('已刪除固定預算');
    onClose();
  };

  return (
    <>
      <Sheet title={existing ? '修改固定預算' : '新增固定預算'} onClose={onClose}>
        <label class="field">
          <span>名稱</span>
          <input value={name} placeholder="例：剪頭髮" maxLength={40} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <label class="field">
          <span>金額</span>
          <input value={amount} inputMode="numeric" onInput={(e) => setAmount(e.currentTarget.value)} />
        </label>
        <label class="field">
          <span>每月幾號長出來（1～31；小月沒有那天就最後一天）</span>
          <input value={day} inputMode="numeric" onInput={(e) => setDay(e.currentTarget.value)} />
        </label>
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
        <div class="setting-row">
          <span>開關</span>
          <div class="mini-seg">
            <button class={enabled ? 'on' : ''} onClick={() => setEnabled(true)}>開</button>
            <button class={enabled ? '' : 'on'} onClick={() => setEnabled(false)}>關</button>
          </div>
        </div>
        <div class="dialog-btns">
          {existing ? <button class="btn danger" onClick={del}>刪除</button> : <button class="btn secondary" onClick={onClose}>取消</button>}
          <button class="btn" onClick={save}>儲存</button>
        </div>
      </Sheet>
      {picking && <AccountPicker title="掛在哪個帳戶" value={acc} only={banks.map((a) => a.id)} onPick={(id) => id && setAcc(id)} onClose={() => setPicking(false)} />}
    </>
  );
}
