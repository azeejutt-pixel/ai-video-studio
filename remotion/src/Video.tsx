import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";
import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { Background } from "./Background";
import { Scene } from "./Scenes";
import { CaptionPage, SceneProps, VideoProps } from "./types";

const presentation = (t: SceneProps["transition"], i: number) => {
  switch (t) {
    case "slide":
      return slide({ direction: i % 2 ? "from-right" : "from-left" });
    case "wipe":
      return slide({ direction: "from-bottom" });
    default:
      return fade();
  }
};

const Captions: React.FC<{ pages: CaptionPage[]; accent: string }> = ({ pages, accent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const V = height > width;
  const page = pages.find((p) => frame >= p.start && frame < p.end);
  if (!page) return null;
  const pin = spring({ frame: frame - page.start, fps, config: { damping: 18 }, durationInFrames: 10 });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: V ? 400 : 70 }}>
      <div
        style={{
          maxWidth: V ? 940 : 1500,
          padding: "18px 36px",
          borderRadius: 22,
          background: "rgba(5,8,20,0.72)",
          fontFamily: "Inter, sans-serif",
          fontWeight: V ? 800 : 600,
          fontSize: V ? 62 : 48,
          lineHeight: 1.3,
          textAlign: "center",
          color: "white",
          opacity: pin,
          transform: `translateY(${(1 - pin) * 16}px)`,
        }}
      >
        {page.words.map((w, i) => {
          const active = frame >= w.start && frame < w.end;
          const said = frame >= w.end;
          return (
            <span key={i} style={{ color: active ? accent : said ? "white" : "rgba(255,255,255,0.62)", display: "inline-block", margin: V ? "0 13px" : "0 7px", transform: `scale(${active ? 1.08 : 1})` }}>
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const Video: React.FC<VideoProps> = (props) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const T = props.transitionFrames;
  const fadeOut = interpolate(frame, [durationInFrames - 20, durationInFrames - 1], [1, 0], { extrapolateLeft: "clamp" });
  const fadeIn = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <AbsoluteFill style={{ opacity: Math.min(fadeIn, fadeOut) }}>
        <Background theme={props.theme} />
        <TransitionSeries>
          {props.scenes.flatMap((s, i) => {
            const items = [
              <TransitionSeries.Sequence key={`s${i}`} durationInFrames={s.durationInFrames}>
                <Scene scene={s} theme={props.theme} />
              </TransitionSeries.Sequence>,
            ];
            if (i < props.scenes.length - 1) {
              const next = props.scenes[i + 1];
              items.push(
                <TransitionSeries.Transition key={`t${i}`} presentation={presentation(next.transition, i) as any} timing={linearTiming({ durationInFrames: T })} />,
              );
            }
            return items;
          })}
        </TransitionSeries>
        {props.showCaptions && <Captions pages={props.captions} accent={props.theme.accent} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
