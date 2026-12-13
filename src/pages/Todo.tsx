// 待辦頁（左二）：報帳、我先付、朋友付、預算四個分頁，操作一致。
// 我先付／朋友付開關關掉時，若已經沒有這兩種紀錄就不顯示分頁；還有未結案或已結案的仍顯示，避免錢算不清。
import { useState } from 'preact/hooks';
import { useAppState, setState, getState, openOverlay, type TodoTab } from '../store';
import { BottomBar } from '../components/BottomBar';
import { PageLayout, Fab } from '../components/PageLayout';
import { bankAccounts } from '../selectors';
import { entryAccountMode } from '../features';
import { JumpBack } from '../components/JumpBack';
import { ReimburseTab } from './Reimburse';
import { BudgetTab } from './BudgetTab';
import { OwedTab } from './OwedTab';
import { pendingBudgets } from '../data/budget';
import { advanceOwedOn } from '../features';
import { RecurringPanel } from './RecurringSettings';

/** 待辦頁「記一筆」：打開記一筆並自動帶入該類型（報帳／先付／先欠／預算）。預算只能掛一般帳戶，所以預算一律用一般帳戶 */
function entryWithMark(mark: 'reimb' | 'advance' | 'owed' | 'budget') {
  const d = getState().data;
  const exists = (id: string | null | undefined) => !!id && d.accounts.some((a) => a.id === id);
  const isBank = (id: string | null | undefined) => d.accounts.find((a) => a.id === id)?.kind === 'bank';
  let acc =
    entryAccountMode(d.settings) === 'last' && exists(d.settings.lastUsedAccountId)
      ? d.settings.lastUsedAccountId!
      : bankAccounts(d)[0]?.id ?? d.accounts[0]?.id ?? null;
  if (mark === 'budget' && !isBank(acc)) acc = bankAccounts(d)[0]?.id ?? acc;
  openOverlay({ kind: 'entry', mode: 'expense', accountId: acc, mark });
}

export function TodoPage() {
  const s = useAppState();
  const d = s.data;
  const txs = d.transactions;
  const reimbCount = txs.filter((t) => t.reimbursable && t.reimburseKind !== 'advance' && t.reimburseStatus === 'pending').length;
  const advCount = txs.filter((t) => t.reimbursable && t.reimburseKind === 'advance' && t.reimburseStatus === 'pending').length;
  const owedCount = txs.filter((t) => t.type === 'owed' && t.owedStatus !== 'paid').length;
  const budgetCount = pendingBudgets(d).length;
  const on = advanceOwedOn(d.settings);
  const showAdv = on || txs.some((t) => t.reimburseKind === 'advance');
  const showOwed = on || txs.some((t) => t.type === 'owed');
  const tabs: { key: TodoTab; label: string; count: number }[] = [
    { key: 'reimb', label: '報帳', count: reimbCount },
    ...(showAdv ? [{ key: 'advance' as const, label: '先付', count: advCount }] : []),
    // 定期（3.6.2）：定期扣款＋定期預算，放正中間（PK 定案：不打破左右兩側原本的位置）；不顯示數字
    { key: 'recurring', label: '定期', count: 0 },
    ...(showOwed ? [{ key: 'owed' as const, label: '先欠', count: owedCount }] : []),
    { key: 'budget', label: '預算', count: budgetCount },
  ];
  const cur = tabs.some((t) => t.key === s.todoTab) ? s.todoTab : 'reimb';
  // 子分頁多選且有選取時，底部切換列讓位給批次操作列
  const [barOn, setBarOn] = useState(false);
  return (
    <PageLayout
      class="page-pad todo"
      fab={cur !== 'recurring' && !barOn ? <Fab class="todo-fab" onClick={() => entryWithMark(cur === 'advance' ? 'advance' : cur === 'owed' ? 'owed' : cur === 'budget' ? 'budget' : 'reimb')} /> : undefined}
      bar={
        !barOn && (
          <BottomBar class="todo-tabs">
            {tabs.map((t) => (
              <button key={t.key} class={cur === t.key ? `on ${t.key}` : ''} onClick={() => setState({ todoTab: t.key })}>
                {t.label}
                {t.count > 0 && <span class="todo-count">{t.count}</span>}
              </button>
            ))}
          </BottomBar>
        )
      }
    >
      <JumpBack page="待辦" />
      {cur === 'reimb' && <ReimburseTab key="reimb" kind="reimb" onBar={setBarOn} />}
      {cur === 'advance' && <ReimburseTab key="advance" kind="advance" onBar={setBarOn} />}
      {cur === 'owed' && <OwedTab onBar={setBarOn} />}
      {cur === 'budget' && <BudgetTab onBar={setBarOn} />}
      {cur === 'recurring' && <RecurringPanel />}
    </PageLayout>
  );
}
