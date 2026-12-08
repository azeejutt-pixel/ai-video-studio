import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Icon } from "./Icons";
import { IconName, SceneProps, Theme } from "./types";

const HEAD = "Montserrat, Inter, sans-serif";
const BODY = "Inter, sans-serif";

// vertical: 9:16 reel layout (captions and the app UI cover the lower third, so content sits higher)
type Ctx = { theme: Theme; s0: number; s1: number; vertical: boolean };

// Frame (scene-local) at which the i-th of n items appears, spread across the narration.
const revealAt = (i: number, n: number, { s0, s1 }: Ctx) => Math.round(s0 + 6 + ((s1 - s0) * 0.75 * i) / Math.max(1, n));

const useEnter = (delay: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.8 } });
};

// A large icon that pops in, draws itself, then floats gently.
const HeroIcon: React.FC<{ name: IconName; ctx: Ctx; size: number; delay?: number; color?: string }> = ({ name, ctx, size, delay = 0, color }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 9, mass: 0.7 } });
  const draw = interpolate(frame, [delay, delay + 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const bob = Math.sin((frame - delay) / 14) * 8;
  const tilt = Math.sin((frame - delay) / 22) * 4;
  return (
    <div style={{ position: "relative", width: size, height: size, transform: `translateY(${bob}px) rotate(${tilt + (1 - p) * -25}deg) scale(${p})`, filter: `drop-shadow(0 0 28px ${ctx.theme.accent}66)` }}>
      <Icon name={name} size={size} color={color ?? ctx.theme.accent} progress={draw} strokeWidth={1.3} />
      {name === "onion" && <Tears ctx={ctx} size={size} delay={delay + 24} />}
    </div>
  );
};

// Little tear drops falling past the onion: the hook's visual gag.
const Tears: React.FC<{ ctx: Ctx; size: number; delay: number }> = ({ ctx, size, delay }) => {
  const frame = useCurrentFrame() - delay;
  if (frame < 0) return null;
  return (
    <>
      {[0, 1, 2].map((i) => {
        const period = 46;
        const t = ((frame + i * 17) % period) / period;
        const x = size * (i === 0 ? -0.08 : i === 1 ? 0.98 : 0.05);
        return (
          <div key={i} style={{ position: "absolute", left: x, top: size * (0.25 + t * 0.85), opacity: Math.sin(Math.PI * t), transform: `scale(${0.6 + 0.4 * t})` }}>
            <Icon name="drop" size={size * 0.2} color={ctx.theme.accent2} strokeWidth={2.2} />
          </div>
        );
      })}
    </>
  );
};

const Heading: React.FC<{ text: string; ctx: Ctx; size?: number }> = ({ text, ctx, size = 76 }) => {
  const p = useEnter(4);
  const frame = useCurrentFrame();
  const bar = interpolate(frame, [8, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const fs = ctx.vertical ? Math.round(size * 1.12) : size;
  return (
    <div style={{ marginBottom: ctx.vertical ? 70 : 56 }}>
      <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: fs, color: ctx.theme.text, letterSpacing: -1.5, lineHeight: 1.08, textWrap: "balance", opacity: p, transform: `translateY(${(1 - p) * 40}px)` } as React.CSSProperties}>
        {text}
      </div>
      <div style={{ height: 10, width: 200 * bar, marginTop: 24, borderRadius: 5, background: `linear-gradient(90deg, ${ctx.theme.accent}, ${ctx.theme.accent2})` }} />
    </div>
  );
};

const Panel: React.FC<{ children: React.ReactNode; ctx: Ctx }> = ({ children, ctx }) => (
  <AbsoluteFill style={{ padding: ctx.vertical ? "200px 90px 640px" : "110px 150px 200px", display: "flex", flexDirection: "column", justifyContent: "center" }}>{children}</AbsoluteFill>
);

// ---------------------------------------------------------------- title
const Title: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = String(v.title).split(" ");
  const ring = interpolate(frame, [0, 60], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const V = ctx.vertical;
  const long = words.join(" ").length > 28;
  const fs = V ? (long ? 112 : 132) : long ? 96 : 124;
  // punchy screen shake on the first impact
  const shake = interpolate(frame, [36, 40, 44, 48, 52], [0, 14, -10, 6, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: V ? "120px 80px 600px" : "0 160px 120px", transform: `translateX(${shake}px)` }}>
      <svg width={900} height={900} style={{ position: "absolute", top: V ? 250 : undefined, opacity: 0.45, transform: `rotate(${frame * 0.3}deg)` }}>
        <circle cx={450} cy={450} r={400} stroke={ctx.theme.accent} strokeWidth={3} fill="none" strokeDasharray={`${2513 * ring} 2513`} />
        <circle cx={450} cy={450} r={340} stroke={ctx.theme.accent2} strokeWidth={2} fill="none" strokeDasharray="6 18" opacity={ring} />
      </svg>
      {v.icon && (
        <div style={{ marginBottom: 40 }}>
          <HeroIcon name={v.icon} ctx={ctx} size={V ? 300 : 200} delay={0} />
        </div>
      )}
      {v.kicker && (
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: V ? 40 : 30, letterSpacing: 8, textTransform: "uppercase", color: ctx.theme.accent, opacity: useEnter(2), marginBottom: 24 }}>
          {v.kicker}
        </div>
      )}
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: fs, lineHeight: 1.04, color: ctx.theme.text, letterSpacing: -2, textWrap: "balance" } as React.CSSProperties}>
        {words.map((w, i) => {
          const p = spring({ frame: frame - 6 - i * 4, fps, config: { damping: 12 } });
          return (
            <span key={i} style={{ display: "inline-block", marginRight: "0.25em", opacity: p, transform: `translateY(${(1 - p) * 60}px) scale(${0.8 + 0.2 * p})` }}>
              {w}
            </span>
          );
        })}
      </div>
      {v.subtitle && (
        <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: V ? 48 : 40, color: ctx.theme.muted, marginTop: 36, opacity: useEnter(14 + words.length * 4) }}>{v.subtitle}</div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- bullets
const Bullets: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items: string[] = v.items ?? [];
  const icons: IconName[] | undefined = v.icons;
  const V = ctx.vertical;
  const box = V ? 110 : 64;
  return (
    <Panel ctx={ctx}>
      <Heading text={v.heading} ctx={ctx} />
      {items.map((it, i) => {
        const at = revealAt(i, items.length, ctx);
        const p = spring({ frame: frame - at, fps, config: { damping: 15 } });
        const draw = interpolate(frame, [at, at + 25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", marginBottom: V ? 44 : 30, opacity: p, transform: `translateX(${(1 - p) * -80}px)` }}>
            <div style={{ width: box, height: box, borderRadius: box * 0.28, marginRight: 36, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: HEAD, fontWeight: 800, fontSize: 30, color: ctx.theme.bg1, background: `linear-gradient(135deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, transform: `scale(${p})` }}>
              {icons?.[i] ? <Icon name={icons[i]} size={box * 0.66} color={ctx.theme.bg1} progress={draw} strokeWidth={2} /> : i + 1}
            </div>
            <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: V ? 58 : 48, color: ctx.theme.text, lineHeight: 1.2 }}>{it}</div>
          </div>
        );
      })}
    </Panel>
  );
};

// ---------------------------------------------------------------- stat
const Stat: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const prog = interpolate(frame, [ctx.s0, ctx.s0 + 50], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const val = (v.value * prog).toFixed(v.decimals ?? 0);
  const pct = Math.min(1, Math.abs(v.value) / (v.suffix === "%" ? 100 : Math.abs(v.value))) * prog;
  const V = ctx.vertical;
  const R = V ? 860 : 860;
  const pulse = 1 + 0.04 * Math.max(0, Math.sin(((frame - ctx.s0 - 50) / 30) * Math.PI)) * (frame > ctx.s0 + 50 ? 1 : 0);
  return (
    <AbsoluteFill style={{ justifyContent: V ? "flex-start" : "center", alignItems: "center", paddingTop: V ? 240 : 0, paddingBottom: V ? 0 : 120 }}>
      <div style={{ position: "relative", width: R, height: R, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <svg width={R} height={R} style={{ position: "absolute", left: 0, top: 0, transform: "rotate(-90deg)" }}>
          <circle cx={R / 2} cy={R / 2} r={R / 2 - 30} stroke={ctx.theme.text} strokeOpacity={0.1} strokeWidth={26} fill="none" />
          <circle cx={R / 2} cy={R / 2} r={R / 2 - 30} stroke={ctx.theme.accent} strokeWidth={26} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={`${pct} 1`} />
        </svg>
        {v.icon && <HeroIcon name={v.icon} ctx={ctx} size={150} delay={4} color={ctx.theme.accent2} />}
        <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: 180, color: ctx.theme.text, letterSpacing: -4, transform: `scale(${(0.85 + 0.15 * prog) * pulse})` }}>
          {v.prefix ?? ""}
          {Number(val).toLocaleString("en-US", { minimumFractionDigits: v.decimals ?? 0 })}
          <span style={{ color: ctx.theme.accent, fontSize: 110 }}>{v.suffix ?? ""}</span>
        </div>
        {!V && <StatText v={v} ctx={ctx} />}
      </div>
      {V && (
        <div style={{ marginTop: 50 }}>
          <StatText v={v} ctx={ctx} />
        </div>
      )}
    </AbsoluteFill>
  );
};

const StatText: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
    <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: ctx.vertical ? 62 : 40, color: ctx.theme.text, opacity: useEnter(ctx.s0 + 20), maxWidth: ctx.vertical ? 900 : 600, textWrap: "balance" } as React.CSSProperties}>{v.label}</div>
    {v.caption && <div style={{ fontFamily: BODY, fontSize: ctx.vertical ? 44 : 30, color: ctx.theme.muted, marginTop: 14, opacity: useEnter(ctx.s0 + 35) }}>{v.caption}</div>}
  </div>
);

// ---------------------------------------------------------------- quote
const Quote: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const chars = Math.round(interpolate(frame, [ctx.s0, ctx.s0 + (ctx.s1 - ctx.s0) * 0.8], [0, v.text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const mark = useEnter(0, 10);
  return (
    <Panel ctx={ctx}>
      <div style={{ fontFamily: HEAD, fontSize: 260, lineHeight: 0.6, color: ctx.theme.accent, opacity: mark, transform: `scale(${mark})`, transformOrigin: "left top" }}>“</div>
      <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: ctx.vertical ? 82 : 64, lineHeight: 1.2, color: ctx.theme.text, maxWidth: 1500 }}>
        {v.text.slice(0, chars)}
        <span style={{ opacity: frame % 30 < 15 && chars < v.text.length ? 1 : 0, color: ctx.theme.accent }}>|</span>
      </div>
      {v.author && <div style={{ fontFamily: BODY, fontSize: ctx.vertical ? 40 : 38, color: ctx.theme.muted, marginTop: 40, opacity: useEnter(ctx.s0 + 30), wordBreak: "break-word" }}>— {v.author}</div>}
    </Panel>
  );
};

// ---------------------------------------------------------------- steps / timeline
const Steps: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const steps: string[] = v.steps ?? [];
  const icons: IconName[] | undefined = v.icons;
  const n = steps.length;
  const last = revealAt(n - 1, n, ctx);
  const line = interpolate(frame, [ctx.s0, last + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const node = (i: number, p: number, size: number) => {
    const draw = interpolate(frame, [revealAt(i, n, ctx), revealAt(i, n, ctx) + 25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (
      <div style={{ width: size, height: size, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: ctx.theme.bg1, border: `6px solid ${ctx.theme.accent}`, boxShadow: `0 0 ${30 * p}px ${ctx.theme.accent}88`, fontFamily: HEAD, fontWeight: 800, fontSize: 38, color: ctx.theme.text, transform: `scale(${p})` }}>
        {icons?.[i] ? <Icon name={icons[i]} size={size * 0.56} color={ctx.theme.accent} progress={draw} strokeWidth={1.8} /> : i + 1}
      </div>
    );
  };
  if (ctx.vertical) {
    const size = 130;
    const gap = 70;
    return (
      <Panel ctx={ctx}>
        <Heading text={v.heading} ctx={ctx} />
        <div style={{ position: "relative" }}>
          <div style={{ position: "absolute", left: size / 2 - 3, top: size / 2, bottom: size / 2, width: 6, background: `${ctx.theme.text}22`, borderRadius: 3 }} />
          <div style={{ position: "absolute", left: size / 2 - 3, top: size / 2, height: `calc((100% - ${size}px) * ${line})`, width: 6, background: `linear-gradient(180deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, borderRadius: 3 }} />
          {steps.map((s, i) => {
            const p = spring({ frame: frame - revealAt(i, n, ctx), fps, config: { damping: 11 } });
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", marginBottom: i < n - 1 ? gap : 0 }}>
                {node(i, p, size)}
                <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 56, color: ctx.theme.text, marginLeft: 44, lineHeight: 1.15, opacity: p, transform: `translateX(${(1 - p) * 60}px)` }}>{s}</div>
              </div>
            );
          })}
        </div>
      </Panel>
    );
  }
  return (
    <Panel ctx={ctx}>
      <Heading text={v.heading} ctx={ctx} />
      <div style={{ position: "relative", height: 360, marginTop: 30 }}>
        <div style={{ position: "absolute", top: 46, left: 46, right: 46, height: 6, background: `${ctx.theme.text}22`, borderRadius: 3 }} />
        <div style={{ position: "absolute", top: 46, left: 46, width: `calc((100% - 92px) * ${line})`, height: 6, background: `linear-gradient(90deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, borderRadius: 3 }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {steps.map((s, i) => {
            const p = spring({ frame: frame - revealAt(i, n, ctx), fps, config: { damping: 11 } });
            return (
              <div key={i} style={{ width: `${100 / n}%`, display: "flex", flexDirection: "column", alignItems: i === 0 ? "flex-start" : i === n - 1 ? "flex-end" : "center" }}>
                {node(i, p, 98)}
                <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 36, color: ctx.theme.text, marginTop: 28, textAlign: i === 0 ? "left" : i === n - 1 ? "right" : "center", maxWidth: 360, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
                  {s}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
};

// ---------------------------------------------------------------- compare
const Compare: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const V = ctx.vertical;
  const col = (side: any, i: number) => {
    const at = i === 0 ? ctx.s0 : Math.round(ctx.s0 + (ctx.s1 - ctx.s0) * 0.4);
    const p = spring({ frame: frame - at, fps, config: { damping: 15 } });
    const c = i === 0 ? ctx.theme.accent2 : ctx.theme.accent;
    const draw = interpolate(frame, [at, at + 25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const off = (1 - p) * (i === 0 ? -120 : 120);
    return (
      <div style={{ flex: 1, padding: V ? "40px 50px" : 54, borderRadius: 32, background: `${ctx.theme.text}0d`, border: `3px solid ${c}88`, opacity: p, transform: V ? `translateY(${off * 0.6}px)` : `translateX(${off}px)`, display: "flex", alignItems: "center", gap: 40 }}>
        {side.icon && (
          <div style={{ flexShrink: 0, transform: `rotate(${Math.sin(frame / 15) * 5}deg)` }}>
            <Icon name={side.icon} size={V ? 150 : 110} color={c} progress={draw} strokeWidth={1.5} />
          </div>
        )}
        <div>
          <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: V ? 62 : 52, color: c, marginBottom: 20 }}>{side.title}</div>
          {side.points.map((pt: string, j: number) => (
            <div key={j} style={{ fontFamily: BODY, fontWeight: 500, fontSize: V ? 46 : 38, color: ctx.theme.text, marginBottom: 12, opacity: interpolate(frame, [at + 10 + j * 8, at + 20 + j * 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
              • {pt}
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <Panel ctx={ctx}>
      {v.heading && <Heading text={v.heading} ctx={ctx} size={64} />}
      <div style={{ display: "flex", flexDirection: V ? "column" : "row", gap: V ? 30 : 60, alignItems: "stretch" }}>
        {col(v.left, 0)}
        <div style={{ alignSelf: "center", fontFamily: HEAD, fontWeight: 900, fontSize: 50, color: ctx.theme.muted }}>VS</div>
        {col(v.right, 1)}
      </div>
    </Panel>
  );
};

// ---------------------------------------------------------------- chart
const Chart: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const bars: { label: string; value: number }[] = v.bars ?? [];
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <Panel ctx={ctx}>
      <Heading text={v.heading} ctx={ctx} size={64} />
      <div style={{ display: "flex", alignItems: "flex-end", gap: ctx.vertical ? 30 : 50, height: ctx.vertical ? 640 : 460 }}>
        {bars.map((b, i) => {
          const at = revealAt(i, bars.length, ctx);
          const p = interpolate(frame, [at, at + 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.4)) });
          return (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
              <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: 40, color: ctx.theme.text, opacity: p, marginBottom: 12 }}>
                {Math.round(b.value * Math.min(1, p))}
                {v.unit ?? ""}
              </div>
              <div style={{ width: "100%", height: `${(b.value / max) * 78 * p}%`, borderRadius: "18px 18px 4px 4px", background: `linear-gradient(180deg, ${i % 2 ? ctx.theme.accent2 : ctx.theme.accent}, ${ctx.theme.bg2})` }} />
              <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 30, color: ctx.theme.muted, marginTop: 16, textAlign: "center" }}>{b.label}</div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

// ---------------------------------------------------------------- icons grid
const Icons: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = v.items ?? [];
  const V = ctx.vertical;
  return (
    <Panel ctx={ctx}>
      <Heading text={v.heading} ctx={ctx} />
      <div style={{ display: "flex", flexDirection: V ? "column" : "row", gap: V ? 34 : 40, justifyContent: "space-between" }}>
        {items.map((it: any, i: number) => {
          const at = revealAt(i, items.length, ctx);
          const p = spring({ frame: frame - at, fps, config: { damping: 12 } });
          const draw = interpolate(frame, [at, at + 35], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const c = i % 2 ? ctx.theme.accent2 : ctx.theme.accent;
          return (
            <div key={i} style={{ flex: 1, padding: V ? "34px 50px" : "48px 24px", borderRadius: 32, background: `${ctx.theme.text}0d`, border: `2px solid ${c}44`, display: "flex", flexDirection: V ? "row" : "column", alignItems: "center", gap: V ? 50 : 0, opacity: p, transform: V ? `translateX(${(1 - p) * (i % 2 ? 140 : -140)}px)` : `translateY(${(1 - p) * 60}px)` }}>
              <div style={{ transform: `rotate(${(1 - p) * -20 + Math.sin((frame - at) / 16) * 4}deg)` }}>
                <Icon name={it.icon} size={V ? 150 : 140} color={c} progress={draw} />
              </div>
              <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: V ? 56 : 36, color: ctx.theme.text, marginTop: V ? 0 : 26, textAlign: V ? "left" : "center" }}>{it.label}</div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

// ---------------------------------------------------------------- outro
const Outro: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const p = useEnter(4, 10);
  const pulse = 1 + 0.03 * Math.sin(frame / 6);
  const V = ctx.vertical;
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: V ? "0 70px 560px" : "0 0 120px" }}>
      {v.icon && (
        <div style={{ marginBottom: 50 }}>
          <HeroIcon name={v.icon} ctx={ctx} size={V ? 260 : 180} delay={0} />
        </div>
      )}
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: V ? 130 : 110, lineHeight: 1.05, color: ctx.theme.text, opacity: p, transform: `scale(${(0.7 + 0.3 * p) * pulse})`, letterSpacing: -2, padding: V ? 0 : "0 140px", textWrap: "balance" } as React.CSSProperties}>{v.title}</div>
      {v.subtitle && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: V ? 50 : 42, color: ctx.theme.accent, marginTop: 36, opacity: useEnter(18) }}>{v.subtitle}</div>}
    </AbsoluteFill>
  );
};

const MAP: Record<string, React.FC<{ v: any; ctx: Ctx }>> = {
  title: Title,
  bullets: Bullets,
  stat: Stat,
  quote: Quote,
  steps: Steps,
  compare: Compare,
  chart: Chart,
  icons: Icons,
  outro: Outro,
};

export const Scene: React.FC<{ scene: SceneProps; theme: Theme }> = ({ scene, theme }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const C = MAP[scene.visual.type] ?? Bullets;
  const ctx: Ctx = { theme, s0: Math.max(0, scene.speechStart - scene.from), s1: Math.max(1, scene.speechEnd - scene.from), vertical: height > width };
  // gentle "camera" push-in over the life of the scene
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1, 1.04]);
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
      <C v={scene.visual} ctx={ctx} />
    </AbsoluteFill>
  );
};
