// 分段切換鈕的滑動膠囊（參考 PK公交通）：量出選中按鈕的位置與大小，寫成 CSS 變數，
// styles.css 用 ::before 畫膠囊並滑過去。元件不用改，沒量到之前按鈕自己有底色（見 styles.css）。
const SELECTOR = '.seg, .mini-seg, .todo-tabs';

function place(el: HTMLElement) {
  const on = el.querySelector<HTMLElement>(':scope > button.on');
  if (!on || !on.offsetWidth) {
    // 沒有選中的，或整塊還沒顯示：收起膠囊，下次出現時直接定位、不從舊位置滑過來
    if (el.classList.contains('seg-live')) el.classList.remove('seg-live', 'seg-anim');
    return;
  }
  el.style.setProperty('--seg-x', `${on.offsetLeft}px`);
  el.style.setProperty('--seg-y', `${on.offsetTop}px`);
  el.style.setProperty('--seg-w', `${on.offsetWidth}px`);
  el.style.setProperty('--seg-h', `${on.offsetHeight}px`);
  if (!el.classList.contains('seg-live')) el.classList.add('seg-live');
  // 第一次定位完成後才開動畫
  else if (!el.classList.contains('seg-anim')) el.classList.add('seg-anim');
}

export function installSegPill(): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
  const seen = new WeakSet<HTMLElement>();
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => schedule());
  const all = () => {
    document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
      if (!seen.has(el)) {
        seen.add(el);
        ro?.observe(el);
        el.querySelectorAll<HTMLElement>(':scope > button').forEach((b) => ro?.observe(b));
      }
      place(el);
    });
  };
  // 直接重算（不等下一格畫面）：按鈕一換就跟上；自己加的 class 會再觸發一次，第二次沒有變動就停
  const schedule = () => all();
  const mo = new MutationObserver(schedule);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-hidden'] });
  schedule();
  return () => {
    mo.disconnect();
    ro?.disconnect();
  };
}
