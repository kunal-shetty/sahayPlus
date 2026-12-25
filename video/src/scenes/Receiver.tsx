import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Bell, Check, CircleCheck, Frown, Meh, Mic, Moon, Phone as PhoneIcon, Siren, Smile, Sun } from "lucide-react";
import { C, Caption, Phone, SceneFade, SplitLayout, Tap, useEnter, useRamp } from "../theme";

const Header: React.FC<{ greeting?: string; dark?: boolean }> = ({ greeting = "Good morning", dark }) => (
  <div style={{ padding: "58px 26px 10px" }}>
    <div style={{ fontSize: 20, fontWeight: 700, color: dark ? "#9aa3b5" : C.muted }}>{greeting},</div>
    <div style={{ fontSize: 38, fontWeight: 900 }}>Sunita</div>
  </div>
);

const SosButton: React.FC<{ active?: boolean }> = ({ active }) => (
  <div
    style={{
      position: "absolute",
      right: 22,
      bottom: 26,
      width: 92,
      height: 92,
      borderRadius: 46,
      background: C.danger,
      color: "white",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 900,
      fontSize: active ? 17 : 24,
      boxShadow: "0 12px 30px rgba(217,52,60,0.45)",
    }}
  >
    {active ? "ACTIVE" : "SOS"}
  </div>
);

const BigButton: React.FC<{ label: React.ReactNode; color: string; style?: React.CSSProperties }> = ({
  label,
  color,
  style,
}) => (
  <div
    style={{
      height: 76,
      borderRadius: 22,
      background: color,
      color: "white",
      fontSize: 28,
      fontWeight: 900,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      ...style,
    }}
  >
    {label}
  </div>
);

/** Morning wellness check-in: three big mood buttons. */
export const WellnessScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const TAP = 75;
  const done = frame >= TAP + 4;
  const doneIn = useEnter(TAP + 4);
  const moods = [
    { e: Smile, l: "Feeling Great", s: "Energetic & good", c: C.primary },
    { e: Meh, l: "Doing Okay", s: "Managing alright", c: C.accent },
    { e: Frown, l: "Not Great", s: "Need a little care", c: C.danger },
  ];
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Care receiver · 1"
            title="Say good morning"
            body="Each morning the elder taps how they feel. Their family sees it instantly, with no phone call needed."
          />
        }
        right={
          <Phone>
            <Header />
            <div style={{ margin: "8px 20px", padding: 22, borderRadius: 28, background: C.card, border: `2px solid ${C.border}` }}>
              {!done ? (
                <>
                  <div style={{ fontSize: 26, fontWeight: 900, marginBottom: 16 }}>Good morning! How are you?</div>
                  {moods.map((m, i) => (
                    <div
                      key={m.l}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 16,
                        padding: "16px 18px",
                        marginBottom: 12,
                        borderRadius: 20,
                        border: `3px solid ${i === 0 && frame > TAP - 6 ? m.c : C.border}`,
                        background: i === 0 && frame > TAP - 6 ? C.primarySoft : C.card,
                      }}
                    >
                      <div style={{ width: 56, height: 56, borderRadius: 28, background: `${m.c}22`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <m.e size={34} color={m.c} strokeWidth={2.4} />
                      </div>
                      <div>
                        <div style={{ fontSize: 24, fontWeight: 900 }}>{m.l}</div>
                        <div style={{ fontSize: 17, color: C.muted, fontWeight: 600 }}>{m.s}</div>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <div style={{ textAlign: "center", padding: "30px 0", transform: `scale(${0.8 + doneIn * 0.2})`, opacity: doneIn }}>
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <Smile size={88} color={C.primary} strokeWidth={2.2} />
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: C.primary, marginTop: 10 }}>Feeling Great</div>
                  <div style={{ fontSize: 20, color: C.muted, fontWeight: 600, marginTop: 10 }}>
                    Thank you! Your family has been updated.
                  </div>
                </div>
              )}
            </div>
            <SosButton />
            <Tap x={184} y={316} at={TAP} />
          </Phone>
        }
      />
    </SceneFade>
  );
};

/** Medicine reminder alarm with one-tap "I took it". */
export const MedicineScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const TAP = 110;
  const taken = frame >= TAP + 3;
  const takenIn = useEnter(TAP + 3);
  const bell = Math.sin(frame / 3) * (taken ? 0 : 14);
  const pulse = taken ? 0 : (Math.sin(frame / 6) + 1) / 2;
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Care receiver · 2"
            title="A gentle chime, one big button"
            body="At dose time a soft three-note chime plays. One tap on “I took it” logs the dose and updates the caregiver live."
          />
        }
        right={
          <Phone>
            <Header />
            <div
              style={{
                margin: "6px 20px",
                padding: 22,
                borderRadius: 28,
                background: C.card,
                border: `4px solid ${taken ? C.primary : `rgba(239,159,69,${0.45 + pulse * 0.55})`}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, color: taken ? C.primary : C.accent, fontWeight: 800, fontSize: 20 }}>
                <span style={{ display: "inline-flex", transform: `rotate(${bell}deg)` }}>
                  {taken ? <CircleCheck size={26} strokeWidth={2.6} /> : <Bell size={26} strokeWidth={2.6} />}
                </span>
                {taken ? "Recorded at 8:02 AM" : "Time for your medicine · Chiming"}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 20 }}>
                <div
                  style={{
                    width: 86,
                    height: 86,
                    borderRadius: 43,
                    background: "linear-gradient(135deg,#ffffff,#dfe6f3)",
                    border: `2px solid ${C.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div style={{ width: 54, height: 24, borderRadius: 12, background: "linear-gradient(90deg,#f1f3f8 50%,#7fc8bd 50%)" }} />
                </div>
                <div>
                  <div style={{ fontSize: 34, fontWeight: 900 }}>Metformin</div>
                  <div style={{ fontSize: 20, color: C.muted, fontWeight: 700 }}>500 mg · Morning</div>
                </div>
              </div>
              <div style={{ marginTop: 18, padding: 14, borderRadius: 16, background: C.secondary, fontSize: 19, fontWeight: 600 }}>
                Take 1 tablet with a glass of water after breakfast
              </div>
              {taken ? (
                <BigButton
                  label={<><Check size={32} strokeWidth={3} /> Taken!</>}
                  color={C.primary}
                  style={{ marginTop: 20, transform: `scale(${0.9 + takenIn * 0.1})` }}
                />
              ) : (
                <BigButton label="I took it" color={C.primary} style={{ marginTop: 20 }} />
              )}
              <div style={{ textAlign: "center", marginTop: 14, fontSize: 19, color: C.muted, fontWeight: 700, opacity: taken ? 0 : 1 }}>
                Remind in 10m
              </div>
            </div>
            <div style={{ margin: "14px 26px", fontSize: 19, fontWeight: 800, color: C.muted }}>
              {taken ? "1 of 3 medicines done today" : "0 of 3 medicines done today"}
            </div>
            <SosButton />
            <Tap x={184} y={496} at={TAP} />
          </Phone>
        }
      />
    </SceneFade>
  );
};

/** Hands-free voice confirmation in Hinglish. */
export const VoiceScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const phrase = "“Dawai le li maine”";
  const typed = phrase.slice(0, Math.floor(interpolate(frame, [40, 85], [0, phrase.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  const matched = frame > 100;
  const matchIn = useEnter(100);
  const ring = (frame % 30) / 30;
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Care receiver · 3"
            title="Or just say it"
            body="Tap the mic and speak naturally, in English or Hindi. Sahay+ works out which medicine was taken."
          />
        }
        right={
          <Phone>
            <Header />
            <div style={{ margin: "6px 20px", padding: 26, borderRadius: 28, background: C.card, border: `2px solid ${C.border}`, textAlign: "center" }}>
              <div style={{ fontSize: 24, fontWeight: 900 }}>Voice confirmation</div>
              <div style={{ fontSize: 18, color: C.muted, fontWeight: 600, marginTop: 6 }}>Speak to confirm taking your medication</div>
              <div style={{ position: "relative", width: 150, height: 150, margin: "34px auto 20px" }}>
                {!matched && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 75,
                      border: `4px solid ${C.primary}`,
                      opacity: 1 - ring,
                      transform: `scale(${0.8 + ring * 0.5})`,
                    }}
                  />
                )}
                <div
                  style={{
                    position: "absolute",
                    inset: 18,
                    borderRadius: 60,
                    background: matched ? C.primary : C.primarySoft,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 54,
                  }}
                >
                  {matched ? <Check size={60} color="white" strokeWidth={3} /> : <Mic size={56} color={C.primary} strokeWidth={2.4} />}
                </div>
              </div>
              <div style={{ minHeight: 44, fontSize: 28, fontWeight: 900, color: C.fg }}>{typed}</div>
              <div
                style={{
                  marginTop: 18,
                  padding: "14px 10px",
                  borderRadius: 18,
                  background: C.primarySoft,
                  color: C.primary,
                  fontSize: 22,
                  fontWeight: 900,
                  opacity: matched ? matchIn : 0,
                  transform: `translateY(${(1 - matchIn) * 16}px)`,
                }}
              >
                Matched: Metformin · marked taken
              </div>
            </div>
            <SosButton />
          </Phone>
        }
      />
    </SceneFade>
  );
};

/** SOS button alerts the caregiver. */
export const SosScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const TAP = 50;
  const active = frame >= TAP + 3;
  const flash = active ? (Math.sin(frame / 4) + 1) / 2 : 0;
  const alertIn = useEnter(TAP + 3);
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Care receiver · 4"
            title="Help is one tap away"
            body="The red SOS button is always on screen. One tap sends an emergency alert straight to the family."
            color={C.danger}
          />
        }
        right={
          <Phone>
            <div style={{ position: "absolute", inset: 0, background: `rgba(217,52,60,${flash * 0.12})` }} />
            <Header />
            {active ? (
              <div
                style={{
                  margin: "10px 20px",
                  padding: 26,
                  borderRadius: 28,
                  background: C.dangerSoft,
                  border: `3px solid ${C.danger}`,
                  textAlign: "center",
                  transform: `scale(${0.85 + alertIn * 0.15})`,
                  opacity: alertIn,
                }}
              >
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <Siren size={68} color={C.danger} strokeWidth={2.2} />
                </div>
                <div style={{ fontSize: 30, fontWeight: 900, color: C.danger, marginTop: 8 }}>Help Alert Active</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 10 }}>Caregiver alerted</div>
                <div style={{ fontSize: 18, color: C.muted, fontWeight: 600, marginTop: 8 }}>Stay calm. Your family has been notified.</div>
                <BigButton label={<><PhoneIcon size={28} strokeWidth={2.6} /> Call help</>} color={C.danger} style={{ marginTop: 22 }} />
              </div>
            ) : (
              <div style={{ margin: "10px 20px", padding: 24, borderRadius: 28, background: C.card, border: `2px solid ${C.border}` }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: C.muted }}>Next medicine</div>
                <div style={{ fontSize: 32, fontWeight: 900, marginTop: 6 }}>Amlodipine</div>
                <div style={{ fontSize: 19, color: C.muted, fontWeight: 700 }}>5 mg · Afternoon</div>
              </div>
            )}
            <SosButton active={active} />
            <Tap x={302} y={716} at={TAP} />
          </Phone>
        }
      />
    </SceneFade>
  );
};

/** Night mode switches on automatically after 9 PM. */
export const NightScene: React.FC<{ duration: number }> = ({ duration }) => {
  const t = useRamp(20, 50);
  const bg = t > 0.5;
  return (
    <SceneFade duration={duration}>
      <SplitLayout
        left={
          <Caption
            step="Care receiver · 5"
            title="Calm night mode"
            body="After 9 PM the screen turns dark and gentle, while the SOS button stays bright and visible."
          />
        }
        right={
          <Phone dark={bg}>
            <div style={{ position: "absolute", inset: 0, background: C.nightBg, opacity: t }} />
            <div style={{ position: "relative", color: bg ? C.nightFg : C.fg }}>
              <Header greeting="Good evening" dark={bg} />
              <div
                style={{
                  margin: "10px 20px",
                  padding: 30,
                  borderRadius: 28,
                  background: bg ? C.nightCard : C.card,
                  border: `2px solid ${bg ? "#2a3040" : C.border}`,
                  textAlign: "center",
                }}
              >
                <div style={{ display: "flex", justifyContent: "center" }}>
                  {bg ? <Moon size={74} color="#9fb4ff" strokeWidth={2} /> : <Sun size={74} color={C.accent} strokeWidth={2} />}
                </div>
                <div style={{ fontSize: 28, fontWeight: 900, marginTop: 10 }}>You're all set for today!</div>
                <div style={{ fontSize: 20, fontWeight: 600, marginTop: 10, color: bg ? "#9aa3b5" : C.muted }}>
                  All medications have been recorded. Rest well.
                </div>
              </div>
            </div>
            <SosButton />
          </Phone>
        }
      />
    </SceneFade>
  );
};
