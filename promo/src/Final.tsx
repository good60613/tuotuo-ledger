// 3.0 宣傳片完整版：不配音，改用「上方大字幕＋下方拖拖說話泡泡＋音效」。
// - 中間是 Cuts（真機錄影五段），整體縮小放在中間，字幕和拖拖都不擋到 App 畫面。
// - 拖拖用 public/tuo/ 的六張原畫表情（從 素材/拖拖硬幣/ 複製）。
// - 泡泡文字一個字一個字打出來，打字時有輕輕的滴答聲，代替原本的配音稿。
import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Cuts, SEGS, segFrames, CUTS_FRAMES } from './Cuts';
import { Bg, FONT, C, pop, tween } from './parts';

type Face = 'cry' | 'happy' | 'shock' | 'thumb' | 'love' | 'write';
interface Line {
  /** 上方大字幕 */
  title: string;
  /** 拖拖泡泡裡的話（原本的配音稿） */
  say: string;
  /** 前半段表情、後半段表情 */
  faces: [Face, Face];
}

/** 五段的字幕與表情，順序對應 Cuts.tsx 的 SEGS */
const LINES: Line[] = [
  { title: '一拖就記', say: '按住卡片、拖到支出，\n記好了！', faces: ['write', 'thumb'] },
  { title: '拖到另一張卡＝轉帳', say: '領錢、轉帳，也是一拖。', faces: ['shock', 'happy'] },
  { title: '還能花多少，一眼就知道', say: '一天能花多少，\n我都幫你算好了。', faces: ['happy', 'love'] },
  { title: '舊資料，交給 AI 搬家', say: '用過別的記帳 App？\n交給你的 AI 搬過來。', faces: ['shock', 'thumb'] },
  { title: '拖拖帶你上手', say: '第一次用？\n我帶你走一遍！', faces: ['happy', 'love'] },
];

const INTRO = 90;
const OUTRO = 90;
export const FINAL_FRAMES = INTRO + CUTS_FRAMES + OUTRO;

/** 真機畫面縮小比例與位置（Cuts 的整張 1080×1920 一起縮） */
const K = 0.8;
const CUT_LEFT = (1080 - 1080 * K) / 2;
const CUT_TOP = 70;
/** 每幾格打一個字 */
const TYPE_EVERY = 2;
/** 泡泡在每段第幾格開始打字 */
const SAY_AT = 14;

/** 上方大字幕：白底圓角、黃邊，彈出進場 */
const Title: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const f = useCurrentFrame();
  const p = pop(f, 2, 9);
  const out = tween(f, dur - 5, dur, 1, 0);
  const size = text.length > 9 ? 64 : 78;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 46, display: 'flex', justifyContent: 'center', opacity: out }}>
      <div style={{
        fontFamily: FONT, fontWeight: 900, fontSize: size, color: C.brown, background: '#fff', padding: '16px 48px', borderRadius: 999,
        border: '7px solid #ffcf5a', boxShadow: '0 10px 0 #f0a93a, 0 20px 34px rgba(150,70,20,0.25)', transform: `scale(${p})`, whiteSpace: 'nowrap',
      }}>{text}</div>
    </div>
  );
};

/** 下方拖拖＋說話泡泡 */
const Tuo: React.FC<{ line: Line; dur: number }> = ({ line, dur }) => {
  const f = useCurrentFrame();
  const half = Math.round(dur * 0.55);
  const face = f < half ? line.faces[0] : line.faces[1];
  // 進場彈出；換表情時壓扁再彈回
  const enter = pop(f, 0, 8);
  const swap = f >= half ? pop(f, half, 7) : 1;
  const squash = f >= half && f < half + 10 ? 0.85 + 0.15 * swap : 1;
  const bob = Math.sin(f / 7) * 6;
  const shown = Math.max(0, Math.min(line.say.length, Math.floor((f - SAY_AT) / TYPE_EVERY) + 1));
  const bubble = pop(f, SAY_AT - 4, 10);
  const out = tween(f, dur - 5, dur, 1, 0);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1600, height: 300, opacity: out }}>
      <div style={{ position: 'absolute', left: 50, top: 20 + bob, width: 250, height: 250, transform: `scale(${enter * (2 - squash)}, ${enter * squash})`, transformOrigin: '50% 100%' }}>
        <Img src={staticFile(`tuo/${face}.png`)} style={{ width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 10px 12px rgba(120,50,30,.25))' }} />
      </div>
      {f >= SAY_AT - 4 && (
        <div style={{
          position: 'absolute', left: 320, top: 48, width: 700, minHeight: 150, boxSizing: 'border-box', padding: '22px 34px',
          background: '#fff', borderRadius: 40, border: '6px solid #ffcf5a', boxShadow: '0 14px 30px rgba(150,70,20,.22)',
          fontFamily: FONT, fontWeight: 800, fontSize: 48, lineHeight: 1.35, color: C.brown,
          transform: `scale(${bubble})`, transformOrigin: '0% 60%', display: 'flex', alignItems: 'center', whiteSpace: 'pre-line',
        }}>
          {/* 泡泡尾巴指向拖拖 */}
          <div style={{ position: 'absolute', left: -30, top: 62, width: 0, height: 0, borderTop: '18px solid transparent', borderBottom: '18px solid transparent', borderRight: '30px solid #ffcf5a' }} />
          <div style={{ position: 'absolute', left: -20, top: 66, width: 0, height: 0, borderTop: '14px solid transparent', borderBottom: '14px solid transparent', borderRight: '24px solid #fff' }} />
          <span>{line.say.slice(0, shown)}<span style={{ opacity: 0 }}>{line.say.slice(shown)}</span></span>
        </div>
      )}
    </div>
  );
};

/** 一段的音效：轉場咻、拖拖彈跳、字幕啵、打字滴答、換表情啵、段尾叮 */
const SegSfx: React.FC<{ line: Line; dur: number; idx: number }> = ({ line, dur }) => {
  const half = Math.round(dur * 0.55);
  const cues: [number, string, number][] = [
    [0, 'whoosh', 0.45],
    [2, 'pop', 0.6],
    [4, 'boing', 0.4],
    [half, 'pop3', 0.5],
  ];
  // 打字：每兩個字一聲，跳過標點
  [...line.say].forEach((ch, i) => {
    if (i % 2 === 0 && !/[，、。！？\s]/.test(ch)) cues.push([SAY_AT + i * TYPE_EVERY, 'tick', 0.22]);
  });
  return (
    <>
      {cues.map(([at, name, v], i) => (
        <Sequence key={i} from={at} durationInFrames={40} layout="none">
          <Audio src={staticFile(`sfx/${name}.wav`)} volume={v} />
        </Sequence>
      ))}
    </>
  );
};

/** 第一段結尾記好一筆、第三段放大完成時的「叮」 */
const EXTRA: [number, number][] = [
  [0, -24],
  [2, 44],
];

export const Final: React.FC = () => {
  let at = INTRO;
  const segs = SEGS.map((s, i) => {
    const from = at;
    at += segFrames(s);
    return { from, dur: segFrames(s), line: LINES[i], i };
  });
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Sequence durationInFrames={INTRO}>
        <OffthreadVideo src={staticFile('intro.mp4')} />
      </Sequence>

      <Sequence from={INTRO} durationInFrames={CUTS_FRAMES}>
        <Bg />
        <div style={{ position: 'absolute', left: CUT_LEFT, top: CUT_TOP, width: 1080, height: 1920, transform: `scale(${K})`, transformOrigin: '0 0' }}>
          <Cuts bare />
        </div>
      </Sequence>

      {segs.map(({ from, dur, line, i }) => (
        <Sequence key={i} from={from} durationInFrames={dur}>
          <Title text={line.title} dur={dur} />
          <Tuo line={line} dur={dur} />
          <SegSfx line={line} dur={dur} idx={i} />
        </Sequence>
      ))}

      {EXTRA.map(([seg, off], i) => {
        const s = segs[seg];
        const f = off < 0 ? s.from + s.dur + off : s.from + off;
        return (
          <Sequence key={'x' + i} from={f} durationInFrames={40} layout="none">
            <Audio src={staticFile('sfx/ding.wav')} volume={0.5} />
          </Sequence>
        );
      })}

      <Sequence from={INTRO + CUTS_FRAMES} durationInFrames={OUTRO}>
        <OffthreadVideo src={staticFile('outro.mp4')} />
      </Sequence>
    </AbsoluteFill>
  );
};
