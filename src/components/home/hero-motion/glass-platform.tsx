/** Layered glass pedestal on the studio floor with two slow orbit rings, running light arcs, ripples and a soft light beam (decorative). */
export function GlassPlatform() {
  return (
    <div className="hm-platform-layer">
      <div className="hm-floor-shadow" />
      <div className="hm-floor-glow hm-anim" />
      <div className="hm-plane">
        <div className="hm-plane-reveal hm-anim">
        <div className="hm-plane-idle hm-anim">
          <div className="hm-ring" style={{ width: "118%", height: "118%" }}>
            <div className="hm-ring-spin hm-anim">
              <span className="hm-node" style={{ left: "50%", top: "-4px" }} />
              <span className="hm-node" style={{ left: "6%", top: "70%" }} />
            </div>
          </div>
          <div className="hm-ring" style={{ width: "98%", height: "98%", borderStyle: "dashed" }}>
            <div className="hm-ring-spin is-reverse hm-anim">
              <span className="hm-node" style={{ right: "4%", top: "28%" }} />
            </div>
          </div>
          <div className="hm-disc hm-disc-edge" style={{ width: "80%", height: "80%", transform: "translateZ(-8px)" }} />
          <div className="hm-disc" style={{ width: "80%", height: "80%" }} />
          <div className="hm-disc hm-disc-edge" style={{ width: "62%", height: "62%", transform: "translateZ(8px)" }} />
          <div className="hm-disc" style={{ width: "62%", height: "62%", transform: "translateZ(16px)" }} />
          <div className="hm-disc hm-disc-edge" style={{ width: "42%", height: "42%", transform: "translateZ(24px)" }} />
          <div className="hm-disc" style={{ width: "42%", height: "42%", transform: "translateZ(32px)" }} />
          <div className="hm-pulse hm-anim" style={{ transform: "translateZ(1px)" }} />
          <div className="hm-pulse hm-anim [animation-delay:-3s]" style={{ transform: "translateZ(1px)" }} />
          <div className="hm-light-arc hm-anim" style={{ width: "84%", height: "84%", transform: "translateZ(2px)" }} />
          <div className="hm-light-arc is-reverse hm-anim" style={{ width: "66%", height: "66%", transform: "translateZ(18px)" }} />
          <div className="hm-light-arc is-slow hm-anim" style={{ width: "46%", height: "46%", transform: "translateZ(34px)" }} />
          <div className="hm-core hm-anim" style={{ transform: "translateZ(33px)" }} />
        </div>
        </div>
      </div>
      <div className="hm-beam hm-anim" />
      {MOTES.map((m, i) => (
        <span key={i} className="hm-mote hm-anim" style={{ left: m.left, ["--mote-dur" as string]: m.dur, ["--mote-delay" as string]: m.delay, ["--mote-x" as string]: m.x }} />
      ))}
    </div>
  );
}

/** Small light particles rising from the platform. Fixed values so server and browser render the same. */
const MOTES = [
  { left: "44%", dur: "6.5s", delay: "0s", x: "-10px" },
  { left: "48%", dur: "8s", delay: "-2.4s", x: "6px" },
  { left: "52%", dur: "7s", delay: "-4.8s", x: "-4px" },
  { left: "56%", dur: "9s", delay: "-1.2s", x: "12px" },
  { left: "40%", dur: "7.5s", delay: "-5.6s", x: "8px" },
  { left: "60%", dur: "6s", delay: "-3.4s", x: "-8px" },
];
