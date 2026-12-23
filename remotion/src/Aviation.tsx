// Animated aviation diagrams for the "diagram" visual type. Each `v.diagram` value is one scene.
// All motion is keyed to the narration window (ctx.s0..ctx.s1) so it lines up with the voice.
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { Theme } from "./types";

type Ctx = { theme: Theme; s0: number; s1: number };
const HEAD = "Montserrat, Inter, sans-serif";
const BODY = "Inter, sans-serif";
const EASE = Easing.bezier(0.45, 0, 0.2, 1);
const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const RAD = Math.PI / 180;

// progress 0..1 between fractions a..b of the narration window
const usePh = (ctx: Ctx) => {
  const frame = useCurrentFrame();
  return (a: number, b: number) => {
    const span = ctx.s1 - ctx.s0;
    return interpolate(frame, [ctx.s0 + span * a, ctx.s0 + span * b], [0, 1], { ...CL, easing: EASE });
  };
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- shared bits
const Heading: React.FC<{ text: string; ctx: Ctx; center?: boolean }> = ({ text, ctx, center }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [2, 22], [0, 1], { ...CL, easing: EASE });
  const bar = interpolate(frame, [10, 34], [0, 1], { ...CL, easing: EASE });
  return (
    <div style={{ position: "absolute", top: 250, left: 70, right: 70, textAlign: "center" }}>
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: 76, lineHeight: 1.08, letterSpacing: -1.5, color: ctx.theme.text, textWrap: "balance", opacity: p, transform: `translateY(${(1 - p) * 30}px)` } as React.CSSProperties}>{text}</div>
      <div style={{ height: 8, width: 170 * bar, borderRadius: 4, margin: "22px auto 0", background: `linear-gradient(90deg, ${ctx.theme.accent}, ${ctx.theme.accent2})` }} />
    </div>
  );
};

const Arrow: React.FC<{ x: number; y: number; angle: number; len: number; color: string; p?: number; w?: number; label?: string; labelPos?: "end" | "left" | "right"; dashed?: boolean; fontSize?: number }> = ({
  x, y, angle, len, color, p = 1, w = 12, label, labelPos = "end", dashed, fontSize = 38,
}) => {
  const L = len * p;
  if (L < 4) return null;
  const dx = Math.sin(angle * RAD), dy = -Math.cos(angle * RAD);
  const head = Math.min(38, L * 0.5);
  const ex = x + dx * L, ey = y + dy * L;
  const bx = ex - dx * head, by = ey - dy * head;
  const nx = -dy, ny = dx;
  const endOff = 46 + Math.abs(dx) * (label?.length ?? 0) * fontSize * 0.3;
  const lx = labelPos === "end" ? ex + dx * endOff : ex - dx * L * 0.45 + nx * (labelPos === "right" ? 1 : -1) * 130;
  const ly = labelPos === "end" ? ey + dy * endOff : ey - dy * L * 0.45 + ny * (labelPos === "right" ? 1 : -1) * 60;
  return (
    <g opacity={Math.min(1, p * 2)}>
      <line x1={x} y1={y} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={dashed ? "18 14" : undefined} />
      <polygon points={`${ex},${ey} ${bx + nx * head * 0.55},${by + ny * head * 0.55} ${bx - nx * head * 0.55},${by - ny * head * 0.55}`} fill={color} />
      {label && (
        <text x={lx} y={ly + fontSize * 0.35} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={fontSize} fill={color} opacity={interpolate(p, [0.6, 1], [0, 1], CL)}>
          {label}
        </text>
      )}
    </g>
  );
};

const Pill: React.FC<{ x: number; y: number; text: string; p: number; ctx: Ctx; color?: string; size?: number }> = ({ x, y, text, p, ctx, color, size = 34 }) => {
  if (p <= 0) return null;
  const w = text.length * size * 0.62 + 56;
  const h = size + 30;
  return (
    <g opacity={p} transform={`translate(${x} ${y + (1 - p) * 20}) scale(${0.9 + 0.1 * p})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill="rgba(3,12,30,0.78)" stroke={color ?? ctx.theme.accent} strokeWidth={3} />
      <text x={0} y={size * 0.36} textAnchor="middle" fontFamily={BODY} fontWeight={700} fontSize={size} fill={ctx.theme.text}>
        {text}
      </text>
    </g>
  );
};

const Cloud: React.FC<{ x: number; y: number; s: number; o: number }> = ({ x, y, s, o }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o} fill="white">
    <ellipse cx={0} cy={0} rx={120} ry={46} />
    <ellipse cx={-60} cy={-22} rx={60} ry={50} />
    <ellipse cx={40} cy={-38} rx={74} ry={62} />
  </g>
);

const Clouds: React.FC<{ speed?: number; dir?: "left" | "down" }> = ({ speed = 2, dir = "left" }) => {
  const frame = useCurrentFrame();
  const seeds = [
    [150, 520, 1.0, 0.1], [820, 380, 0.8, 0.08], [400, 900, 1.2, 0.07], [950, 1180, 0.7, 0.07], [200, 1450, 1.1, 0.06], [760, 1650, 0.9, 0.07], [600, 700, 0.6, 0.05],
  ];
  return (
    <g>
      {seeds.map(([x, y, s, o], i) => {
        const v = speed * (0.6 + s * 0.5);
        const off = frame * v;
        const cx = dir === "left" ? ((((x - off) % 1500) + 1500) % 1500) - 210 : x;
        const cy = dir === "down" ? ((((y + off) % 2300) + 2300) % 2300) - 200 : y;
        return <Cloud key={i} x={cx} y={cy} s={s} o={o} />;
      })}
    </g>
  );
};

// ---------------------------------------------------------------- planes
const BODY_FILL = "url(#bodyGrad)";
const Defs: React.FC<{ ctx: Ctx }> = ({ ctx }) => (
  <defs>
    <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="1" stopColor="#c7d6e6" />
    </linearGradient>
    <linearGradient id="wingGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#e9f0f7" />
      <stop offset="1" stopColor="#9fb4c9" />
    </linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="8" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#000" floodOpacity="0.35" />
    </filter>
    <radialGradient id="spot" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stopColor={ctx.theme.accent} stopOpacity="0.22" />
      <stop offset="1" stopColor={ctx.theme.accent} stopOpacity="0" />
    </radialGradient>
  </defs>
);

// Seen from behind (so the plane's right wing is on the viewer's right). Positive roll = right wing down.
const PlaneRear: React.FC<{ x: number; y: number; s: number; roll: number; ail?: number; hi?: number; accent: string }> = ({ x, y, s, roll, ail = 0, hi = 0, accent }) => {
  const wing = (side: 1 | -1) => {
    const f = (px: number, py: number) => `${px * side},${py}`;
    const d = -ail * side * 16; // right aileron up (negative y) when ail > 0
    return (
      <g key={side}>
        <polygon points={[f(30, -6), f(450, -46), f(458, -30), f(30, 30)].join(" ")} fill="url(#wingGrad)" />
        <polygon points={[f(318, -30 + d * 0.3), f(446, -43 + d), f(452, -30 + d), f(318, -16 + d * 0.3)].join(" ")} fill={hi > 0 ? accent : "#8aa0b6"} opacity={0.5 + 0.5 * hi} filter={hi > 0.5 ? "url(#glow)" : undefined} />
        <ellipse cx={200 * side} cy={44} rx={40} ry={36} fill="#dfe8f1" stroke="#7f93a8" strokeWidth={4} />
        <ellipse cx={200 * side} cy={44} rx={20} ry={18} fill="#2b3a4c" />
        <rect x={side > 0 ? 194 : -206} y={6} width={12} height={22} fill="#b8c7d6" />
      </g>
    );
  };
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${roll})`} filter="url(#shadow)">
      <polygon points="-175,-48 175,-48 168,-36 -168,-36" fill="url(#wingGrad)" />
      <polygon points="-14,-40 -6,-230 10,-230 14,-40" fill="url(#bodyGrad)" />
      {wing(-1)}
      {wing(1)}
      <circle cx={0} cy={0} r={64} fill={BODY_FILL} />
      <circle cx={0} cy={0} r={64} fill="none" stroke="#9fb4c9" strokeWidth={4} />
      <circle cx={0} cy={4} r={26} fill="#a7b8c9" />
    </g>
  );
};

// Top view, nose up. `yaw` rotates the plane, `rud` deflects the rudder (positive = trailing edge to the right).
const PlaneTop: React.FC<{ x: number; y: number; s: number; yaw: number; rud?: number; hiRud?: number; accent: string }> = ({ x, y, s, yaw, rud = 0, hiRud = 0, accent }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${yaw})`} filter="url(#shadow)">
    <polygon points="-24,-20 -320,80 -320,108 -24,62" fill="url(#wingGrad)" />
    <polygon points="24,-20 320,80 320,108 24,62" fill="url(#wingGrad)" />
    <rect x={-150} y={28} width={30} height={64} rx={12} fill="#9fb4c9" />
    <rect x={120} y={28} width={30} height={64} rx={12} fill="#9fb4c9" />
    <polygon points="-20,160 -120,212 -120,228 -20,206" fill="url(#wingGrad)" />
    <polygon points="20,160 120,212 120,228 20,206" fill="url(#wingGrad)" />
    <path d="M0,-230 C 30,-226 34,-180 34,-120 L 30,200 C 26,226 -26,226 -30,200 L -34,-120 C -34,-180 -30,-226 0,-230 Z" fill={BODY_FILL} />
    <path d="M-16,-196 Q0,-212 16,-196 L 14,-182 Q0,-190 -14,-182 Z" fill="#2b3a4c" />
    <rect x={-5} y={150} width={10} height={60} rx={4} fill="#b8c7d6" />
    <g transform={`rotate(${-rud} 0 208)`}>
      <rect x={-6} y={206} width={12} height={40} rx={5} fill={hiRud > 0 ? accent : "#8aa0b6"} filter={hiRud > 0.5 ? "url(#glow)" : undefined} />
    </g>
  </g>
);

// Side view, nose right. `pitch` positive = nose up. `elev` positive = elevator trailing edge up.
const PlaneSide: React.FC<{ x: number; y: number; s: number; pitch: number; elev?: number; hiElev?: number; accent: string }> = ({ x, y, s, pitch, elev = 0, hiElev = 0, accent }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${-pitch})`} filter="url(#shadow)">
    <polygon points="-230,-42 -330,-200 -286,-200 -150,-42" fill="url(#wingGrad)" />
    <path d="M-345,-18 C -340,-38 -320,-46 -290,-46 L 250,-46 C 320,-44 360,-20 372,4 C 360,24 330,36 260,36 L -290,36 C -330,30 -350,8 -345,-18 Z" fill={BODY_FILL} />
    <path d="M300,-36 C 330,-32 350,-18 358,-4 L 318,-4 Z" fill="#2b3a4c" />
    {new Array(14).fill(0).map((_, i) => (
      <rect key={i} x={-220 + i * 34} y={-26} width={14} height={16} rx={6} fill="#5b6f86" />
    ))}
    <polygon points="-90,6 120,6 150,16 -80,18" fill="#9fb4c9" />
    <rect x={10} y={20} width={110} height={40} rx={18} fill="#cfdae6" stroke="#8aa0b6" strokeWidth={3} />
    <polygon points="-325,-14 -230,-14 -236,-4 -325,-4" fill="url(#wingGrad)" />
    <g transform={`rotate(${elev} -325 -9)`}>
      <rect x={-372} y={-14} width={50} height={10} rx={4} fill={hiElev > 0 ? accent : "#8aa0b6"} filter={hiElev > 0.5 ? "url(#glow)" : undefined} />
    </g>
  </g>
);

const Car: React.FC<{ x: number; y: number; rot: number; steer: number; accent: string }> = ({ x, y, rot, steer, accent }) => {
  const wheel = (wx: number, wy: number, a: number) => (
    <g transform={`translate(${wx} ${wy}) rotate(${a})`}>
      <rect x={-12} y={-24} width={24} height={48} rx={7} fill="#111827" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`} filter="url(#shadow)">
      {wheel(-58, -62, steer)}
      {wheel(58, -62, steer)}
      {wheel(-58, 66, 0)}
      {wheel(58, 66, 0)}
      <rect x={-56} y={-118} width={112} height={236} rx={34} fill={accent} />
      <rect x={-44} y={-62} width={88} height={52} rx={12} fill="#1e293b" />
      <rect x={-40} y={52} width={80} height={34} rx={10} fill="#1e293b" />
      <rect x={-40} y={-8} width={80} height={56} rx={10} fill="rgba(255,255,255,0.25)" />
      <rect x={-44} y={-116} width={22} height={10} rx={4} fill="#fef9c3" />
      <rect x={22} y={-116} width={22} height={10} rx={4} fill="#fef9c3" />
    </g>
  );
};

// ---------------------------------------------------------------- scenes (vertical 1080x1920)
// Reel safe area: keep key content between y ~ 420 and ~ 1400 (captions sit below, UI above/below).
const W = 1080, H = 1920;
const Stage: React.FC<{ ctx: Ctx; children: React.ReactNode; heading?: string }> = ({ ctx, children, heading }) => (
  <AbsoluteFill>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
      <Defs ctx={ctx} />
      {children}
    </svg>
    {heading && <Heading text={heading} ctx={ctx} />}
  </AbsoluteFill>
);

// 1. Hook: a car rounds a bend because the road pushes on its tires.
const CarTurn: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const ph = usePh(ctx);
  const C = { x: 720, y: 1240 }, R = 360;
  const lead = 420, arc = (Math.PI / 2) * R, exit = 520, total = lead + arc + exit;
  const d = ph(0.0, 0.95) * total;
  let x: number, y: number, rot: number;
  if (d < lead) {
    x = C.x - R; y = C.y + lead - d; rot = 0;
  } else if (d < lead + arc) {
    const th = Math.PI + (d - lead) / R;
    x = C.x + R * Math.cos(th); y = C.y + R * Math.sin(th); rot = th / RAD - 180;
  } else {
    x = C.x + (d - lead - arc); y = C.y - R; rot = 90;
  }
  const onArc = interpolate(d, [lead - 80, lead + 40, lead + arc - 60, lead + arc + 60], [0, 1, 1, 0], CL);
  const roadPath = `M ${C.x - R} 2100 L ${C.x - R} ${C.y} A ${R} ${R} 0 0 1 ${C.x} ${C.y - R} L 1400 ${C.y - R}`;
  const toC = Math.atan2(C.x - x, -(C.y - y)) / RAD;
  return (
    <Stage ctx={ctx} heading={v.heading}>
      <path d={roadPath} stroke="rgba(255,255,255,0.12)" strokeWidth={262} fill="none" />
      <path d={roadPath} stroke="#1f2937" strokeWidth={240} fill="none" opacity={0.9} />
      <path d={roadPath} stroke="#fde68a" strokeWidth={8} fill="none" strokeDasharray="40 34" opacity={0.7} />
      <Car x={x} y={y} rot={rot} steer={28 * onArc} accent={ctx.theme.accent2} />
      <Arrow x={x} y={y} angle={toC} len={190} color={ctx.theme.accent} p={onArc} w={14} label={v.force ?? "Grip"} fontSize={44} />
    </Stage>
  );
};

// 2. Up in the sky: no road at all.
const NoGround: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const ph = usePh(ctx);
  const enter = interpolate(frame, [0, 40], [0, 1], { ...CL, easing: EASE });
  const bob = Math.sin(frame / 22) * 10;
  const q = ph(0.6, 0.78);
  const l1 = ph(0.02, 0.16), l2 = ph(0.3, 0.44);
  const txt = (p: number, color: string, t: string) => (
    <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)`, color }}>{t}</div>
  );
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
        <Defs ctx={ctx} />
        <Clouds speed={3.2} />
        <PlaneSide x={mix(-400, 560, enter)} y={980 + bob} s={0.98} pitch={Math.sin(frame / 30) * 1.2} accent={ctx.theme.accent} />
        <g opacity={q} transform={`translate(${W / 2} 1300) scale(${0.6 + 0.4 * q})`}>
          <circle r={100} fill="rgba(3,12,30,0.6)" stroke={ctx.theme.accent} strokeWidth={6} />
          <text y={54} textAnchor="middle" fontFamily={HEAD} fontWeight={900} fontSize={156} fill={ctx.theme.accent}>?</text>
        </g>
      </svg>
      <div style={{ position: "absolute", top: 260, left: 0, right: 0, textAlign: "center", fontFamily: HEAD, fontWeight: 900, fontSize: 96, lineHeight: 1.08, letterSpacing: -2 }}>
        {txt(l1, ctx.theme.text, v.line1)}
        {txt(l2, ctx.theme.accent, v.line2)}
      </div>
      <div style={{ position: "absolute", top: 560, left: 60, right: 60, textAlign: "center", fontFamily: HEAD, fontWeight: 800, fontSize: 62, color: ctx.theme.text, opacity: q, transform: `translateY(${(1 - q) * 30}px)` }}>
        {v.question}
      </div>
    </AbsoluteFill>
  );
};

// 3. Lift balances weight. 4. Banking tilts lift.
const LiftBank: React.FC<{ v: any; ctx: Ctx; bank: boolean }> = ({ v, ctx, bank }) => {
  const frame = useCurrentFrame();
  const ph = usePh(ctx);
  const cx = 540, cy = 1000;
  const roll = bank ? 30 * ph(0.05, 0.35) : 0;
  const lift = bank ? 1 : ph(0.05, 0.35);
  const weight = ph(0.45, 0.7);
  const comp1 = bank ? ph(0.5, 0.66) : 0;
  const comp2 = bank ? ph(0.7, 0.86) : 0;
  const L = 390;
  const bob = Math.sin(frame / 24) * 6;
  const hx = cx + Math.sin(roll * RAD) * L, hy = cy - Math.cos(roll * RAD) * L;
  const streaks = new Array(18).fill(0).map((_, i) => {
    const sp = 14 + (i % 5) * 4;
    const yy = 560 + ((i * 53) % 820);
    const xx = ((((i * 311) - frame * sp) % 1400) + 1400) % 1400 - 160;
    return <line key={i} x1={xx} y1={yy} x2={xx + 110} y2={yy} stroke="white" strokeOpacity={0.12} strokeWidth={3} strokeLinecap="round" />;
  });
  return (
    <Stage ctx={ctx} heading={v.heading}>
      {streaks}
      <circle cx={cx} cy={cy} r={480} fill="url(#spot)" />
      <g transform={`translate(0 ${bob})`}>
        <PlaneRear x={cx} y={cy} s={0.82} roll={roll} accent={ctx.theme.accent} />
        <Arrow x={cx} y={cy - 50} angle={roll} len={L - 50} color={ctx.theme.accent} p={lift} w={16} label={v.lift ?? "Lift"} fontSize={46} />
        {!bank && <Arrow x={cx} y={cy + 50} angle={180} len={230} color={ctx.theme.accent2} p={weight} w={16} label={v.weight ?? "Weight"} fontSize={46} />}
        {bank && (
          <g>
            <line x1={hx} y1={hy} x2={cx} y2={hy} stroke="white" strokeOpacity={0.35 * comp2} strokeWidth={4} strokeDasharray="10 10" />
            <line x1={hx} y1={hy} x2={hx} y2={cy} stroke="white" strokeOpacity={0.35 * comp2} strokeWidth={4} strokeDasharray="10 10" />
            <Arrow x={cx} y={cy - 50} angle={0} len={Math.cos(roll * RAD) * L - 50} color="#fde68a" p={comp1} w={12} dashed label={v.up ?? "Holds it up"} labelPos="left" fontSize={36} />
            <Arrow x={cx} y={cy} angle={90} len={Math.sin(roll * RAD) * L + 60} color="#86efac" p={comp2} w={14} label={v.side ?? "Turns it"} fontSize={40} />
          </g>
        )}
      </g>
      {bank && (
        <g opacity={ph(0.2, 0.4)}>
          <text x={cx} y={cy + 300} textAnchor="middle" fontFamily={HEAD} fontWeight={900} fontSize={72} fill={ctx.theme.text}>{Math.round(roll)}°</text>
          <text x={cx} y={cy + 350} textAnchor="middle" fontFamily={BODY} fontWeight={600} fontSize={32} fill={ctx.theme.muted}>{v.angleLabel ?? "bank angle"}</text>
        </g>
      )}
    </Stage>
  );
};

// 5. Ailerons: one up, one down, the plane rolls.
const Ailerons: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const ph = usePh(ctx);
  const cx = 540, cy = 980, s = 0.98;
  const hi = ph(0.02, 0.2);
  const ail = ph(0.3, 0.45);
  const forces = ph(0.5, 0.62);
  const roll = 26 * ph(0.62, 0.92);
  const tip = (side: 1 | -1) => {
    const px = side * 390 * s, py = -40 * s;
    const c = Math.cos(roll * RAD), sn = Math.sin(roll * RAD);
    return { x: cx + px * c - py * sn, y: cy + px * sn + py * c };
  };
  const Lt = tip(-1), Rt = tip(1);
  return (
    <Stage ctx={ctx} heading={v.heading}>
      <circle cx={cx} cy={cy} r={480} fill="url(#spot)" />
      <PlaneRear x={cx} y={cy} s={s} roll={roll} ail={ail} hi={hi} accent={ctx.theme.accent} />
      <Arrow x={Lt.x} y={Lt.y - 30} angle={roll} len={170} color="#86efac" p={forces} label={v.upLabel ?? "Rises"} fontSize={40} />
      <Arrow x={Rt.x} y={Rt.y + 30} angle={180 + roll} len={170} color="#fca5a5" p={forces} label={v.downLabel ?? "Drops"} fontSize={40} />
      <Pill x={cx} y={cy + 300} text={v.label ?? "Ailerons"} p={hi} ctx={ctx} size={40} />
      <line x1={cx - 110} y1={cy + 265} x2={Lt.x + 50} y2={Lt.y + 20} stroke={ctx.theme.accent} strokeWidth={3} strokeOpacity={0.7 * hi * (1 - forces)} />
      <line x1={cx + 110} y1={cy + 265} x2={Rt.x - 50} y2={Rt.y + 20} stroke={ctx.theme.accent} strokeWidth={3} strokeOpacity={0.7 * hi * (1 - forces)} />
    </Stage>
  );
};

// 6. Rudder keeps the nose pointed into the turn.
const Rudder: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const ph = usePh(ctx);
  const cx = 540, cy = 1040, s = 0.85;
  const bad = ph(0.05, 0.3);
  const fix = ph(0.5, 0.72);
  const yaw = -14 * bad * (1 - fix) + 10 * fix;
  const rud = 22 * ph(0.46, 0.62);
  const hiR = ph(0.4, 0.5);
  const path = `M ${cx} ${cy + 40} C ${cx} ${cy - 200}, ${cx + 60} ${cy - 360}, ${cx + 330} ${cy - 460}`;
  const wrongCol = "#fca5a5";
  const tailY = cy + 215 * s;
  return (
    <Stage ctx={ctx} heading={v.heading}>
      <Clouds speed={2.4} dir="down" />
      <path d={path} stroke={ctx.theme.accent} strokeWidth={8} fill="none" strokeDasharray="26 22" strokeDashoffset={-frame * 2} opacity={0.8} />
      <PlaneTop x={cx} y={cy} s={s} yaw={yaw} rud={rud} hiRud={hiR} accent={ctx.theme.accent} />
      <g opacity={bad * (1 - fix)}>
        <Arrow x={cx - 40} y={cy - 260} angle={-70} len={150} color={wrongCol} w={10} />
      </g>
      <Pill x={300} y={650} text={v.bad ?? "Nose swings out"} p={bad * (1 - fix)} ctx={ctx} color={wrongCol} />
      <Pill x={300} y={650} text={v.good ?? "Smooth turn"} p={ph(0.74, 0.86)} ctx={ctx} color="#86efac" />
      <Pill x={810} y={1290} text={v.label ?? "Rudder"} p={hiR} ctx={ctx} size={40} />
      <line x1={700} y1={1285} x2={cx + 12} y2={tailY + 20} stroke={ctx.theme.accent} strokeWidth={3} strokeOpacity={0.7 * hiR} />
    </Stage>
  );
};

// 7. Elevator: pull back for more lift.
const Elevator: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const ph = usePh(ctx);
  const cx = 580, cy = 1000, s = 0.88;
  const hi = ph(0.2, 0.32);
  const elev = 20 * ph(0.3, 0.45);
  const pitch = 7 * ph(0.38, 0.6);
  const grow = ph(0.45, 0.66);
  const seat = ph(0.76, 0.88);
  const bob = Math.sin(frame / 24) * 6;
  const tail = { x: cx + -350 * s * Math.cos(pitch * RAD), y: cy + 350 * s * Math.sin(pitch * RAD) + bob };
  return (
    <Stage ctx={ctx} heading={v.heading}>
      <Clouds speed={3} />
      <circle cx={cx} cy={cy} r={460} fill="url(#spot)" />
      <PlaneSide x={cx} y={cy + bob} s={s} pitch={pitch} elev={elev} hiElev={hi} accent={ctx.theme.accent} />
      <Arrow x={cx + 15} y={cy - 40 + bob} angle={0} len={mix(210, 330, grow)} color={ctx.theme.accent} w={16} p={ph(0.0, 0.15)} label={grow > 0.5 ? (v.more ?? "More lift") : (v.lift ?? "Lift")} fontSize={46} />
      <Pill x={Math.max(170, tail.x)} y={tail.y + 150} text={v.label ?? "Elevator"} p={hi} ctx={ctx} size={40} />
      <line x1={Math.max(170, tail.x)} y1={tail.y + 112} x2={tail.x - 20} y2={tail.y - 8} stroke={ctx.theme.accent} strokeWidth={3} strokeOpacity={0.7 * hi} />
      <Pill x={W / 2} y={1300} text={v.seat ?? "Pressed into your seat"} p={seat} ctx={ctx} color="#fde68a" size={40} />
    </Stage>
  );
};

// 8. The whole manoeuvre from above, with a checklist building inside the U-turn.
const FullTurn: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const ph = usePh(ctx);
  const C = { x: 540, y: 820 }, R = 300;
  const lead = 520, arc = Math.PI * R, exit = 520, total = lead + arc + exit;
  const d = ph(0.0, 0.94) * total;
  let x: number, y: number, rot: number;
  if (d < lead) {
    x = C.x - R; y = C.y + lead - d; rot = 0;
  } else if (d < lead + arc) {
    const th = Math.PI + (d - lead) / R;
    x = C.x + R * Math.cos(th); y = C.y + R * Math.sin(th); rot = th / RAD - 180;
  } else {
    x = C.x + R; y = C.y + (d - lead - arc); rot = 180;
  }
  const pathD = `M ${C.x - R} ${C.y + lead} L ${C.x - R} ${C.y} A ${R} ${R} 0 0 1 ${C.x + R} ${C.y} L ${C.x + R} ${C.y + exit}`;
  const steps: string[] = v.steps ?? ["Bank", "Rudder", "Pull back", "Roll level"];
  const at = [lead * 0.55, lead + arc * 0.15, lead + arc * 0.45, lead + arc * 0.95];
  return (
    <Stage ctx={ctx} heading={v.heading}>
      <path d={pathD} stroke="white" strokeOpacity={0.12} strokeWidth={10} fill="none" strokeDasharray="22 18" />
      <path d={pathD} stroke={ctx.theme.accent} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={`${d} 99999`} filter="url(#glow)" />
      {steps.map((t, i) => {
        const p = interpolate(d, [at[i], at[i] + 90], [0, 1], { ...CL, easing: EASE });
        return <Pill key={i} x={C.x} y={C.y - 60 + i * 120} text={`${i + 1}. ${t}`} p={p} ctx={ctx} size={40} />;
      })}
      <PlaneTop x={x} y={y} s={0.32} yaw={rot} rud={0} accent={ctx.theme.accent} />
    </Stage>
  );
};

export const Diagram: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  switch (v.diagram) {
    case "car":
      return <CarTurn v={v} ctx={ctx} />;
    case "sky":
      return <NoGround v={v} ctx={ctx} />;
    case "lift":
      return <LiftBank v={v} ctx={ctx} bank={false} />;
    case "bank":
      return <LiftBank v={v} ctx={ctx} bank />;
    case "ailerons":
      return <Ailerons v={v} ctx={ctx} />;
    case "rudder":
      return <Rudder v={v} ctx={ctx} />;
    case "elevator":
      return <Elevator v={v} ctx={ctx} />;
    default:
      return <FullTurn v={v} ctx={ctx} />;
  }
};
