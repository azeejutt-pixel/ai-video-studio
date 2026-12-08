export type Theme = {
  bg1: string;
  bg2: string;
  accent: string;
  accent2: string;
  text: string;
  muted: string;
};

export type Visual =
  | { type: "title"; icon?: IconName; title: string; subtitle?: string; kicker?: string }
  | { type: "bullets"; heading: string; items: string[]; icons?: IconName[] }
  | { type: "stat"; icon?: IconName; value: number; prefix?: string; suffix?: string; decimals?: number; label: string; caption?: string }
  | { type: "quote"; text: string; author?: string }
  | { type: "steps"; heading: string; steps: string[]; icons?: IconName[] }
  | { type: "compare"; heading?: string; left: { title: string; icon?: IconName; points: string[] }; right: { title: string; icon?: IconName; points: string[] } }
  | { type: "chart"; heading: string; bars: { label: string; value: number }[]; unit?: string }
  | { type: "icons"; heading: string; items: { icon: IconName; label: string }[] }
  | { type: "outro"; icon?: IconName; title: string; subtitle?: string };

export type IconName = "bolt" | "brain" | "globe" | "shield" | "rocket" | "heart" | "star" | "clock" | "chart" | "leaf" | "gear" | "users" | "idea" | "check" | "money" | "chat" | "onion" | "bug" | "knife" | "atom" | "gas" | "eye" | "drop" | "flame" | "snowflake" | "fan";

export type Word = { text: string; start: number; end: number }; // frames, absolute
export type CaptionPage = { start: number; end: number; words: Word[] };

export type SceneProps = {
  from: number; // absolute start frame
  durationInFrames: number; // includes the outgoing transition overlap
  transition: "fade" | "slide" | "wipe" | "zoom" | "none";
  visual: Visual;
  // absolute frames at which narration for this scene starts/ends (drives reveal timing)
  speechStart: number;
  speechEnd: number;
};

export type VideoProps = {
  title: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  transitionFrames: number;
  theme: Theme;
  scenes: SceneProps[];
  captions: CaptionPage[];
  showCaptions: boolean;
};
