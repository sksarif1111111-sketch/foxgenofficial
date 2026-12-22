/** Galaxy glow behind the hero robot: floor light, stars and rising light (decorative). The orbit circles belong to the logo rings. */
export function GlassPlatform() {
  return (
    <div className="hm-platform-layer">
      <div className="hm-floor-shadow" />
      <div className="hm-floor-glow hm-anim" />
      <div className="hm-spot hm-anim" />
      {TWINKLES.map((t, i) => (
        <span key={`tw-${i}`} className="hm-twinkle hm-anim" style={{ left: t.left, top: t.top, ["--tw-delay" as string]: t.delay, ["--tw-size" as string]: t.size }} />
      ))}
      {MOTES.map((m, i) => (
        <span key={i} className="hm-mote hm-anim" style={{ left: m.left, ["--mote-dur" as string]: m.dur, ["--mote-delay" as string]: m.delay, ["--mote-x" as string]: m.x }} />
      ))}
    </div>
  );
}

/** Twinkling stars around the stage. Fixed values so server and browser render the same. */
const TWINKLES = [
  { left: "14%", top: "38%", delay: "0s", size: "10px" },
  { left: "86%", top: "34%", delay: "-1.3s", size: "12px" },
  { left: "22%", top: "16%", delay: "-2.6s", size: "8px" },
  { left: "78%", top: "14%", delay: "-0.7s", size: "9px" },
  { left: "8%", top: "70%", delay: "-3.4s", size: "8px" },
  { left: "92%", top: "66%", delay: "-2s", size: "10px" },
  { left: "34%", top: "52%", delay: "-4.1s", size: "6px" },
  { left: "68%", top: "48%", delay: "-1.8s", size: "7px" },
];

/** Small light particles rising from the platform. Fixed values so server and browser render the same. */
const MOTES = [
  { left: "44%", dur: "6.5s", delay: "0s", x: "-10px" },
  { left: "48%", dur: "8s", delay: "-2.4s", x: "6px" },
  { left: "52%", dur: "7s", delay: "-4.8s", x: "-4px" },
  { left: "56%", dur: "9s", delay: "-1.2s", x: "12px" },
  { left: "40%", dur: "7.5s", delay: "-5.6s", x: "8px" },
  { left: "60%", dur: "6s", delay: "-3.4s", x: "-8px" },
];
