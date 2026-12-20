// ===== 手勢與防誤觸設定（要微調手感就改這裡） =====
// 單位：毫秒(ms)、畫面像素(px)。

export const GESTURE = {
  /** 按住多久才拿起卡片 */
  longPressMs: 400,
  /** 拿起前，手指移動超過這個距離就判定為「滑動」，不會拿起、也不算點擊 */
  moveTolerancePx: 8,
  /** 點一下的最長按壓時間（超過就不算點擊；通常會先達到長按） */
  tapMaxMs: 400,
  /** 拿起時震動多久（只有 Android 有效） */
  liftVibrateMs: 30,
  /** 拖曳經過新目標時的輕震（0 = 關閉） */
  hoverVibrateMs: 8,
  /** 拿起後卡片放大倍率 */
  liftScale: 1.14,
  /** 拿起後開始移動時，卡片縮小成這個倍率，避免蓋住底下的目標 */
  dragScale: 0.7,
  /** 移動中卡片的透明度（1 = 不透明），讓底下目標的高亮透得出來 */
  dragOpacity: 0.82,
  /** 拿起後手指移動超過這個距離，卡片才縮小 */
  shrinkAfterPx: 14,
  /** 拖曳中，畫面上「拿著的卡片」相對手指往上偏移，避免被手指擋住 */
  dragOffsetY: -24,
  /** 放開後到可以再次點擊之間的冷卻時間，防止放開瞬間誤觸 */
  afterDropCooldownMs: 250,
} as const;

export const PAGER = {
  /** 左右滑超過頁寬的這個比例才換頁 */
  switchRatio: 0.22,
  /** 或是滑得夠快（px/ms）也換頁 */
  flickVelocity: 0.45,
  /** 用「快速甩」換頁時，至少也要滑這麼遠（避免手指小抖動就換頁） */
  flickMinPx: 40,
  /** 判斷方向前要先移動這麼多 */
  lockDistancePx: 10,
  /** 水平移動要比垂直移動大幾倍才算左右滑（避免上下捲動時誤換頁） */
  horizontalBias: 1.2,
  /** 換頁動畫時間 */
  animMs: 200,
} as const;

/** 跳頁的淡入淡出（統計頁點分類或日期 → 明細頁） */
export const TRANSITION = {
  /** 4.2.1 點導覽切頁：直接換頁＋輕淡入（參考 PK公交通，幾乎立即） */
  fadeMs: 180,
} as const;

/** 記帳頁計算機鍵盤（五欄布局）。手機上太擠就調這裡 */
export const CALC = {
  /** 每排高度（3.6.4 加高：整體＝原本一排 52 × 6，5 排平分） */
  rowHeightPx: (52 * 6) / 5,
  /** 矮螢幕時的每排高度（原本一排 46 × 6，5 排平分） */
  shortRowHeightPx: (46 * 6) / 5,
  /** 按鍵之間的間距 */
  gapPx: 1,
} as const;

/** 小帳戶子畫面右下角「＋」離螢幕邊緣的距離 */
export const SUB_FAB = {
  rightPx: 28,
  bottomPx: 36,
} as const;

/** 備註記憶模式 */
export const NOTES = {
  /** 輸入頁備註格數（「更多…」另外算） */
  slots: 5,
} as const;

/** 分類自動排序 */
export const CATEGORY_SORT = {
  /** 依最近幾天的使用次數排序 */
  recentDays: 90,
} as const;

/** 結算日預設值與可選範圍 */
export const SETTLE = {
  defaultDay: 1,
  minDay: 1,
  maxDay: 31,
} as const;

/** 定期（扣款、預算）：App 一直開著時，每隔多久檢查一次有沒有到該建預算的日子（打開 App、回到前景時也會檢查） */
export const RECURRING_CHECK_MS = 30 * 60 * 1000;

/**
 * 自動存檔（2.0 修正批）：存在 App 自己的另一個資料庫，和主資料分開寫。
 * 每份大約等於一份完整備份檔大小（一千筆紀錄約 0.3 MB），兩種合計最多 12 份。
 */
export const SNAPSHOT = {
  /** 每天第一次開啟時的留底，保留最近幾份（＝最近幾天） */
  dailyKeep: 7,
  /** 匯入、清空、載入範例、還原、資料升級前的留底，保留最近幾份 */
  eventKeep: 5,
} as const;

/** 「已記一筆」提示停留多久（可按復原）；倒數線也是跑這麼久 */
export const TOAST_MS = 4000;
/** 提示膠囊（2.3）：淡出往下滑走的時間、手指往下滑多少算滑掉（像素）、彈簧滑入的時間 */
export const TOAST_EXIT_MS = 260;
export const TOAST_SWIPE_PX = 36;
export const TOAST_IN_MS = 420;

/** 首頁版面（第三批第 3 項） */
export const HOME = {
  /** 卡片區最多顯示幾排（每排 2 張）；超過就在卡片區內上下捲動 */
  maxCardRows: 3,
  /** 卡片之間的間距 */
  cardGapPx: 10,
  /** 最近紀錄每一筆佔的高度（3.6.4 縮小：紀錄列 recentCardPx＋間距 4px） */
  recentRowPx: 46,
  /** 3.6.4 首頁最近紀錄的紀錄列高度（明細頁不變） */
  recentCardPx: 42,
  /**
   * 3.6.5 最近紀錄收合：手指往上滑 foldStartPx 就展開（紀錄框往上蓋住帳戶區）；
   * 展開後滑到最上面、再往下拉 foldPullPx 就收回。recentFoldMs＝動畫時間（只動 transform，手機上比較順）
   */
  foldStartPx: 12,
  foldPullPx: 36,
  recentFoldMs: 280,
  /** 3.6.4 最近紀錄至少顯示幾筆：放不下時帳戶區自動變矮（改在帳戶區裡捲動） */
  recentMinRows: 2,
  /** 2.4：最近紀錄最底下那一列（快速記一筆＋logo＋拖拖小語）的高度 */
  quoteRowPx: 56,
  /** 2.4：拿起帳戶卡時，「支出／收入」放置區縮成一排的高度（下面照樣顯示紀錄，可當放置目標）。
   *  跟 quoteRowPx 一樣高＝拿起時佔用小語列的位置，紀錄一筆都不會少 */
  liftZonePx: 56,
  /** 最近紀錄每筆之間的間距（含在 recentRowPx 裡） */
  recentGapPx: 4,
  /** 最近紀錄固定顯示幾筆（貼在導覽列上方；螢幕太矮時自動少顯示） */
  recentCount: 6,
  /** 2.5：最近紀錄框內可以上下滑，最多往下看幾筆（再舊的去明細頁） */
  recentMax: 30,
  /** 2.5：拿起帳戶卡時，手指靠近紀錄框上下緣多少 px 內會自動捲動、每格捲多少 px */
  recentEdgePx: 28,
  recentScrollPx: 6,
  /** 最近紀錄卡：標題列高度、上下內距（算能放幾筆用；3.6.4 標題列 40→32） */
  recentHeadPx: 32,
  recentPadPx: 8,
  /** 首頁各區塊之間的間距 */
  gapPx: 12,
  /** 帳戶卡高度、小帳戶球直徑 */
  cardHeightPx: 68,
  ballPx: 54,
  /** 剩餘可用大卡 */
  /** avgPx：2.6「平均／日」金額字級（放在剩餘可用與右側小字欄之間） */
  sum: { bigPx: 44, labelPx: 12, rowPx: 15, avgPx: 20 },
  /** 拿起卡片時，最下面「支出／收入」放置區的最小高度（螢幕太矮時仍要出現） */
  dropZoneMinPx: 96,
  /** 拿起時放置區上緣提示字那一行的高度 */
  dragHintPx: 26,
  /** 金額區（倒三角，越下越大）：剩下的高度全給金額區，三行平均分配上下空間 */
  amount: {
    /** 最上：今日收入／支出的數字 */
    todayPx: 16,
    /** 中間：本月收入／支出的數字 */
    monthPx: 24,
    /** 最下：剩餘可用的數字（最大） */
    leftPx: 48,
    /** 小標籤（今日收入、本月支出…）字級 */
    labelPx: 12,
    /** 「已圈預算」字級 */
    budgetPx: 13,
    /** 左右兩欄之間的間距（今日、本月兩行） */
    colGapPx: 28,
    /** 三行之間至少留的間距（空間多時會自動平分加大） */
    rowGapMinPx: 6,
    /** 矮螢幕（高度 700px 以下）字級倍率 */
    shortScale: 0.85,
  },
} as const;

/**
 * 報帳、預算的標示色（PK 定案：報帳橘色、預算藍色）已搬到 theme.ts 的顏色清單（--reimb、--budget）。
 * 色弱：一定同時有文字（「報」「預」「已報」「已付」），不能只靠顏色。
 */

/** 記帳頁計算機上方那一排的各格寬度比例（flex-grow；數字越大越寬） */
export const ENTRY_ROW = {
  /** 日期格：0＝依內容寬度不伸縮 */
  date: 0,
  /** 只有一個數字：算式與備註約一半一半 */
  exprSolo: 1,
  noteSolo: 1,
  /** 算式含運算子：算式撐開、備註縮短 */
  exprCalc: 2.4,
  noteCalc: 1,
  /** 備註輸入框 focus：備註撐開（算式仍保有基本寬度） */
  exprNoteFocus: 1,
  noteFocus: 2.2,
} as const;

/** 拖拖計算機：把標記膠囊拖到數字上 */
export const DRAG_MARK = {
  /**
   * 補強批：在膠囊上按住多久才「拿起」可以拖（0.15～0.2 秒）。
   * 還沒拿起前手指就移動＝左右捲動膠囊列，不會拖。
   */
  holdMs: 180,
  /** 還沒拿起前移動超過這個距離＝判定為捲動；拿起後移動超過這個距離才算開始拖 */
  startMovePx: 6,
  /** 拿起時震動多久（0＝不震） */
  liftVibrateMs: 15,
  /** 跟著手指的小膠囊影子，相對手指的垂直偏移（負＝偏上） */
  ghostOffsetY: -44,
  /** 拖曳時快速標籤那排的透明度 */
  dimOpacity: 0.35,
  /** 命中數字時，數字的框往上下左右各加大多少 px */
  dropPadPx: 18,
} as const;

/**
 * 底部操作列與導覽列的尺寸（第五批，單手操作版面）。
 * 矮螢幕覺得擠就調這兩個（heightPx 與 navHeightPx）。
 */
/** 手機條碼載具（設定頁預覽；桌面小工具的條碼大小在 android/app/src/main/res/values/widget_dimens.xml） */
export const CARRIER = {
  /** 粗條是細條的幾倍（Code 39 建議 2～3；越大越好掃，但條碼越寬） */
  wideRatio: 3,
  /** 預覽條碼：一條細條幾 px */
  previewNarrowPx: 2,
  /** 預覽條碼高度 */
  previewHeightPx: 64,
  /** 條碼左右要留的空白（幾條細條寬；掃描槍需要） */
  quietModules: 10,
} as const;

/** 桌面小工具（網頁端；外觀數值在 android/app/src/main/res/values/widget_dimens.xml） */
export const WIDGET = {
  /** 資料連續變動時，等多久沒有新變動才送給小工具（毫秒） */
  debounceMs: 300,
} as const;

/** 時間軸：左邊豎線在最後一筆下面再往下延伸多長（只畫線，不佔排版高度） */
export const TIMELINE = {
  /** 待辦頁（報帳、預算）：延伸到清單底（清單外框會切掉多的部分，不可大於最後一天的下間距 10px，否則會多出捲動空間） */
  tailTodoPx: 10,
  /** 明細頁：穿過「＋」那一列的空白，停在底部操作列上方 */
  tailDetailPx: 74,
} as const;

export const BOTTOM_BAR = {
  /** 底部操作列高度（統計、明細、待辦頁固定在導覽列正上方） */
  heightPx: 48,
  /** 操作列與內容、浮動「＋」、提示條之間的間距 */
  gapPx: 10,
  /** 底部導覽列高度（原本寫在 styles.css 的 --nav-h） */
  navHeightPx: 62,
  /** 導覽列浮起：左右與離底的留白 */
  navInsetPx: 14,
} as const;

export const ICON = {
  /** 圖示預設大小（px，24 格畫布縮放） */
  size: 22,
  /** 線條粗細（工單規格 1.8） */
  stroke: 1.8,
  /** 圖示選單格子裡的圖示大小 */
  pickerPx: 24,
} as const;

export const HOME_SUM = {
  /** 首頁「本月」「今日」兩行：支出與收入之間的間距（PK 補充，先給 12px，手機看過再調） */
  gapPx: 12,
  /** 2.6：剩餘可用那一列放不下時，字最多縮到原本的幾倍 */
  minFitK: 0.6,
} as const;

/** 帳戶圖示（卡片左側、帳戶編輯預覽）：38 見方、圓角 12、圖示 22 */
export const ACCOUNT_ICON = {
  boxPx: 38,
  radiusPx: 12,
  iconPx: 22,
  /** 縮寫徽章字級 */
  badgeFontPx: 17,
} as const;

/** 毛玻璃（2.1）：模糊與飽和度、背景光暈。關掉或不支援時改實心（styles.css 的 .no-glass／@supports） */
export const GLASS = {
  blurPx: 18,
  saturatePct: 160,
  /** 底部導覽列（模糊半徑不要超過 20，中低階手機才順） */
  navBlurPx: 18,
  navSaturatePct: 160,
  /**
   * 4.2 起：即時背景模糊（backdrop-filter）只在「預設風格」的 4 處開（底部導覽列、記一筆浮動鈕、吸頂資訊列、圖表提示泡泡），
   * 其他卡片一律不模糊（大圓角＋柔和陰影＋高不透明底）。設定的「毛玻璃」關掉時 4 處也關。
   */
  /** 4 處模糊元素的底色不透明度（%）：越高越不吃背景、也越不怕文字透出來 */
  barOpacityPct: 72,
  /** 卡片（不模糊）的底色不透明度（%）、圓角（px） */
  cardOpacityPct: 100, // 4.2.1 白卡（參考 PK公交通）
  cardRadiusPx: 22,
  /** 卡片柔和陰影：垂直位移、模糊範圍（px）、透明度（%） */
  cardShadowY: 1, cardShadowBlur: 3, cardShadowPct: 6, // 4.2.1 幾乎不用陰影，只留一層極淡的邊
  /** 捲動區上下緣內容淡出的高度（px，約 12–20） */
  edgeFadePx: 16,
  /** 背景光暈（radial-gradient）濃度，0～100 */
  glowPct: 55,
} as const;

/** 拖曳光影（2.1 F 段）：只用 transform／opacity／陰影；減少動態效果時全部關掉（styles.css） */
export const DRAG_FX = {
  /** 拿起時膠囊放大倍率（首頁卡片的倍率在 GESTURE.liftScale） */
  liftScale: 1.14,
  /** 拿起時傾斜角度（度，負＝逆時針）。3.6.6 PK：拖移時平平地跟著手指走，不傾斜（所有拖起來的東西共用這個值） */
  tiltDeg: 0,
  /** 拿起時從正放慢慢轉到傾斜、放大的時間（毫秒）；太短會顯得生硬 */
  liftMs: 220,
  /** 拿起的陰影模糊（px） */
  shadowPx: 30,
  /** 邊緣發光的模糊（px） */
  glowPx: 18,
  /** 經過目標時的光暈（px） */
  hoverGlowPx: 14,
  /** 放下回彈時間（毫秒） */
  dropMs: 280,
  /** 經過目標亮起／熄滅時間（毫秒） */
  hoverMs: 120,
} as const;

/** 2.2：明細、統計頁頂部浮動。往下捲超過 triggerPx 時，頂端出現只有本期支出／收入的小條；捲回頂端時消失 */
export const COLLAPSE_HEAD = {
  /** 捲動多少 px 後出現小條（大約是頂部金額區的高度） */
  triggerPx: 96,
  /** 小條出現／收起的動畫時間（毫秒） */
  animMs: 200,
} as const;

/**
 * 3.6 記帳頁長按 OK 立即記一筆。
 * 按住 tapMaxMs 內放開＝一般短按；超過 tapMaxMs 但不到 holdMs 放開＝取消；按滿 holdMs＝記下去。
 * chargeDelayMs 之後才開始畫進度框（短按不會閃一下）；movePx＝手指移開超過這麼遠就取消。
 */
export const LONG_OK = { tapMaxMs: 250, holdMs: 500, chargeDelayMs: 100, vibrateMs: 35, movePx: 24 } as const;

/** 3.6 記完浮現的金額（記帳頁的小提示、首頁金額卡）：漸入、停留、漸出（毫秒） */
export const AMOUNT_FLASH = { inMs: 300, stayMs: 900, outMs: 300 } as const;

/**
 * 3.6.5 環形選單（帳戶卡、最近紀錄、明細紀錄長按）：球的直徑、弧的半徑、
 * 帳戶卡時圓心在卡片內側邊緣往內 reachPx、上下間隔角 spreadDeg；紀錄列時左右間隔角 pointSpreadDeg；
 * 離螢幕邊至少 edgePx；手指離球邊 hitPadPx 內也算指到。放開後浮動 floatMs 沒點就用 fadeMs 慢慢淡掉。
 */
export const RING = { ballPx: 54, radiusPx: 76, reachPx: 34, spreadDeg: 58, pointSpreadDeg: 52, edgePx: 8, hitPadPx: 10, floatMs: 5000, fadeMs: 900, dragOutMs: 220 } as const;

/**
 * 3.6.3 進記帳頁時畫面中央浮出目前帳戶（3.6.4 加聚光燈）。
 * 3.6.5 總時間可在設定調（choices，預設 defaultMs）；淡入、淡出各佔總時間的 inRatio、outRatio，其餘是停留
 */
export const ACC_INTRO = { defaultMs: 1000, minMs: 500, maxMs: 2000, choices: [500, 1000, 1500, 2000], inRatio: 0.15, outRatio: 0.3 } as const;

/**
 * 3.6.3 記完回到首頁：金額浮出後縮小飛到它的歸屬（帳戶卡、小帳戶球或底部「待辦」），目的地輕彈一下。
 * inMs＋stayMs＋flyMs＝全程（1 秒內）；landMs＝目的地彈一下；shrink＝飛到時縮成多大。
 * 減少動畫時不飛：金額照 AMOUNT_FLASH 淡入淡出，目的地標亮 markMs。
 */
export const AMOUNT_FLY = { inMs: 250, stayMs: 350, flyMs: 400, shrink: 0.3, landMs: 360, markMs: 900, rowMs: 1400 } as const;

/**
 * 3.6 首頁金額區的兩個平均：右上「大」＝今天 0 點那一刻算好的每日額度（當天固定），
 * 剩餘可用旁的「小」＝即時的平均／日。title 是大的標題（暫定，PK 可改）；miniSuffix 接在小的金額後面。
 */
export const DAILY_QUOTA = { title: '今日額度', miniSuffix: '／日', miniPx: 13 } as const;

/**
 * 3.6 彩蛋（不存資料）。resetMs＝停手超過這麼久，連點次數歸零（小語、首頁鈕共用）。
 * quoteTexts＝首頁小語連點到第幾下顯示什麼（其他次數照常換一句）；到 quoteEnd 那下後，
 * 過 quoteEndDelayMs 換成 quoteAfterEnd，計數重來。
 * shake＝導覽列「首頁」鈕抖動三級：from 是第幾下起升到那一級。coinEvery＝每累計幾下變成拖拖硬幣 coinMs 毫秒。
 */
export const EGG = {
  resetMs: 3000,
  quoteTexts: {
    10: '點那麼多下幹嘛？',
    20: '還在點？？',
    30: '你是不是覺得有彩蛋😗',
    40: '沒有🙄🙄真的……😶',
    50: '還點？？？',
    90: '😮😮😮',
    95: '95',
    96: '96',
    97: '97',
    98: '98',
    99: '99',
    100: '歸零🤭',
  } as Record<number, string>,
  quoteEnd: 100,
  quoteEndDelayMs: 2000,
  quoteAfterEnd: '開玩笑的🥳🥳🥳',
  shake: { from: [1, 4, 7], deg: [7, 13, 21], scale: [1.05, 1.14, 1.26], ms: 320, reducedScale: 1.05 },
  coinEvery: 10,
  coinMs: 3000,
};

/** 3.6 圓餅圖：太小的分類至少畫這麼寬（占整圈比例）；所有「撐寬」的小塊加起來最多占 minTotalCap */
export const DONUT = { minRatio: 0.012, minTotalCap: 0.5, separator: 0.8, fadeA: 0.8, fadeB: 0.45 };

/** 2.2 統計頁「自訂」區間：天數在這以內用每日長條圖，超過改每月（每個結算期一根） */
export const STATS_RANGE = {
  dailyMaxDays: 31,
} as const;


/** 2.4 拖拖小語（句子在 src/quotes.ts） */
export const QUOTE = {
  /** 有情境符合時，出情境句的機率（其他時候出一般句） */
  situationalChance: 0.6,
  /** 同時符合好幾種情境時：最優先那種出現的機率，剩下的平均分給其他符合的情境 */
  topChance: 0.6,
  /** 帳戶餘額低於這個數字算「快見底」（餘額 0 的帳戶不算） */
  lowBalance: 100,
  /** 今天或昨天單筆收入達到這個數字算「發薪」 */
  bigIncome: 10000,
  /** 連續記帳幾天以上才出連續天數的句子 */
  streakMin: 3,
  /** 晚上幾點後還沒記帳就提醒 */
  remindHour: 20,
  /** 月底幾天、月初幾天 */
  monthEndDays: 3,
  monthStartDays: 3,
} as const;
/** 2.5 明細頁拖曳換位置／拖去刪除（長按、移動門檻沿用 GESTURE） */
export const TX_DRAG = {
  /** 垃圾桶大小、離畫面底部多高（要在底部篩選列上方） */
  trashSizePx: 64,
  trashBottomPx: 96,
  /** 手指在垃圾桶外圍多少像素內也算放在垃圾桶上 */
  trashHitPadPx: 12,
  /** 拖到畫面上下邊緣這麼近就自動捲動；每一格捲多少 */
  edgePx: 70,
  scrollSpeedPx: 12,
  /** 下緣自動捲動區要扣掉底部篩選列的高度 */
  bottomInsetPx: 150,
  /** 插入線左邊空出時間軸那一欄 */
  lineInsetPx: 44,
} as const;

/** 2.5 記帳後提示條「長按刪除」：要按住多久才刪 */
export const HOLD_DELETE_MS = 1500;

/** 2.6 App 字體：下載後存在手機 App 資料夾裡的哪個子資料夾（字體清單見 src/fonts.ts） */
export const FONT = { dir: 'fonts' } as const;

/** 3.0 範例資料（新手教學用，見 src/data/seed.ts）：結算日、範例定期扣款的扣款日（結算日前一天，任何一天安裝都落在這一期） */
export const SAMPLE = { settleDay: 5, recurringDay: 4 } as const;

/** 3.0 新手教學：亮出來那一塊比元素本身大多少（四邊各加） */
export const TUTORIAL = { holePadPx: 6, trackMs: 60 } as const;

/** 3.3 更新檢查：只在「檢查更新」時連到 GitHub 公開的 Releases，不帶任何使用者資料、不帶 token */
export const UPDATE = {
  /** GitHub 倉庫（擁有者/名稱） */
  repo: 'good60613/tuotuo-ledger',
  /** 2026-12-20 版號從 0.4.0 重新開始：GitHub 上舊編號的正式版數字比較大，但其實是舊版，不提示 */
  legacyReleases: ['3.3.0', '3.5.1'],
  /** 開機自動檢查：距離上次檢查不到這麼多小時就不查 */
  minHoursBetween: 20,
  /** 連線逾時（毫秒）；逾時視為查不到，安靜略過 */
  timeoutMs: 8000,
  /** 更新說明對話框：最多顯示幾行、幾個字 */
  notesMaxLines: 10,
  notesMaxChars: 400,
} as const;

/**
 * 3.5 雲端備份（Google 雲端的「App 專用隱藏區」，存在使用者自己的雲端，使用者看不到、也不會誤刪）。
 * webClientId：Google Cloud 專案裡「網頁應用程式」那組 OAuth 用戶端 ID（公開資訊，不是密碼）。空字串＝網頁版不顯示雲端備份。
 * APK 版不用填：Android 靠套件名稱＋簽章指紋辨認（在 Google Cloud 另登記一組 Android 用戶端）。
 */
export const CLOUD = {
  webClientId: '816909046593-7kg04ejo3plsa2pg1476isrj6nff2ub0.apps.googleusercontent.com',
  /** 只要這一個權限：App 專用隱藏區（看不到使用者雲端裡的其他檔案） */
  scope: 'https://www.googleapis.com/auth/drive.appdata',
  fileName: 'tuotuo-backup.json',
  /** 改完資料後，這麼久都沒有新變動才上傳（連續記好幾筆只傳一次）；切出 App 時不等，馬上傳 */
  uploadDelayMs: 90_000,
  /** 3.5.1 雲端最多留幾份備份（超過就刪最舊的） */
  keepCount: 7,
  /** 超過這麼多天沒備份：提示條換成顯眼的顏色 */
  staleDays: 3,
  /** 授權快過期前這麼久就當作過期（避免傳到一半失效） */
  tokenSkewMs: 2 * 60 * 1000,
} as const;

/** 4.2 Lottie 點擊動畫（見 components/LottieIcon.tsx） */
export const LOTTIE = {
  /** App 開好後等多久才在閒置時預先載入播放器與動畫檔（毫秒）；不影響啟動 */
  prefetchDelayMs: 3000,
  /** 減少動態效果時的 CSS 輕彈一下（毫秒） */
  popMs: 160,
  /** 動畫最長多久一定換回靜態圖示（毫秒；動畫本身約 0.7 秒） */
  maxMs: 1500,
} as const;
