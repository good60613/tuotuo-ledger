// 設定最下面「更新了什麼？」：只放最新一版的重點（給使用者看的白話，詳細版在 文件/更新紀錄.md）。
// 改版時把這裡換成新版的重點。
export const WHATS_NEW_VERSION = '3.6.2';
const POINTS = [
  '待辦頁的「扣款」改名「定期」，把固定預算也整合進來：分成「定期扣款」和「定期預算」，每一條有自己的開關。',
  '定期扣款改成扣款日前一天自動建一筆預算，你按「已支付」才記支出。',
  '剩餘可用不再先扣還沒建出來的扣款。',
  '小工具：點左邊開首頁、點右邊記帳。',
];

export function WhatsNew() {
  return (
    <div class="whats-new-body">
      <h4>{WHATS_NEW_VERSION} 版</h4>
      <ul>{POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}
