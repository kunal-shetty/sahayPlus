import React from "react";
import { AbsoluteFill, Composition, Series } from "remotion";
import { C } from "./theme";
import { GettingStartedScene, IntroScene, OutroScene } from "./scenes/Bookends";
import { MedicineScene, NightScene, SosScene, VoiceScene, WellnessScene } from "./scenes/Receiver";
import { AddMedScene, AlertScene, DashboardScene, ToolsScene } from "./scenes/Caregiver";

// Scene order and length in frames (30 fps)
const SCENES: [React.FC<{ duration: number }>, number][] = [
  [IntroScene, 105],
  [GettingStartedScene, 210],
  [WellnessScene, 150],
  [MedicineScene, 195],
  [VoiceScene, 165],
  [SosScene, 150],
  [NightScene, 105],
  [DashboardScene, 180],
  [AlertScene, 135],
  [AddMedScene, 165],
  [ToolsScene, 135],
  [OutroScene, 120],
];

const TOTAL = SCENES.reduce((sum, [, d]) => sum + d, 0);

const SahayDemo: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    <Series>
      {SCENES.map(([Scene, duration], i) => (
        <Series.Sequence key={i} durationInFrames={duration}>
          <Scene duration={duration} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);

export const RemotionRoot: React.FC = () => (
  <Composition
    id="SahayDemo"
    component={SahayDemo}
    durationInFrames={TOTAL}
    fps={30}
    width={1920}
    height={1080}
  />
);
