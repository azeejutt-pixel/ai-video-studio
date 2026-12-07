import React from "react";
import { IconName } from "./types";

// Simple stroke icons (24x24 viewBox), drawn so they can be animated with strokeDashoffset.
const PATHS: Record<IconName, string> = {
  bolt: "M13 2 L4 14 H11 L10 22 L20 9 H13 Z",
  brain: "M9 4 a3 3 0 0 0-3 3 a3 3 0 0 0-2 5 a3 3 0 0 0 2 5 a3 3 0 0 0 3 3 a2 2 0 0 0 3-1 V5 a2 2 0 0 0-3-1 Z M15 4 a3 3 0 0 1 3 3 a3 3 0 0 1 2 5 a3 3 0 0 1-2 5 a3 3 0 0 1-3 3 a2 2 0 0 1-3-1",
  globe: "M12 2 a10 10 0 1 0 0.01 0 Z M2 12 H22 M12 2 C8 6 8 18 12 22 C16 18 16 6 12 2",
  shield: "M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z M8.5 12 L11 14.5 L15.5 9.5",
  rocket: "M12 2 C16 5 17 10 15 15 H9 C7 10 8 5 12 2 Z M9 15 L6 19 L9.5 18 M15 15 L18 19 L14.5 18 M12 8 a1.5 1.5 0 1 0 0.01 0",
  heart: "M12 21 C5 15 2 11.5 2 8 a5 5 0 0 1 10-1 a5 5 0 0 1 10 1 C22 11.5 19 15 12 21 Z",
  star: "M12 2 L15 9 L22 9.5 L16.5 14 L18.5 21 L12 17 L5.5 21 L7.5 14 L2 9.5 L9 9 Z",
  clock: "M12 2 a10 10 0 1 0 0.01 0 Z M12 6 V12 L16 14",
  chart: "M3 3 V21 H21 M7 16 V11 M12 16 V7 M17 16 V13",
  leaf: "M5 19 C5 10 10 4 20 4 C20 14 14 19 5 19 Z M5 19 L13 11",
  gear: "M12 8 a4 4 0 1 0 0.01 0 Z M12 1 V4 M12 20 V23 M1 12 H4 M20 12 H23 M4.2 4.2 L6.3 6.3 M17.7 17.7 L19.8 19.8 M4.2 19.8 L6.3 17.7 M17.7 6.3 L19.8 4.2",
  users: "M9 11 a4 4 0 1 0 0.01 0 Z M1 21 C1 16 5 14 9 14 C13 14 17 16 17 21 M17 3.5 a4 4 0 0 1 0 7.5 M20 14.5 C22 15.5 23 18 23 21",
  idea: "M9 18 H15 M10 22 H14 M12 2 a7 7 0 0 0-4 12.7 V17 H16 V14.7 A7 7 0 0 0 12 2 Z",
  check: "M12 2 a10 10 0 1 0 0.01 0 Z M7 12.5 L10.5 16 L17 9",
  money: "M2 6 H22 V18 H2 Z M12 9 a3 3 0 1 0 0.01 0 Z M6 6 V18 M18 6 V18",
  chat: "M4 4 H20 V16 H9 L4 20 Z M8 9 H16 M8 12 H13",
};

export const Icon: React.FC<{ name: IconName; size: number; color: string; progress?: number; strokeWidth?: number }> = ({
  name,
  size,
  color,
  progress = 1,
  strokeWidth = 1.6,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d={PATHS[name] ?? PATHS.star}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={1}
      strokeDasharray={1}
      strokeDashoffset={1 - progress}
    />
  </svg>
);
