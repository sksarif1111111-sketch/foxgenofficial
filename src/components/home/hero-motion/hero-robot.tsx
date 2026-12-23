import { useEffect, useRef, useState } from "react";
import robot from "@/assets/hero-robot.webp.asset.json";
import { heroRobotChime } from "@/lib/foxy-sound";

/** Places a decoration on the robot picture, in percent of the picture box. */
function at(x: number, y: number, size: number, extra: Record<string, string> = {}) {
  return { ["--x" as string]: `${x}%`, ["--y" as string]: `${y}%`, ["--s" as string]: `${size}%`, ...extra };
}

/** Lights on the suit, rocket and phone that breathe at their own pace. */
const GLOWS = [
  { key: "chest", style: at(50, 42.1, 10, { "--d": "2.6s" }) },
  { key: "ear-left", style: at(29, 31.2, 11, { "--d": "3.4s", "--delay": "-1s" }) },
  { key: "ear-right", style: at(57.7, 23.7, 8, { "--d": "3.4s", "--delay": "-2.2s" }) },
  { key: "porthole", style: at(75.4, 32.7, 14, { "--d": "4.2s", "--delay": "-0.6s" }) },
  { key: "phone", style: at(62.7, 32.7, 24, { "--d": "3s", "--delay": "-1.6s" }) },
  { key: "thruster", style: at(75, 56, 16, { "--d": "1.8s" }), violet: true },
];

/** Little sparks that rise from the phone, as if something nice just arrived. */
const POPS = [
  { delay: "0s", x: "-120%" },
  { delay: "-1.6s", x: "90%" },
  { delay: "-3.1s", x: "-20%" },
];

/** Four-point stars that twinkle around the robot. Fixed values so server and browser match. */
const SPARKS = [
  { style: at(12, 22, 5, { "--delay": "0s" }) },
  { style: at(90, 12, 4, { "--delay": "-1.3s" }) },
  { style: at(6, 58, 3.4, { "--delay": "-2.4s" }) },
  { style: at(93, 62, 4.4, { "--delay": "-0.8s" }), extra: true },
  { style: at(44, 4, 3.6, { "--delay": "-3s" }), extra: true },
];

/**
 * Hero robot: the picture is the body; the face, lights and sparks are drawn on top so they can move
 * on their own (blink, glance at the phone, giggle). Everything is decorative and pauses with .hm-anim.
 */
export function HeroRobot() {
  const [jingling, setJingling] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const onTouchRobot = () => {
    heroRobotChime();
    setJingling(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setJingling(false), 900);
  };

  return (
    <div className="hm-robot" data-testid="hero-robot" data-jingle={jingling ? "true" : undefined}>
      <span className="hm-robot-comet hm-anim" />
      <div className="hm-robot-layer hm-robot-enter hm-anim">
        <span className="hm-robot-shadow hm-anim" />
        <div className="hm-robot-layer hm-robot-drift hm-anim">
          <div className="hm-robot-layer hm-robot-float hm-anim">
            <div className="hm-robot-layer hm-robot-giggle hm-anim">
              <img src={robot.url} alt="" width={800} height={800} decoding="async" fetchPriority="high" draggable={false} className="hm-robot-img" />
              {GLOWS.map((g) => (
                <span key={g.key} className={`hm-robot-glow hm-anim ${g.violet ? "is-violet" : ""}`} style={g.style} />
              ))}
              <span className="hm-robot-visor"><span className="hm-robot-sheen hm-anim" /></span>
              <svg viewBox="0 0 800 800" className="hm-robot-svg" data-testid="hero-robot-face">
                <g transform="translate(366 219) rotate(-13)">
                  <g className="hm-face-bob hm-anim">
                    <g className="hm-face-happy hm-anim">
                      <g className="hm-face-squeeze hm-anim">
                        <path className="hm-face-halo" d="M -56 8 Q -38 -16 -20 8 M 20 8 Q 38 -16 56 8" />
                        <path className="hm-face-line" d="M -56 8 Q -38 -16 -20 8 M 20 8 Q 38 -16 56 8" />
                      </g>
                    </g>
                    <g className="hm-face-open hm-anim">
                      <g className="hm-face-look hm-anim">
                        <ellipse className="hm-face-eye hm-anim" cx="-38" cy="0" rx="9" ry="13" />
                        <ellipse className="hm-face-eye hm-anim" cx="38" cy="0" rx="9" ry="13" />
                      </g>
                    </g>
                    <path className="hm-face-halo" d="M -14 21 Q 1 39 16 21" />
                    <path className="hm-face-line" d="M -14 21 Q 1 39 16 21" />
                    <path className="hm-face-laugh hm-anim" d="M -15 20 Q 1 48 17 20 Z" />
                  </g>
                </g>
              </svg>
              {POPS.map((p, i) => (
                <span key={i} className="hm-robot-pop hm-anim" style={{ ["--delay" as string]: p.delay, ["--pop-x" as string]: p.x }} />
              ))}
            </div>
          </div>
        </div>
      </div>
      {SPARKS.map((s, i) => (
        <span key={i} className={`hm-robot-spark hm-anim ${s.extra ? "is-extra" : ""}`} style={s.style} />
      ))}
      <button
        type="button"
        data-robot-sound="true"
        onClick={onTouchRobot}
        aria-label="Play robot Santa jingle"
        className="hm-robot-hit"
      />
    </div>
  );
}
