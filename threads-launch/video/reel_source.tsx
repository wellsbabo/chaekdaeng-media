import React from 'react';
import {
  AbsoluteFill, Audio, Composition, Img, Sequence, interpolate, registerRoot,
  spring, staticFile, useCurrentFrame, useVideoConfig, Easing,
} from 'remotion';

const FPS = 30;
const BG = '#FBF4E8';
const GREEN = '#2E7D5B';
const INK = '#1F1A17';
const ACCENT = '#FF7A45';

const fontCss = `
@font-face{font-family:P;font-weight:500;src:url(${staticFile('Pretendard-Medium.ttf')})}
@font-face{font-family:P;font-weight:700;src:url(${staticFile('Pretendard-Bold.ttf')})}
@font-face{font-family:P;font-weight:800;src:url(${staticFile('Pretendard-ExtraBold.ttf')})}
@font-face{font-family:P;font-weight:900;src:url(${staticFile('Pretendard-Black.ttf')})}
`;

// ---------- helpers ----------
const ease = Easing.bezier(0.33, 0, 0.2, 1);
const sp = (f: number, delay = 0, damping = 14) =>
  spring({frame: f - delay, fps: FPS, config: {damping, mass: 0.9}});

// "**강조**" -> green spans
const Rich: React.FC<{text: string}> = ({text}) => (
  <>
    {text.split('\n').map((line, i) => (
      <div key={i}>
        {line.split(/(\*\*[^*]+\*\*)/).map((p, j) =>
          p.startsWith('**') ? (
            <span key={j} style={{color: GREEN}}>{p.slice(2, -2)}</span>
          ) : (
            <span key={j}>{p}</span>
          ),
        )}
      </div>
    ))}
  </>
);

const Caption: React.FC<{text: string; top?: number; size?: number; delay?: number}> = ({
  text, top = 150, size = 76, delay = 0,
}) => {
  const f = useCurrentFrame();
  const lines = text.split('\n');
  return (
    <div style={{position: 'absolute', top, left: 0, right: 0, textAlign: 'center',
      fontFamily: 'P', fontWeight: 800, fontSize: size, lineHeight: 1.28, color: INK,
      letterSpacing: -1.5}}>
      {lines.map((l, i) => {
        const s = sp(f, delay + i * 7, 16);
        return (
          <div key={i} style={{opacity: s, transform: `translateY(${(1 - s) * 40}px)`}}>
            <Rich text={l} />
          </div>
        );
      })}
    </div>
  );
};

// phone geometry
const SW = 760; // screen width on canvas
const K = SW / 1320; // raw px -> canvas px
const PX = (1080 - SW) / 2;

type Box = {x: number; y: number; w: number; h: number; r?: number}; // raw px

// animated highlight ring around a raw-px box (drawn in screen coords)
const Ring: React.FC<{b: Box; at: number; color?: string; label?: string; labelSide?: 'top' | 'bottom'; align?: 'center' | 'start' | 'end'}> = ({
  b, at, color = ACCENT, label, labelSide = 'bottom', align = 'center',
}) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const s = sp(f, at, 11);
  const pad = 14;
  const x = b.x * K - pad, y = b.y * K - pad, w = b.w * K + pad * 2, h = b.h * K + pad * 2;
  const pulse = (Math.sin(((f - at) / FPS) * Math.PI * 2 * 0.9) + 1) / 2;
  const glowR = 6 + pulse * 14;
  return (
    <>
      <div style={{position: 'absolute', left: x, top: y, width: w, height: h,
        borderRadius: (b.r ?? h / 2 / K) * K + pad, border: `6px solid ${color}`,
        boxShadow: `0 0 0 ${glowR}px ${color}33`,
        transform: `scale(${interpolate(s, [0, 1], [1.35, 1])})`, opacity: s}} />
      {label && (
        <div style={{position: 'absolute', left: align === 'center' ? x + w / 2 : align === 'start' ? x : x + w, top: labelSide === 'bottom' ? y + h + 14 : y - 74,
          transform: `translateX(${align === 'center' ? -50 : align === 'start' ? 0 : -100}%) scale(${sp(f, at + 6, 10)})`, transformOrigin: align === 'end' ? 'right center' : align === 'start' ? 'left center' : 'center', background: color, color: 'white',
          fontFamily: 'P', fontWeight: 800, fontSize: 36, padding: '12px 26px', borderRadius: 999,
          whiteSpace: 'nowrap', boxShadow: '0 8px 20px rgba(0,0,0,0.18)'}}>
          {label}
        </div>
      )}
    </>
  );
};

// phone with screenshot; camera zoom: {at, scale, cx, cy} in raw px focus
type Cam = {from: number; to: number; scale: number; fx: number; fy: number};
const Phone: React.FC<{src: string; top?: number; cams?: Cam[]; scrollY?: number; children?: React.ReactNode}> = ({
  src, top = 520, cams = [], scrollY = 0, children,
}) => {
  const f = useCurrentFrame();
  const enter = sp(f, 4, 18);
  // compute camera: interpolate through cams sequentially
  let scale = 1, fx = 660, fy = 1434;
  for (const c of cams) {
    const t = interpolate(f, [c.from, c.to], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
    scale = scale + (c.scale - scale) * t;
    fx = fx + (c.fx - fx) * t;
    fy = fy + (c.fy - fy) * t;
  }
  // translate so focus point stays near canvas center-ish (screen focus -> 1080/2, 1150)
  const focusCanvasX = PX + fx * K;
  const focusCanvasY = top + (fy - scrollY) * K;
  const zoomT = cams.length ? interpolate(f, [cams[0].from, cams[0].to], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease}) : 0;
  const targetX = 540, targetY = 1180;
  const tx = (targetX - focusCanvasX) * Math.min(1, Math.max(0, zoomT));
  const ty = (targetY - focusCanvasY) * Math.min(1, Math.max(0, zoomT));
  return (
    <div style={{position: 'absolute', inset: 0,
      transform: `translate(${tx}px, ${ty + (1 - enter) * 260}px) scale(${scale})`,
      transformOrigin: `${focusCanvasX}px ${focusCanvasY}px`, opacity: enter}}>
      <div style={{position: 'absolute', left: PX - 22, top: top - 22, width: SW + 44, height: 2000,
        background: '#1d1d1f', borderRadius: 96, boxShadow: '0 30px 80px rgba(80,50,20,0.25)'}} />
      <div style={{position: 'absolute', left: PX, top, width: SW, height: 1900, overflow: 'hidden', borderRadius: 76, background: '#FAF6EE'}}>
        <Img src={staticFile(src)} style={{width: SW, position: 'absolute', top: -scrollY * K}} />
        <div style={{position: 'absolute', left: 0, top: -scrollY * K, width: SW}}>{children}</div>
      </div>
    </div>
  );
};

const Bg: React.FC = () => (
  <AbsoluteFill style={{background: `linear-gradient(180deg, ${BG} 0%, #F6E7D0 100%)`}} />
);

const FadeOut: React.FC<{dur: number; children: React.ReactNode}> = ({dur, children}) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [dur - 10, dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return <AbsoluteFill style={{opacity: o}}>{children}</AbsoluteFill>;
};

// ---------- scenes ----------
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const s = sp(f, 14, 9);
  const bob = Math.sin(f / 9) * 8;
  return (
    <AbsoluteFill>
      <Bg />
      <Caption text={'서점에서 본 그 책,\n**도서관에서**\n**빌릴 수 있을까?**'} top={360} size={96} />
      <Img src={staticFile('sniff.png')} style={{position: 'absolute', left: 540 - 230, top: 1080 + bob,
        width: 460, transform: `scale(${s})`}} />
    </AbsoluteFill>
  );
};

const Snap: React.FC = () => {
  const f = useCurrentFrame();
  // ASC image 1320x2868 -> width 1080 => height 2347; slow pan down
  const y = interpolate(f, [10, 125], [0, -380], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
  const flash = interpolate(f, [28, 31, 40], [0, 0.85, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <Bg />
      <Img src={staticFile('01_Snap.png')} style={{position: 'absolute', width: 1080, top: y}} />
      <AbsoluteFill style={{background: 'white', opacity: flash}} />
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 90, textAlign: 'center'}}>
        <span style={{display: 'inline-block', background: INK, color: 'white', fontFamily: 'P', fontWeight: 800,
          fontSize: 44, padding: '18px 36px', borderRadius: 999, opacity: sp(f, 40),
          transform: `translateY(${(1 - sp(f, 40)) * 30}px)`}}>📷 표지만 찍으면 서재에 쏙</span>
      </div>
    </AbsoluteFill>
  );
};

// LibraryShelf: badges "도서관 대출 가능"
const SHELF_BADGES: Box[] = [
  {x: 528, y: 1116, w: 300, h: 80},
  {x: 528, y: 1996, w: 300, h: 80},
  {x: 528, y: 2436, w: 300, h: 80},
];
const LibShelf: React.FC = () => (
  <AbsoluteFill>
    <Bg />
    <Phone src="07_LibraryShelf.png" top={470}
      cams={[{from: 45, to: 80, scale: 1.22, fx: 660, fy: 1700}]}>
      <Ring b={SHELF_BADGES[0]} at={80} label="바로 빌릴 수 있어요" labelSide="bottom" />
      <Ring b={SHELF_BADGES[1]} at={100} />
      <Ring b={SHELF_BADGES[2]} at={118} />
    </Phone>
    <div style={{position: 'absolute', inset: 0, height: 440, background: `linear-gradient(${BG} 78%, ${BG}00)`}} />
    <Caption text={'찍어 둔 책마다\n**도서관 대출 가능** 표시'} top={130} />
  </AbsoluteFill>
);

// LibraryDetail: nearby library card
const CARD: Box = {x: 60, y: 1690, w: 1200, h: 750, r: 70};
const PILL: Box = {x: 1008, y: 1866, w: 198, h: 82};
const FIND: Box = {x: 114, y: 2256, w: 554, h: 132};
const LibDetail: React.FC = () => (
  <AbsoluteFill>
    <Bg />
    <Phone src="08_LibraryDetail.png" top={470} scrollY={650}
      cams={[{from: 30, to: 65, scale: 1.3, fx: 660, fy: 2000}, {from: 120, to: 150, scale: 1.45, fx: 700, fy: 2010}]}>
      <Ring b={CARD} at={62} color={GREEN} />
      <Ring b={PILL} at={150} label="중앙도서관에서 대출 가능!" labelSide="bottom" align="end" />
      <Ring b={FIND} at={190} color={GREEN} label="내 주변 도서관 바로 찾기" labelSide="bottom" align="start" />
    </Phone>
    <div style={{position: 'absolute', inset: 0, height: 440, background: `linear-gradient(${BG} 78%, ${BG}00)`}} />
    <Caption text={'근처 도서관 어디서\n**빌릴 수 있는지** 한눈에'} top={130} />
  </AbsoluteFill>
);

const Simple: React.FC<{src: string; text: string; scrollY?: number; focus?: Box}> = ({src, text, scrollY = 0, focus}) => (
  <AbsoluteFill>
    <Bg />
    <Phone src={src} top={470} scrollY={scrollY}
      cams={focus ? [{from: 40, to: 80, scale: 1.18, fx: focus.x + focus.w / 2, fy: focus.y + focus.h / 2}] : []}>
      {focus && <Ring b={focus} at={78} color={GREEN} />}
    </Phone>
    <div style={{position: 'absolute', inset: 0, height: 440, background: `linear-gradient(${BG} 78%, ${BG}00)`}} />
    <Caption text={text} top={130} />
  </AbsoluteFill>
);

const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Bg />
      <Caption text={'서점에서 찰칵,\n**도서관에서 빌려 읽기**'} top={420} size={92} />
      <Img src={staticFile('cheer.png')} style={{position: 'absolute', left: 540 - 220, top: 900, width: 440,
        transform: `scale(${sp(f, 16, 9)}) rotate(${Math.sin(f / 10) * 3}deg)`}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 1560, textAlign: 'center', opacity: sp(f, 30),
        fontFamily: 'P', fontWeight: 800, fontSize: 48, color: INK}}>
        <span style={{background: 'white', padding: '20px 40px', borderRadius: 999,
          boxShadow: '0 10px 30px rgba(0,0,0,0.08)'}}>앱스토어에서 <span style={{color: GREEN}}>'책댕'</span></span>
      </div>
    </AbsoluteFill>
  );
};

// ---------- timeline ----------
const S = (sec: number) => Math.round(sec * FPS);
const SCENES: {d: number; el: React.ReactNode}[] = [
  {d: S(3.5), el: <Hook />},
  {d: S(4.5), el: <Snap />},
  {d: S(7), el: <LibShelf />},
  {d: S(8), el: <LibDetail />},
  {d: S(4), el: <Simple src="01_Today.png" text={'읽는 책과 발자국을\n**한눈에**'} />},
  {d: S(4), el: <Simple src="04_Quotes.png" text={'마음에 남은 문장은\n**페이지째 찍어서**'} />},
  {d: S(4), el: <Simple src="05_Stats.png" text={'올해 읽은 책\n**장르·작가 통계**까지'} />},
  {d: S(4), el: <Simple src="06_Recap.png" text={'연말엔 **리캡 카드**로\n스토리 공유'} />},
  {d: S(4), el: <End />},
];
export const TOTAL = SCENES.reduce((a, s) => a + s.d, 0);

const Main: React.FC = () => {
  let t = 0;
  return (
    <AbsoluteFill style={{background: BG}}>
      <style>{fontCss}</style>
      <Audio src={staticFile('lofi-study-calm-peaceful.mp3')} volume={(f) =>
        interpolate(f, [0, 15, TOTAL - 30, TOTAL], [0, 0.5, 0.5, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})} />
      {SCENES.map((s, i) => {
        const from = t; t += s.d;
        return (
          <Sequence key={i} from={from} durationInFrames={s.d}>
            {i < SCENES.length - 1 ? <FadeOut dur={s.d}>{s.el}</FadeOut> : s.el}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <Composition id="Reel" component={Main} durationInFrames={TOTAL} fps={FPS} width={1080} height={1920} />
);
registerRoot(Root);
