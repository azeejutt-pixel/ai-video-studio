import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Icon } from "./Icons";
import { SceneProps, Theme } from "./types";

const HEAD = "Montserrat, Inter, sans-serif";
const BODY = "Inter, sans-serif";

type Ctx = { theme: Theme; s0: number; s1: number };

// Frame (scene-local) at which the i-th of n items appears, spread across the narration.
const revealAt = (i: number, n: number, { s0, s1 }: Ctx) => Math.round(s0 + 6 + ((s1 - s0) * 0.75 * i) / Math.max(1, n));

// Vertical (reel) mode: height > width.
const useV = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

const useEnter = (delay: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.8 } });
};

const Heading: React.FC<{ text: string; ctx: Ctx; size?: number }> = ({ text, ctx, size: sz = 76 }) => {
  const v = useV();
  const size = v ? Math.max(sz, 84) : sz;
  const p = useEnter(4);
  const frame = useCurrentFrame();
  const bar = interpolate(frame, [8, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ marginBottom: v ? 70 : 56 }}>
      <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: size, color: ctx.theme.text, letterSpacing: -1.5, lineHeight: 1.08, textWrap: "balance", opacity: p, transform: `translateY(${(1 - p) * 40}px)` } as React.CSSProperties}>
        {text}
      </div>
      <div style={{ height: 8, width: 180 * bar, marginTop: 22, borderRadius: 4, background: `linear-gradient(90deg, ${ctx.theme.accent}, ${ctx.theme.accent2})` }} />
    </div>
  );
};

const Panel: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const v = useV();
  return <AbsoluteFill style={{ padding: v ? "200px 80px 640px" : "110px 150px 200px", display: "flex", flexDirection: "column", justifyContent: "center" }}>{children}</AbsoluteFill>;
};

// ---------------------------------------------------------------- title
const Title: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = String(v.title).split(" ");
  const ring = interpolate(frame, [0, 60], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const vert = useV();
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: vert ? "0 70px 380px" : "0 160px 120px" }}>
      <svg width={900} height={900} style={{ position: "absolute", opacity: 0.5, marginTop: vert ? -183 : 0, transform: `rotate(${frame * 0.3}deg)` }}>
        <circle cx={450} cy={450} r={400} stroke={ctx.theme.accent} strokeWidth={3} fill="none" strokeDasharray={`${2513 * ring} 2513`} />
        <circle cx={450} cy={450} r={340} stroke={ctx.theme.accent2} strokeWidth={2} fill="none" strokeDasharray="6 18" opacity={ring} />
      </svg>
      {v.kicker && (
        <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 30, letterSpacing: 8, textTransform: "uppercase", color: ctx.theme.accent, opacity: useEnter(2), marginBottom: 24 }}>
          {v.kicker}
        </div>
      )}
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: vert ? 118 : words.join(" ").length > 28 ? 96 : 124, lineHeight: 1.04, color: ctx.theme.text, letterSpacing: -2, textWrap: "balance" } as React.CSSProperties}>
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
        <div style={{ fontFamily: BODY, fontSize: 40, color: ctx.theme.muted, marginTop: 36, opacity: useEnter(14 + words.length * 4) }}>{v.subtitle}</div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- bullets
const Bullets: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items: string[] = v.items ?? [];
  return (
    <Panel>
      <Heading text={v.heading} ctx={ctx} />
      {items.map((it, i) => {
        const at = revealAt(i, items.length, ctx);
        const p = spring({ frame: frame - at, fps, config: { damping: 15 } });
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", marginBottom: 30, opacity: p, transform: `translateX(${(1 - p) * -80}px)` }}>
            <div style={{ width: 64, height: 64, borderRadius: 18, marginRight: 32, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: HEAD, fontWeight: 800, fontSize: 30, color: ctx.theme.bg1, background: `linear-gradient(135deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, transform: `scale(${p})` }}>
              {i + 1}
            </div>
            <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: useV() ? 56 : 48, color: ctx.theme.text, lineHeight: 1.2 }}>{it}</div>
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
  const vert = useV();
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: vert ? 440 : 120 }}>
      <svg width={860} height={860} style={{ position: "absolute", transform: "rotate(-90deg)", marginTop: vert ? -205 : 0 }}>
        <circle cx={430} cy={430} r={400} stroke={ctx.theme.text} strokeOpacity={0.1} strokeWidth={26} fill="none" />
        <circle cx={430} cy={430} r={400} stroke={ctx.theme.accent} strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={`${2513 * pct} 2513`} />
      </svg>
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: 190, color: ctx.theme.text, letterSpacing: -4, transform: `scale(${0.85 + 0.15 * prog})` }}>
        {v.prefix ?? ""}
        {Number(val).toLocaleString("en-US", { minimumFractionDigits: v.decimals ?? 0 })}
        <span style={{ color: ctx.theme.accent }}>{v.suffix ?? ""}</span>
      </div>
      <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 40, color: ctx.theme.text, opacity: useEnter(ctx.s0 + 20), maxWidth: 600, textAlign: "center", textWrap: "balance" } as React.CSSProperties}>{v.label}</div>
      {v.caption && <div style={{ fontFamily: BODY, fontSize: 30, color: ctx.theme.muted, marginTop: 14, opacity: useEnter(ctx.s0 + 35) }}>{v.caption}</div>}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- quote
const Quote: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const chars = Math.round(interpolate(frame, [ctx.s0, ctx.s0 + (ctx.s1 - ctx.s0) * 0.8], [0, v.text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const mark = useEnter(0, 10);
  return (
    <Panel>
      <div style={{ fontFamily: HEAD, fontSize: 260, lineHeight: 0.6, color: ctx.theme.accent, opacity: mark, transform: `scale(${mark})`, transformOrigin: "left top" }}>“</div>
      <div style={{ fontFamily: HEAD, fontWeight: 700, fontSize: useV() ? 88 : 64, lineHeight: 1.2, color: ctx.theme.text, maxWidth: 1500 }}>
        {v.text.slice(0, chars)}
        <span style={{ opacity: frame % 30 < 15 && chars < v.text.length ? 1 : 0, color: ctx.theme.accent }}>|</span>
      </div>
      {v.author && <div style={{ fontFamily: BODY, fontSize: 38, color: ctx.theme.muted, marginTop: 40, opacity: useEnter(ctx.s0 + 30) }}>— {v.author}</div>}
    </Panel>
  );
};

// ---------------------------------------------------------------- steps / timeline
const Steps: React.FC<{ v: any; ctx: Ctx }> = ({ v, ctx }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const steps: string[] = v.steps ?? [];
  const n = steps.length;
  const last = revealAt(n - 1, n, ctx);
  const line = interpolate(frame, [ctx.s0, last + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (useV())
    return (
      <Panel>
        <Heading text={v.heading} ctx={ctx} />
        <div style={{ position: "relative" }}>
          <div style={{ position: "absolute", left: 46, top: 46, bottom: 46, width: 6, background: `${ctx.theme.text}22`, borderRadius: 3 }} />
          <div style={{ position: "absolute", left: 46, top: 46, height: `calc((100% - 92px) * ${line})`, width: 6, background: `linear-gradient(180deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, borderRadius: 3 }} />
          {steps.map((s, i) => {
            const p = spring({ frame: frame - revealAt(i, n, ctx), fps, config: { damping: 11 } });
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", marginBottom: i < n - 1 ? 64 : 0 }}>
                <div style={{ width: 98, height: 98, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: ctx.theme.bg1, border: `6px solid ${i % 2 ? ctx.theme.accent2 : ctx.theme.accent}`, fontFamily: HEAD, fontWeight: 800, fontSize: 40, color: ctx.theme.text, transform: `scale(${p})`, position: "relative" }}>
                  {i + 1}
                </div>
                <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 54, color: ctx.theme.text, marginLeft: 40, opacity: p, transform: `translateX(${(1 - p) * 60}px)` }}>{s}</div>
              </div>
            );
          })}
        </div>
      </Panel>
    );
  return (
    <Panel>
      <Heading text={v.heading} ctx={ctx} />
      <div style={{ position: "relative", height: 360, marginTop: 30 }}>
        <div style={{ position: "absolute", top: 46, left: 46, right: 46, height: 6, background: `${ctx.theme.text}22`, borderRadius: 3 }} />
        <div style={{ position: "absolute", top: 46, left: 46, width: `calc((100% - 92px) * ${line})`, height: 6, background: `linear-gradient(90deg, ${ctx.theme.accent}, ${ctx.theme.accent2})`, borderRadius: 3 }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {steps.map((s, i) => {
            const p = spring({ frame: frame - revealAt(i, n, ctx), fps, config: { damping: 11 } });
            return (
              <div key={i} style={{ width: `${100 / n}%`, display: "flex", flexDirection: "column", alignItems: i === 0 ? "flex-start" : i === n - 1 ? "flex-end" : "center" }}>
                <div style={{ width: 98, height: 98, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: ctx.theme.bg1, border: `6px solid ${ctx.theme.accent}`, fontFamily: HEAD, fontWeight: 800, fontSize: 38, color: ctx.theme.text, transform: `scale(${p})` }}>
                  {i + 1}
                </div>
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
  const vert = useV();
  const col = (side: any, i: number) => {
    const at = i === 0 ? ctx.s0 : Math.round(ctx.s0 + (ctx.s1 - ctx.s0) * 0.4);
    const p = spring({ frame: frame - at, fps, config: { damping: 15 } });
    const c = i === 0 ? ctx.theme.accent : ctx.theme.accent2;
    return (
      <div style={{ flex: 1, padding: vert ? "40px 50px" : 54, borderRadius: 32, background: `${ctx.theme.text}0d`, border: `2px solid ${c}66`, opacity: p, transform: vert ? `translateY(${(1 - p) * 80}px) scale(${0.9 + 0.1 * p})` : `translateX(${(1 - p) * (i === 0 ? -120 : 120)}px)` }}>
        <div style={{ fontFamily: HEAD, fontWeight: 800, fontSize: vert ? 58 : 52, color: c, marginBottom: vert ? 20 : 30 }}>{side.title}</div>
        {side.points.map((pt: string, j: number) => (
          <div key={j} style={{ fontFamily: BODY, fontSize: vert ? 46 : 38, color: ctx.theme.text, marginBottom: 20, opacity: interpolate(frame, [at + 10 + j * 8, at + 20 + j * 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
            • {pt}
          </div>
        ))}
      </div>
    );
  };
  return (
    <Panel>
      {v.heading && <Heading text={v.heading} ctx={ctx} size={64} />}
      <div style={{ display: "flex", flexDirection: vert ? "column" : "row", gap: vert ? 28 : 60, alignItems: "stretch" }}>
        {col(v.left, 0)}
        <div style={{ alignSelf: "center", fontFamily: HEAD, fontWeight: 900, fontSize: vert ? 60 : 50, color: ctx.theme.muted }}>VS</div>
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
    <Panel>
      <Heading text={v.heading} ctx={ctx} size={64} />
      <div style={{ display: "flex", alignItems: "flex-end", gap: useV() ? 28 : 50, height: useV() ? 640 : 460 }}>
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
  const vert = useV();
  if (vert)
    return (
      <Panel>
        <Heading text={v.heading} ctx={ctx} />
        {items.map((it: any, i: number) => {
          const at = revealAt(i, items.length, ctx);
          const p = spring({ frame: frame - at, fps, config: { damping: 12 } });
          const draw = interpolate(frame, [at, at + 35], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", padding: "30px 40px", marginBottom: 28, borderRadius: 32, background: `${ctx.theme.text}0d`, border: `2px solid ${(i % 2 ? ctx.theme.accent2 : ctx.theme.accent)}44`, opacity: p, transform: `translateX(${(1 - p) * (i % 2 ? 120 : -120)}px)` }}>
              <div style={{ transform: `rotate(${(1 - p) * -20}deg)`, flexShrink: 0 }}>
                <Icon name={it.icon} size={110} color={i % 2 ? ctx.theme.accent2 : ctx.theme.accent} progress={draw} />
              </div>
              <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 54, color: ctx.theme.text, marginLeft: 40 }}>{it.label}</div>
            </div>
          );
        })}
      </Panel>
    );
  return (
    <Panel>
      <Heading text={v.heading} ctx={ctx} />
      <div style={{ display: "flex", gap: 40, justifyContent: "space-between" }}>
        {items.map((it: any, i: number) => {
          const at = revealAt(i, items.length, ctx);
          const p = spring({ frame: frame - at, fps, config: { damping: 12 } });
          const draw = interpolate(frame, [at, at + 35], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={i} style={{ flex: 1, padding: "48px 24px", borderRadius: 32, background: `${ctx.theme.text}0d`, display: "flex", flexDirection: "column", alignItems: "center", opacity: p, transform: `translateY(${(1 - p) * 60}px)` }}>
              <div style={{ transform: `rotate(${(1 - p) * -20}deg)` }}>
                <Icon name={it.icon} size={140} color={i % 2 ? ctx.theme.accent2 : ctx.theme.accent} progress={draw} />
              </div>
              <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 36, color: ctx.theme.text, marginTop: 26, textAlign: "center" }}>{it.label}</div>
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
  const vert = useV();
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", paddingBottom: vert ? 420 : 120 }}>
      <div style={{ fontFamily: HEAD, fontWeight: 900, fontSize: vert ? 120 : 110, lineHeight: 1.05, color: ctx.theme.text, opacity: p, transform: `scale(${(0.7 + 0.3 * p) * pulse})`, letterSpacing: -2, padding: vert ? "0 70px" : "0 140px", textWrap: "balance" } as React.CSSProperties}>{v.title}</div>
      {v.subtitle && <div style={{ fontFamily: BODY, fontSize: 42, color: ctx.theme.accent, marginTop: 30, opacity: useEnter(18) }}>{v.subtitle}</div>}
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
  const C = MAP[scene.visual.type] ?? Bullets;
  const ctx: Ctx = { theme, s0: Math.max(0, scene.speechStart - scene.from), s1: Math.max(1, scene.speechEnd - scene.from) };
  // gentle "camera" push-in over the life of the scene
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1, 1.04]);
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
      <C v={scene.visual} ctx={ctx} />
    </AbsoluteFill>
  );
};
