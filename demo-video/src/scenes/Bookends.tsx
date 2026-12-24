import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Heart, HeartHandshake, User } from "lucide-react";
import { C, Caption, fontFamily, Phone, SceneFade, SplitLayout, Tap, useEnter } from "../theme";

const Logo: React.FC<{ size?: number }> = ({ size = 120 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.3,
      background: `linear-gradient(135deg, ${C.primary}, #0c7f72)`,
      color: "white",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "0 20px 50px rgba(18,165,148,0.35)",
    }}
  >
    <Heart size={size * 0.52} color="white" fill="white" strokeWidth={2} />
  </div>
);

export const IntroScene: React.FC<{ duration: number }> = ({ duration }) => {
  const logo = useEnter(0, 12);
  const title = useEnter(12);
  const sub = useEnter(24);
  return (
    <SceneFade duration={duration}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily,
          color: C.fg,
          background: `radial-gradient(circle at 50% 40%, ${C.primarySoft}, ${C.bg} 65%)`,
        }}
      >
        <div style={{ transform: `scale(${logo})` }}>
          <Logo size={150} />
        </div>
        <div style={{ fontSize: 110, fontWeight: 900, marginTop: 34, opacity: title, transform: `translateY(${(1 - title) * 30}px)` }}>
          Sahay<span style={{ color: C.primary }}>+</span>
        </div>
        <div style={{ fontSize: 40, fontWeight: 700, color: C.muted, opacity: sub, transform: `translateY(${(1 - sub) * 20}px)` }}>
          Smart elderly care &amp; medicine reminders
        </div>
      </div>
    </SceneFade>
  );
};

/** Sign in with email, pick a role, get a care code. */
export const GettingStartedScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const email = "sunita@family.in";
  const typed = email.slice(0, Math.floor(interpolate(frame, [10, 45], [0, email.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  const step = frame < 62 ? 0 : frame < 125 ? 1 : 2;
  const codeIn = useEnter(128);
  const code = "K7M3QX";
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Getting started"
            title="Sign in, pick a role, link up"
            body="Sign in with just an email and choose Care Receiver or Caregiver. The elder gets a 6-letter care code, and family members enter it to connect."
          />
        }
        right={
          <Phone>
            <div style={{ padding: "80px 28px 0" }}>
              {step === 0 && (
                <>
                  <div style={{ fontSize: 34, fontWeight: 900 }}>Welcome to Sahay+</div>
                  <div style={{ fontSize: 20, color: C.muted, fontWeight: 700, marginTop: 6 }}>Sign in to continue</div>
                  <div style={{ marginTop: 36, fontSize: 17, fontWeight: 800, color: C.muted }}>Email</div>
                  <div style={{ marginTop: 8, height: 62, borderRadius: 18, border: `2px solid ${C.primary}`, display: "flex", alignItems: "center", padding: "0 18px", fontSize: 22, fontWeight: 800 }}>
                    {typed || <span style={{ color: C.muted, fontWeight: 600 }}>Enter your email</span>}
                    <span style={{ width: 2, height: 28, background: C.primary, marginLeft: 2 }} />
                  </div>
                  <div style={{ marginTop: 20, height: 68, borderRadius: 20, background: C.primary, color: "white", fontSize: 24, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    Continue
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <div style={{ fontSize: 32, fontWeight: 900 }}>Tell us about yourself</div>
                  <div style={{ fontSize: 20, color: C.muted, fontWeight: 700, marginTop: 6 }}>Who will use this phone?</div>
                  {[
                    { e: User, t: "Care Receiver", d: "I take the medicines" },
                    { e: HeartHandshake, t: "Caregiver", d: "I look after a loved one" },
                  ].map((r, i) => (
                    <div
                      key={r.t}
                      style={{
                        marginTop: 20,
                        padding: 22,
                        borderRadius: 24,
                        border: `3px solid ${i === 0 && frame > 98 ? C.primary : C.border}`,
                        background: i === 0 && frame > 98 ? C.primarySoft : C.card,
                        display: "flex",
                        gap: 16,
                        alignItems: "center",
                      }}
                    >
                      <div style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 32, background: i === 0 ? C.primarySoft : C.accentSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <r.e size={36} color={i === 0 ? C.primary : C.accent} strokeWidth={2.4} />
                      </div>
                      <div>
                        <div style={{ fontSize: 26, fontWeight: 900 }}>{r.t}</div>
                        <div style={{ fontSize: 18, color: C.muted, fontWeight: 700 }}>{r.d}</div>
                      </div>
                    </div>
                  ))}
                </>
              )}
              {step === 2 && (
                <div style={{ textAlign: "center", paddingTop: 40, opacity: codeIn, transform: `scale(${0.85 + codeIn * 0.15})` }}>
                  <div style={{ fontSize: 30, fontWeight: 900 }}>Your care code</div>
                  <div style={{ fontSize: 19, color: C.muted, fontWeight: 700, marginTop: 8 }}>Share it with your family</div>
                  <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 34 }}>
                    {code.split("").map((ch, i) => (
                      <div
                        key={i}
                        style={{
                          width: 48,
                          height: 64,
                          borderRadius: 12,
                          background: C.primarySoft,
                          color: C.primary,
                          fontSize: 34,
                          fontWeight: 900,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {ch}
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 36, fontSize: 19, color: C.muted, fontWeight: 700, lineHeight: 1.4 }}>
                    Rahul enters this code on his phone to start caring for you.
                  </div>
                </div>
              )}
            </div>
            {step === 0 && <Tap x={184} y={388} at={55} />}
            {step === 1 && <Tap x={186} y={262} at={95} />}
          </Phone>
        }
      />
    </SceneFade>
  );
};

export const OutroScene: React.FC<{ duration: number }> = ({ duration }) => {
  const steps = [
    "Sign in with your email",
    "Choose Care Receiver or Caregiver",
    "Link with the 6-letter care code",
    "Add medicines and let Sahay+ remind",
  ];
  const head = useEnter(0);
  const frame = useCurrentFrame();
  return (
    <SceneFade duration={duration}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 120,
          fontFamily,
          color: C.fg,
          background: `radial-gradient(circle at 30% 50%, ${C.primarySoft}, ${C.bg} 60%)`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", opacity: head }}>
          <Logo size={130} />
          <div style={{ fontSize: 80, fontWeight: 900, marginTop: 24 }}>
            Sahay<span style={{ color: C.primary }}>+</span>
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, color: C.muted }}>Care, shared thoughtfully</div>
        </div>
        <div>
          <div style={{ fontSize: 34, fontWeight: 900, marginBottom: 20 }}>Start in 4 steps</div>
          {steps.map((s, i) => {
            const p = Math.min(1, Math.max(0, (frame - 8 - i * 7) / 12));
            return (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 18, opacity: p, transform: `translateX(${(1 - p) * 30}px)` }}>
                <div style={{ width: 54, height: 54, borderRadius: 27, background: C.primary, color: "white", fontSize: 26, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {i + 1}
                </div>
                <div style={{ fontSize: 32, fontWeight: 800 }}>{s}</div>
              </div>
            );
          })}
        </div>
      </div>
    </SceneFade>
  );
};
