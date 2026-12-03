// 從別頁「點進來」時，頁面上方的「‹ 回○○」（3.6）。手機返回鍵與瀏覽器返回走同一件事。
import { useAppState, returnJump, pageOrder, navLabel, type PageId } from '../store';
import { Icon } from './Icon';

export function JumpBack({ page }: { page: PageId }) {
  const s = useAppState();
  const order = pageOrder(s.data.settings);
  const j = s.jumpBack;
  if (!j || order[j.to] !== page) return null;
  return (
    <button class="jump-back" onClick={returnJump}>
      <Icon name="chevron-left" size={18} />回{navLabel(order[j.from], s.data.settings)}
    </button>
  );
}
