import smile from './assets/launcher/default.png';
import wood from './assets/launcher/wood.png';
import blue from './assets/launcher/blue.png';
import cry from './assets/launcher/cry.png';
import happy from './assets/launcher/happy.png';
import shock from './assets/launcher/shock.png';
import cool from './assets/launcher/cool.png';
import love from './assets/launcher/love.png';
import note from './assets/launcher/note.png';

// 與 Android 桌面入口別名同步；不要使用首頁或小工具的圖來預覽桌面圖示。
export const APP_ICONS = [
  { id: 'original', label: '木頭臉（預設）', src: wood },
  { id: 'smile', label: '拖拖微笑', src: smile },
  { id: 'blue', label: '藍色硬幣', src: blue },
  { id: 'cry', label: '哭哭', src: cry },
  { id: 'happy', label: '開心', src: happy },
  { id: 'shock', label: '嚇到', src: shock },
  { id: 'cool', label: '比讚', src: cool },
  { id: 'love', label: '愛心', src: love },
  { id: 'note', label: '記帳', src: note },
] as const;

const findAppIcon = (id?: string) => APP_ICONS.find((icon) => icon.id === id) ?? APP_ICONS[0];
export const resolveAppIcon = (id?: string) => findAppIcon(id).id;
export const appIconLabel = (id?: string) => findAppIcon(id).label;
