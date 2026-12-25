import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import {
  BarChart3,
  Check,
  CircleCheck,
  Handshake,
  MessageCircle,
  Moon,
  Phone as PhoneIcon,
  Pill,
  Siren,
  Smile,
  Stethoscope,
  Volume2,
} from "lucide-react";
import { Browser, C, Caption, SceneFade, Tap, useEnter } from "../theme";

/** Caregiver scenes put the browser on the right and a narrower caption on the left. */
const CaregiverLayout: React.FC<{ caption: React.ReactNode; children: React.ReactNode }> = ({
  caption,
  children,
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      gap: 60,
      padding: "0 70px",
      background: `radial-gradient(circle at 75% 30%, ${C.accentSoft}, ${C.bg} 60%)`,
    }}
  >
    <div style={{ width: 640, flexShrink: 0, transform: "scale(0.82)", transformOrigin: "left center" }}>{caption}</div>
    <div style={{ marginLeft: -110 }}>{children}</div>
  </div>
);

const TopBar: React.FC<{ active: string }> = ({ active }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "18px 28px",
      background: C.card,
      borderBottom: `1px solid ${C.border}`,
    }}
  >
    <div style={{ fontSize: 26, fontWeight: 900, color: C.primary, marginRight: 24 }}>Sahay+</div>
    {["Home", "Activity", "Wellness", "Analytics", "Messages"].map((t) => (
      <div
        key={t}
        style={{
          padding: "8px 16px",
          borderRadius: 999,
          fontSize: 17,
          fontWeight: 800,
          background: t === active ? C.primarySoft : "transparent",
          color: t === active ? C.primary : C.muted,
        }}
      >
        {t}
      </div>
    ))}
  </div>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: C.card, borderRadius: 24, border: `2px solid ${C.border}`, padding: 24, ...style }}>{children}</div>
);

const Ring: React.FC<{ pct: number }> = ({ pct }) => {
  const r = 70;
  const circ = 2 * Math.PI * r;
  return (
    <svg width={180} height={180}>
      <circle cx={90} cy={90} r={r} stroke={C.secondary} strokeWidth={18} fill="none" />
      <circle
        cx={90}
        cy={90}
        r={r}
        stroke={C.primary}
        strokeWidth={18}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={circ * (1 - pct)}
        transform="rotate(-90 90 90)"
      />
      <text x={90} y={100} textAnchor="middle" fontSize={34} fontWeight={900} fill={C.fg} fontFamily="inherit">
        {Math.round(pct * 100)}%
      </text>
    </svg>
  );
};

const MedRow: React.FC<{ name: string; time: string; status: "taken" | "due" | "later"; highlight?: number }> = ({
  name,
  time,
  status,
  highlight = 0,
}) => {
  const badge = {
    taken: { t: "Taken 8:02 AM", bg: C.primarySoft, c: C.primary },
    due: { t: "Due now", bg: C.accentSoft, c: "#b8691a" },
    later: { t: "Upcoming", bg: C.secondary, c: C.muted },
  }[status];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "14px 16px",
        borderRadius: 16,
        background: `rgba(18,165,148,${highlight * 0.12})`,
        marginBottom: 8,
      }}
    >
      <div>
        <div style={{ fontSize: 22, fontWeight: 900 }}>{name}</div>
        <div style={{ fontSize: 16, color: C.muted, fontWeight: 700 }}>{time}</div>
      </div>
      <div style={{ padding: "8px 14px", borderRadius: 999, background: badge.bg, color: badge.c, fontWeight: 900, fontSize: 16 }}>
        {badge.t}
      </div>
    </div>
  );
};

/** Live dashboard: dose taken by the elder appears in real time. */
export const DashboardScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const LIVE = 60;
  const live = frame >= LIVE;
  const pct = interpolate(frame, [LIVE, LIVE + 25], [0, 1 / 3], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const toast = useEnter(LIVE);
  const glow = interpolate(frame, [LIVE, LIVE + 40], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <SceneFade duration={duration}>
      <CaregiverLayout
        caption={
          <Caption
            step="Caregiver · 1"
            title="See everything, live"
            body="The family dashboard updates the moment Mom takes a pill or checks in. No more “did you take it?” calls."
            color={C.accent}
          />
        }
      >
        <Browser url="/caregiver">
          <TopBar active="Home" />
          <div style={{ padding: "22px 28px 0" }}>
            <div style={{ fontSize: 18, color: C.muted, fontWeight: 700 }}>Good morning, Rahul</div>
            <div style={{ fontSize: 32, fontWeight: 900 }}>Caring for Sunita</div>
          </div>
          <div style={{ display: "flex", gap: 20, padding: "18px 28px" }}>
            <Card style={{ width: 300, textAlign: "center" }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.muted, marginBottom: 6 }}>Today's adherence</div>
              <Ring pct={pct} />
              <div style={{ fontSize: 18, fontWeight: 800 }}>{live ? "1 of 3 doses" : "0 of 3 doses"}</div>
            </Card>
            <Card style={{ flex: 1 }}>
              <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 10 }}>Today's medicines</div>
              <MedRow name="Metformin 500 mg" time="Morning · 8:00 AM" status={live ? "taken" : "due"} highlight={live ? glow : 0} />
              <MedRow name="Amlodipine 5 mg" time="Afternoon · 1:00 PM" status="later" />
              <MedRow name="Atorvastatin 10 mg" time="Evening · 8:30 PM" status="later" />
              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 16px",
                  borderRadius: 16,
                  background: C.primarySoft,
                }}
              >
                <Smile size={28} color={C.primary} strokeWidth={2.4} />
                <span style={{ fontSize: 18, fontWeight: 800 }}>Morning check-in: Feeling Great</span>
              </div>
            </Card>
          </div>
          <div
            style={{
              position: "absolute",
              right: 28,
              top: 76,
              padding: "14px 20px",
              borderRadius: 18,
              background: C.fg,
              color: "white",
              fontSize: 18,
              fontWeight: 800,
              opacity: live ? toast : 0,
              transform: `translateY(${(1 - toast) * -20}px)`,
              boxShadow: "0 14px 30px rgba(0,0,0,0.2)",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <CircleCheck size={22} color="#5fe0cf" strokeWidth={2.6} /> Sunita took Metformin · just now
          </div>
        </Browser>
      </CaregiverLayout>
    </SceneFade>
  );
};

/** SOS alert arriving on the caregiver dashboard. */
export const AlertScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const banner = useEnter(15, 10);
  const flash = (Math.sin(frame / 4) + 1) / 2;
  return (
    <SceneFade duration={duration}>
      <CaregiverLayout
        caption={
          <Caption
            step="Caregiver · 2"
            title="Emergencies can't be missed"
            body="An SOS sounds a siren on the caregiver's screen with a big alert, so you can call back right away."
            color={C.danger}
          />
        }
      >
        <Browser url="/caregiver">
          <TopBar active="Home" />
          <div
            style={{
              margin: "28px",
              padding: 30,
              borderRadius: 28,
              background: C.danger,
              color: "white",
              transform: `scale(${0.9 + banner * 0.1})`,
              opacity: banner,
              boxShadow: `0 0 0 ${8 + flash * 14}px rgba(217,52,60,0.25)`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ width: 96, height: 96, borderRadius: 48, background: "rgba(255,255,255,0.18)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Siren size={56} color="white" strokeWidth={2.2} />
              </div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, opacity: 0.9 }}>EMERGENCY · just now</div>
                <div style={{ fontSize: 40, fontWeight: 900 }}>Sunita needs help</div>
                <div style={{ fontSize: 20, fontWeight: 700, opacity: 0.9 }}>“I need help” was pressed on her phone</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 26 }}>
              <div style={{ flex: 1, height: 64, borderRadius: 18, background: "white", color: C.danger, fontSize: 24, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                <PhoneIcon size={26} strokeWidth={2.6} /> Call Sunita
              </div>
              <div style={{ flex: 1, height: 64, borderRadius: 18, background: "rgba(255,255,255,0.18)", fontSize: 24, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>
                Dismiss alert
              </div>
            </div>
          </div>
          <div style={{ margin: "0 28px", display: "flex", gap: 14, alignItems: "center", fontSize: 20, fontWeight: 800, color: C.muted }}>
            <Volume2 size={24} strokeWidth={2.6} /> Siren playing on this device
          </div>
        </Browser>
      </CaregiverLayout>
    </SceneFade>
  );
};

const Field: React.FC<{ label: string; value: string; caret?: boolean }> = ({ label, value, caret }) => (
  <div style={{ marginBottom: 16 }}>
    <div style={{ fontSize: 16, fontWeight: 800, color: C.muted, marginBottom: 6 }}>{label}</div>
    <div style={{ height: 54, borderRadius: 14, border: `2px solid ${caret ? C.primary : C.border}`, display: "flex", alignItems: "center", padding: "0 16px", fontSize: 21, fontWeight: 800 }}>
      {value}
      {caret && <span style={{ width: 2, height: 26, background: C.primary, marginLeft: 2 }} />}
    </div>
  </div>
);

/** Adding a new medicine from the caregiver side. */
export const AddMedScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const type = (s: string, a: number, b: number) =>
    s.slice(0, Math.floor(interpolate(frame, [a, b], [0, s.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  const name = type("Telma 40", 15, 45);
  const dose = type("1 tablet", 50, 70);
  const slot = frame > 85 ? "Evening" : "";
  const SAVE = 112;
  const saved = frame >= SAVE + 3;
  const savedIn = useEnter(SAVE + 3);
  return (
    <SceneFade duration={duration}>
      <CaregiverLayout
        caption={
          <Caption
            step="Caregiver · 3"
            title="Manage medicines remotely"
            body="Add or change a medicine from anywhere. It appears on the elder's phone straight away."
            color={C.accent}
          />
        }
      >
        <Browser url="/caregiver">
          <TopBar active="Home" />
          <div style={{ display: "flex", gap: 22, padding: 28 }}>
            <Card style={{ width: 470 }}>
              <div style={{ fontSize: 24, fontWeight: 900, marginBottom: 16 }}>Add medication</div>
              <Field label="Medicine name" value={name} caret={frame < 48} />
              <Field label="Dosage" value={dose} caret={frame >= 48 && frame < 75} />
              <div style={{ fontSize: 16, fontWeight: 800, color: C.muted, marginBottom: 8 }}>When</div>
              <div style={{ display: "flex", gap: 10 }}>
                {["Morning", "Afternoon", "Evening"].map((s) => (
                  <div
                    key={s}
                    style={{
                      flex: 1,
                      height: 50,
                      borderRadius: 14,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 18,
                      fontWeight: 900,
                      background: slot === s ? C.primary : C.secondary,
                      color: slot === s ? "white" : C.muted,
                    }}
                  >
                    {s}
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 20, height: 58, borderRadius: 16, background: C.primary, color: "white", fontSize: 22, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                {saved ? <><Check size={26} strokeWidth={3} /> Saved</> : "Save medicine"}
              </div>
            </Card>
            <Card style={{ flex: 1 }}>
              <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 10 }}>Schedule</div>
              <MedRow name="Metformin 500 mg" time="Morning · 8:00 AM" status="taken" />
              <MedRow name="Amlodipine 5 mg" time="Afternoon · 1:00 PM" status="later" />
              {saved && (
                <div style={{ opacity: savedIn, transform: `translateX(${(1 - savedIn) * 40}px)` }}>
                  <MedRow name="Telma 40" time="Evening · 1 tablet" status="later" highlight={1 - savedIn * 0.6} />
                </div>
              )}
            </Card>
          </div>
          <Tap x={262} y={504} at={SAVE} />
          {frame > 78 && frame < 100 && <Tap x={410} y={428} at={86} />}
        </Browser>
      </CaregiverLayout>
    </SceneFade>
  );
};

/** Quick tour of the other caregiver tools. */
export const ToolsScene: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const tools = [
    { i: BarChart3, t: "Analytics", d: "Spot which doses run late" },
    { i: Stethoscope, t: "Doctor prep", d: "Printable adherence summary" },
    { i: Handshake, t: "Care handover", d: "Hand over care while you're away" },
    { i: Pill, t: "Pharmacist", d: "Refill reminders via WhatsApp" },
    { i: Moon, t: "Close the day", d: "Confirm every dose before bed" },
    { i: MessageCircle, t: "Messages & notes", d: "Stay in touch with the care circle" },
  ];
  return (
    <SceneFade duration={duration}>
      <CaregiverLayout
        caption={
          <Caption
            step="Caregiver · 4"
            title="Everything else you need"
            body="Trends, doctor summaries, care handovers, pharmacy refills and an evening day-closure, all in one place."
            color={C.accent}
          />
        }
      >
        <Browser url="/caregiver">
          <TopBar active="Analytics" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18, padding: 28 }}>
            {tools.map((x, i) => {
              const p = Math.min(1, Math.max(0, (frame - 10 - i * 8) / 14));
              return (
                <Card key={x.t} style={{ height: 230, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
                  <div style={{ width: 72, height: 72, borderRadius: 20, background: C.primarySoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <x.i size={40} color={C.primary} strokeWidth={2.2} />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 900, marginTop: 12 }}>{x.t}</div>
                  <div style={{ fontSize: 18, color: C.muted, fontWeight: 700, marginTop: 6 }}>{x.d}</div>
                </Card>
              );
            })}
          </div>
        </Browser>
      </CaregiverLayout>
    </SceneFade>
  );
};
