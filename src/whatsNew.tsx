// 設定最下面「更新了什麼？」：只放最新一版的重點（給使用者看的白話，詳細版在 文件/更新紀錄.md）。
// 改版時把這裡換成新版的重點。
export const WHATS_NEW_VERSION = '3.5.1';
const POINTS = [
  '雲端備份會保留最近 7 份，〔從雲端拿回來〕可以選要拿哪一份，被蓋錯也救得回來。',
  '記完帳停 90 秒才備份，連續記好幾筆只備份一次；切出 App 時會馬上補備份。',
  '兩台裝置都有連結時，雲端有另一台比較新的備份，會先問你，不會默默蓋掉。',
  '〔中斷連結〕改成小字，而且一定保留雲端備份；要刪除雲端備份請到雲端備份的〔進階〕。',
  '網頁版從其他軟體匯入，改成只下載一個檔，iPhone 不會再被擋。',
];

export function WhatsNew() {
  return (
    <div class="whats-new-body">
      <h4>{WHATS_NEW_VERSION} 版</h4>
      <ul>{POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}
