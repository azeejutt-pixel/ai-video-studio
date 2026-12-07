import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { Theme } from "./types";

export const Background: React.FC<{ theme: Theme }> = ({ theme }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / 30;
  const angle = 135 + Math.sin(t * 0.15) * 25;
  const blobs = [0, 1, 2].map((i) => ({
    x: width * (0.2 + 0.6 * random(`bx${i}`)) + Math.sin(t * (0.2 + i * 0.07) + i) * 180,
    y: height * (0.2 + 0.6 * random(`by${i}`)) + Math.cos(t * (0.17 + i * 0.05) + i * 2) * 140,
    r: 420 + i * 120,
    c: i % 2 === 0 ? theme.accent : theme.accent2,
  }));
  const particles = new Array(40).fill(0).map((_, i) => {
    const speed = 0.3 + random(`s${i}`) * 0.9;
    const y = (random(`y${i}`) * height - frame * speed * 1.2) % height;
    return {
      x: random(`x${i}`) * width + Math.sin(t * speed + i) * 30,
      y: y < 0 ? y + height : y,
      size: 2 + random(`r${i}`) * 4,
      o: 0.15 + random(`o${i}`) * 0.35,
    };
  });
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${angle}deg, ${theme.bg1}, ${theme.bg2})`, overflow: "hidden" }}>
      {blobs.map((b, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: b.x - b.r,
            top: b.y - b.r,
            width: b.r * 2,
            height: b.r * 2,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${b.c}55 0%, ${b.c}00 65%)`,
            filter: "blur(20px)",
          }}
        />
      ))}
      <svg width={width} height={height} style={{ position: "absolute", opacity: 0.07 }}>
        {new Array(Math.ceil(width / 80)).fill(0).map((_, i) => (
          <line key={`v${i}`} x1={i * 80} y1={0} x2={i * 80} y2={height} stroke={theme.text} strokeWidth={1} />
        ))}
        {new Array(Math.ceil(height / 80)).fill(0).map((_, i) => (
          <line key={`h${i}`} x1={0} y1={i * 80} x2={width} y2={i * 80} stroke={theme.text} strokeWidth={1} />
        ))}
      </svg>
      {particles.map((p, i) => (
        <div
          key={i}
          style={{ position: "absolute", left: p.x, top: p.y, width: p.size, height: p.size, borderRadius: "50%", background: theme.text, opacity: p.o }}
        />
      ))}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.45) 100%)", opacity: interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  );
};
