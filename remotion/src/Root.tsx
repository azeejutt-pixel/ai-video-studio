import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import { VideoProps } from "./types";
import sample from "./sample-props.json";

export const Root: React.FC = () => (
  <Composition
    id="StudioVideo"
    component={Video as any}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={300}
    defaultProps={sample as unknown as VideoProps}
    calculateMetadata={({ props }) => {
      const p = props as unknown as VideoProps;
      return { durationInFrames: p.durationInFrames, fps: p.fps, width: p.width, height: p.height };
    }}
  />
);
