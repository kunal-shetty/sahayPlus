import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/google-fonts/Nunito";

export const { fontFamily } = loadFont("normal", {
  weights: ["400", "600", "700", "800", "900"],
  subsets: ["latin"],
});

// Hex approximations of the app's oklch tokens in app/globals.css
export const C = {
  bg: "#f7f8fb",
  fg: "#1b1f2b",
  card: "#ffffff",
  primary: "#12a594",
  primarySoft: "#e3f5f2",
  accent: "#ef9f45",
  accentSoft: "#fdf1e2",
  danger: "#d9343c",
  dangerSoft: "#fde8e8",
  muted: "#6b7280",
  border: "#e3e6ee",
  secondary: "#eef0f6",
  nightBg: "#12151c",
  nightCard: "#1b1f29",
  nightFg: "#eef0f5",
};

/** 0→1 spring that starts at `delay` frames into the current sequence. */
export const useEnter = (delay = 0, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping } });
};

/** Linear 0→1 ramp between two frames, clamped. */
export const useRamp = (from: number, to: number) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

/** Fades the whole scene in and out so cuts feel soft. */
export const SceneFade: React.FC<{ duration: number; children: React.ReactNode }> = ({
  duration,
  children,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 10, duration - 10, duration], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return <div style={{ position: "absolute", inset: 0, opacity }}>{children}</div>;
};

/** Phone frame used for the care-receiver screens. */
export const Phone: React.FC<{ dark?: boolean; children: React.ReactNode; scale?: number }> = ({
  dark,
  children,
  scale = 1,
}) => (
  <div
    style={{
      width: 400,
      height: 820,
      borderRadius: 56,
      background: "#0d0f14",
      padding: 14,
      boxShadow: "0 40px 90px rgba(20,30,60,0.28)",
      transform: `scale(${scale})`,
    }}
  >
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        borderRadius: 44,
        overflow: "hidden",
        background: dark ? C.nightBg : C.bg,
        color: dark ? C.nightFg : C.fg,
        fontFamily,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 10,
          left: "50%",
          transform: "translateX(-50%)",
          width: 110,
          height: 28,
          borderRadius: 20,
          background: "#0d0f14",
          zIndex: 5,
        }}
      />
      {children}
    </div>
  </div>
);

/** Laptop-style browser frame used for the caregiver dashboard. */
export const Browser: React.FC<{ url: string; children: React.ReactNode }> = ({ url, children }) => (
  <div
    style={{
      width: 1080,
      height: 700,
      borderRadius: 22,
      background: C.card,
      overflow: "hidden",
      boxShadow: "0 40px 90px rgba(20,30,60,0.22)",
      border: `1px solid ${C.border}`,
      fontFamily,
      color: C.fg,
    }}
  >
    <div
      style={{
        height: 48,
        background: C.secondary,
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "0 18px",
        borderBottom: `1px solid ${C.border}`,
      }}
    >
      {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
        <div key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />
      ))}
      <div
        style={{
          marginLeft: 18,
          flex: 1,
          height: 30,
          borderRadius: 9,
          background: C.card,
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          fontSize: 15,
          color: C.muted,
        }}
      >
        sahayplus.app{url}
      </div>
    </div>
    <div style={{ position: "relative", height: 652, background: C.bg }}>{children}</div>
  </div>
);

/** Left-hand caption panel: step label, title and a short explanation. */
export const Caption: React.FC<{
  step: string;
  title: string;
  body: string;
  color?: string;
}> = ({ step, title, body, color = C.primary }) => {
  const enter = useEnter(4);
  return (
    <div
      style={{
        width: 620,
        fontFamily,
        color: C.fg,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 30}px)`,
      }}
    >
      <div
        style={{
          display: "inline-block",
          padding: "8px 18px",
          borderRadius: 999,
          background: color,
          color: "white",
          fontWeight: 800,
          fontSize: 22,
          letterSpacing: 1,
          textTransform: "uppercase",
        }}
      >
        {step}
      </div>
      <div style={{ fontSize: 62, fontWeight: 900, lineHeight: 1.08, marginTop: 22 }}>{title}</div>
      <div style={{ fontSize: 30, lineHeight: 1.45, marginTop: 20, color: C.muted, fontWeight: 600 }}>
        {body}
      </div>
    </div>
  );
};

/** Simulated finger tap: a ripple that appears at (x, y) at `at` frames. */
export const Tap: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const frame = useCurrentFrame();
  const t = frame - at;
  if (t < -12 || t > 22) return null;
  const approach = interpolate(t, [-12, 0], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ripple = interpolate(t, [0, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: 50, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          width: 90,
          height: 90,
          left: -45,
          top: -45,
          borderRadius: 45,
          border: `4px solid rgba(18,165,148,${1 - ripple})`,
          transform: `scale(${0.4 + ripple})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 44,
          height: 44,
          left: -22,
          top: -22,
          borderRadius: 22,
          background: "rgba(27,31,43,0.35)",
          opacity: t < 0 ? approach : 1 - ripple,
          transform: `scale(${t < 0 ? 1.3 - approach * 0.3 : 1 - ripple * 0.2})`,
        }}
      />
    </div>
  );
};

/** Two-column layout: caption on the left, device on the right. */
export const SplitLayout: React.FC<{ left: React.ReactNode; right: React.ReactNode }> = ({
  left,
  right,
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 180,
      padding: "0 110px",
      background: `radial-gradient(circle at 80% 30%, ${C.primarySoft}, ${C.bg} 60%)`,
    }}
  >
    {left}
    {right}
  </div>
);
