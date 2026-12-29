import { useState, useCallback, useRef } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  GitFork,
  ShieldCheck,
  BrainCircuit,
  FileScan,
  Orbit,
  Code2,
  GraduationCap,
  Folder,
  BriefcaseBusiness,
  Moon,
  Sun,
  Play,
  Activity,
} from "lucide-react";
import { Logo, useVisibleCanvas, useOS } from "./core";

const points = [
  ["Skills", "Python · Flask · SQL", Code2, 51, 12],
  ["Projects", "Atlas · Pulse", Folder, 82, 39],
  ["Education", "BSc Computer Science", GraduationCap, 72, 79],
  ["Experience", "Software Engineer", BriefcaseBusiness, 22, 72],
  ["Target role", "Backend Engineer", Orbit, 16, 31],
] as const;
export function Core({ state = "idle", hero = false }) {
  const scale = useRef({ x: 0, y: 0 });
  const draw = useCallback(
    (c: CanvasRenderingContext2D, t: number, w: number, h: number) => {
      const { sin, cos, PI } = Math,
        r = Math.min(w, h) * (hero ? 0.31 : 0.34);
      c.translate(w / 2, h / 2);
      const mag = ["listening", "responding", "processing"].includes(state)
        ? 1.6
        : 1;
      const color =
        state === "error"
          ? "248,113,113"
          : state === "offline"
            ? "136,148,177"
            : hero
              ? "156,133,255"
              : "66,232,208";
      const glow = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
      glow.addColorStop(0, `rgba(${color},.17)`);
      glow.addColorStop(0.55, `rgba(${color},.085)`);
      glow.addColorStop(1, "transparent");
      c.fillStyle = glow;
      c.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
      if (hero) {
        for (let i = 0; i < 240; i++) {
          c.fillStyle = `rgba(155,165,255,${0.27 + 0.21 * sin(i + t)})`;
          c.fillRect(sin(i * 717) * w * 0.49, cos(i * 583) * h * 0.5, 1.4, 1.4);
        }
      }
      c.rotate(-0.34 + scale.current.x * 0.15);
      for (let i = 0; i < (hero ? 44 : 23); i++) {
        const v = (i / (hero ? 44 : 23)) * 2 * PI,
          count = hero ? 170 : 74;
        c.beginPath();
        for (let j = 0; j <= count; j++) {
          const u = (j / count) * PI * 2;
          const rad =
            r *
            (0.81 +
              0.105 * cos(3 * u + v + t * 0.45 * mag) +
              0.068 * sin(5 * u + 2 * v + t * 0.32 * mag));
          const x = rad * cos(u),
            z = rad * sin(u),
            p = v + t * 0.09 * mag + scale.current.y * 0.4;
          const y = z * cos(p) + 0.13 * r * sin(2 * u + v + t * 0.48);
          const a = x * cos(t * 0.07 * mag) + z * sin(p) * sin(t * 0.07 * mag);
          c.lineTo(a, y);
          if (j % 3 === 0) {
            c.fillStyle =
              i % 5
                ? `rgba(${color},${0.48 + 0.35 * sin(u + v)})`
                : "rgba(90,245,225,.7)";
            const d = (hero ? 1.5 : 1) * (1 + 0.6 * cos(u * 2 + v + t * mag));
            c.fillRect(a, y, d, d);
          }
        }
        c.strokeStyle = i % 5 ? `rgba(${color},.19)` : "rgba(90,245,225,.26)";
        c.lineWidth = 0.75;
        c.stroke();
      }
      for (let i = 0; i < 4; i++) {
        c.rotate(0.8);
        c.strokeStyle = `rgba(${color},.32)`;
        c.beginPath();
        c.ellipse(
          0,
          0,
          r * 1.36,
          r * (0.68 + sin(t * 0.2 + i) * 0.16),
          0,
          0,
          Math.PI * 2,
        );
        c.stroke();
        const u = t * 0.24 + i;
        c.beginPath();
        c.arc(
          cos(u) * r * 1.36,
          sin(u) * r * (0.68 + sin(t * 0.2 + i) * 0.16),
          hero ? 3 : 1.8,
          0,
          PI * 2,
        );
        c.fillStyle = i % 2 ? "#51e9d6" : "#b7aaff";
        c.fill();
      }
    },
    [state, hero],
  );
  const ref = useVisibleCanvas(draw);
  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      onPointerMove={(e) => {
        scale.current = {
          x: e.nativeEvent.offsetX / e.currentTarget.clientWidth - 0.5,
          y: e.nativeEvent.offsetY / e.currentTarget.clientHeight - 0.5,
        };
      }}
    />
  );
}
export default function Landing() {
  const { launch, signed, theme, toggle, auth, busy } = useOS();
  const [active, choose] = useState(0),
    [after, swap] = useState(true);
  return (
    <div className="landing">
      <header className="bound">
        <Logo />
        <nav>
          <a href="#dna">Career DNA</a>
          <a href="#inside">Workspace</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <div className="row">
          <button className="icon" aria-label="Toggle theme" onClick={toggle}>
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          {!signed && (
            <button className="ghost" onClick={() => auth("login")}>
              Sign in
            </button>
          )}
          <button className="solid" onClick={() => launch(false)}>
            Open workspace <ArrowUpRight />
          </button>
        </div>
      </header>
      <main className="bound">
        <div className="hero" id="dna">
          <div className="pitch">
            <div className="eyebrow">
              <i /> Career intelligence OS
            </div>
            <h1>
              Your career has a<br /> hidden architecture.
              <br />
              <em>Discover it.</em>
            </h1>
            <p>
              See how your skills, projects and experience fit together. Compare
              roles, refine your resume and practice your next interview with
              HEMIX AI.
            </p>
            <div className="row">
              <button
                disabled={busy}
                className="solid large"
                onClick={() => launch(false)}
              >
                {signed ? "Return to workspace" : "Launch workspace"}{" "}
                <ArrowRight />
              </button>
              {!signed && (
                <button
                  className="large"
                  disabled={busy}
                  onClick={() => launch(true)}
                >
                  <Play /> Explore demo
                </button>
              )}
            </div>
            <small>
              <ShieldCheck />{" "}
              {signed
                ? "Your workspace is ready."
                : "Start as a guest. External AI is off by default."}
            </small>
          </div>
          <div className="universe">
            <Core hero />
            {points.map(([name, _, Icon, x, y], i) => (
              <button
                key={name}
                aria-pressed={i === active}
                style={{ left: x + "%", top: y + "%" }}
                onClick={() => choose(i)}
              >
                <Icon />
                {name}
              </button>
            ))}
            <div className="focusnode">
              <code>CAREER DNA</code>
              <strong>{points[active][1]}</strong>
              <small>Sample profile</small>
            </div>
          </div>
        </div>
        <div className="between" id="inside">
          <div>
            <div className="eyebrow">Inside NEXHEM</div>
            <h2>From evidence to action</h2>
          </div>
          <code>Understand. Evolve. Outperform.</code>
        </div>
        <div className="showcase">
          <article>
            <div className="between">
              <FileScan />
              <small>Sample edit</small>
            </div>
            <h3>Resume Laboratory</h3>
            <div className="row">
              {["Original", "Revised"].map((s, i) => (
                <button
                  className={after === !!i ? "active" : ""}
                  key={s}
                  onClick={() => swap(!!i)}
                >
                  {s}
                </button>
              ))}
            </div>
            <p>
              {after
                ? "Built a Flask API serving 300 requests per minute."
                : "Was responsible for building an API using Flask that serves 300 requests each minute."}
            </p>
          </article>
          <article>
            <Activity />
            <h3>Job Intelligence</h3>
            <p>
              Compare requirements against specific resume lines. Try a new
              skill in a hypothetical scenario.
            </p>
            <div className="minichart">
              {[3, 6, 2, 7, 5, 9, 7, 10, 13, 10, 14, 17, 16, 20].map((v, i) => (
                <i key={i} style={{ height: v * 3 }} />
              ))}
            </div>
          </article>
          <article>
            <BrainCircuit />
            <h3>HEMIX AI</h3>
            <p>
              Practice a project deep dive with follow-up questions and review
              your answers.
            </p>
            <div className="wave">
              {Array.from({ length: 54 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      8 + 44 * Math.sin(i * 7) ** 2 * Math.cos(i * 0.2) ** 2,
                  }}
                />
              ))}
            </div>
          </article>
        </div>
        <div className="grid" id="privacy">
          <article>
            <h3>
              <GitFork /> How it works
            </h3>
            <p>
              Flask extracts your document and indexes evidence by section. A
              weighted rubric scores the text. React maps each skill back to its
              source.
            </p>
          </article>
          <article>
            <h3>
              <ShieldCheck /> Your data, your choice
            </h3>
            <p>
              Guest data expires after 24 hours. Enable external AI to send
              selected text to Gemini or Groq. Export or erase your workspace in
              Settings.
            </p>
          </article>
        </div>
        <footer className="between">
          <Logo />
          <span>Built by Nelli Hemanth</span>
          <div className="row">
            <a href="https://github.com/hemanthnelli1/resume-intelligence-platform">
              GitHub ↗
            </a>
            <a href="https://hemanthnelliportfolio.vercel.app/">Portfolio ↗</a>
          </div>
        </footer>
      </main>
    </div>
  );
}
