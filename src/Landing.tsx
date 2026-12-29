import { Spotlight } from "./vendor/.aceternity/spotlight";
import { BackgroundBeams } from "./vendor/.aceternity/background-beams";
import { HoverBorderGradient } from "./vendor/.aceternity/hover-border-gradient";
import { useReducedMotion, useInView } from "motion/react";
import { useRef } from "react";
import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  AudioLines,
  Sun,
  Moon,
  ChevronRight,
  Check,
  ArrowUpFromLine,
  ScanLine,
  FilePenLine,
  LockKeyhole,
  FileText,
  Scan,
  Sparkles,
} from "lucide-react";
import { useOS, Logo, Signature, api, sample, sampleJob, Ring } from "./core";
import Magnet from "./vendor/Magnet";

function Demonstration() {
  const [data, set] = useState<any>(),
    [tab, choose] = useState(0),
    [error, fail] = useState(false);
  function load() {
    fail(false);
    api("example", { body: sample, job: sampleJob })
      .then(set)
      .catch(() => fail(true));
  }
  useEffect(load, []);
  const field = useRef<HTMLDivElement>(null),
    visible = useInView(field),
    reduced = useReducedMotion();
  const result = data?.result,
    issue = result?.issues.find((x) => x.title === "Weak verb"),
    m = data?.match;
  return (
    <div className="demonstration" id="example" ref={field}>
      <div className="lightStage" aria-hidden="true">
        <Spotlight fill="#a03744" className="heroSpot" />
        {visible && !reduced && <BackgroundBeams className="heroBeams" />}
      </div>
      <svg className="field" viewBox="0 0 700 600" aria-hidden="true">
        <defs>
          <linearGradient id="tide">
            <stop stopColor="var(--cyan)" stopOpacity="0" />
            <stop offset=".35" stopColor="var(--aqua)" />
            <stop offset="1" stopColor="var(--cyan)" stopOpacity=".14" />
          </linearGradient>
        </defs>
        {Array.from({ length: 42 }, (_, i) => (
          <path
            key={i}
            stroke="url(#tide)"
            fill="none"
            strokeWidth=".8"
            d={`M-100 ${320 + i * 5} Q130 ${60 + i * 12} 310 ${288 + i * 4} T820 ${-120 + i * 14}`}
          />
        ))}
      </svg>
      <article className="folio">
        <div className="filebar">
          <FileText /> Alex Morgan <span>Sample</span>
        </div>
        <div className="folioText">
          <strong>Alex Morgan</strong>
          <p>Software engineer</p>
          <b>Experience</b>
          <div className={tab === 0 ? "lit" : ""}>
            Built a Flask API serving 300 requests per minute.
          </div>
          <div className={tab === 2 ? "lit warn" : ""}>
            Helped with various deployment tasks.
          </div>
          <b>Technical skills</b>
          <div className={tab === 1 ? "lit" : ""}>
            Python, JavaScript, SQL, PostgreSQL, Flask, Git, Docker, React,
            Linux
          </div>
          <b>Projects</b>
          <div className={tab === 3 ? "lit" : ""}>
            Atlas — Built a Python data pipeline for 12 teams using Docker.
          </div>
        </div>
        <div className="scanner" />
      </article>
      <div className="lens">
        <div className="between">
          <span>
            <Scan />
            Live sample
          </span>
          <i />
        </div>
        {data ? (
          <div key={tab} className="sampleResult">
            {tab === 0 ? (
              <>
                <Ring n={result.score} size={132} label="/ 100" />
                <strong>Estimated ATS score</strong>
                <small>
                  {data.skills.length} skills found ·{" "}
                  {
                    result.issues.filter((x) => x.severity !== "Strength")
                      .length
                  }{" "}
                  checks to review
                </small>
              </>
            ) : tab === 1 ? (
              <>
                <h3>{data.skills.length} skills detected</h3>
                <p>{data.skills.join(" · ")}</p>
                <small>Explicit resume mentions</small>
              </>
            ) : tab === 2 ? (
              <>
                <h3>{issue?.title || "Review wording"}</h3>
                <p>{issue?.why}</p>
                <small>{issue?.fix}</small>
              </>
            ) : (
              <>
                <Ring n={m.compatibility} size={122} label="%" />
                <strong>Job compatibility</strong>
                <small>Not found · {m.missing.join(", ")}</small>
              </>
            )}
          </div>
        ) : error ? (
          <button onClick={load}>Retry sample</button>
        ) : (
          <p className="skeleton">Reading sample…</p>
        )}
        <button className="stepper" onClick={() => choose((tab + 1) % 4)}>
          Next insight <ArrowRight />
        </button>
      </div>
      <div className="demoNav">
        {["Score", "Skills", "Improve", "Job match"].map((x, i) => (
          <button aria-pressed={tab === i} key={x} onClick={() => choose(i)}>
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}
export default function Landing() {
  const { theme, toggle, auth, launch, signed, busy, go } = useOS();
  return (
    <div className="front">
      <header className="frontNav">
        <Logo />
        <nav>
          <a href="#process">How it works</a>
          <a href="#example">Sample analysis</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <div className="row">
          <button className="icon" aria-label="Toggle theme" onClick={toggle}>
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          {signed ? (
            <button onClick={() => go(0)}>
              My workspace <ArrowUpRight />
            </button>
          ) : (
            <button className="outline" onClick={() => auth("login")}>
              Sign in <ArrowUpRight />
            </button>
          )}
        </div>
      </header>
      <main>
        <section className="intro">
          <div className="copy">
            <div className="kicker">
              <span />
              Resume intelligence
            </div>
            <h1>
              Your resume
              <br />
              deserves more
              <br />
              than{" "}
              <em>
                a score<span className="redPoint">.</span>
              </em>
            </h1>
            <p>
              Understand your resume, discover what’s missing, and build a
              stronger career with evidence-based feedback.
            </p>
            <div className="row actions">
              <Magnet padding={16} maxOffset={4} magnetStrength={12}>
                <button
                  disabled={busy}
                  className="solid"
                  onClick={() => launch(false, 1)}
                >
                  Analyze my resume <ArrowRight />
                </button>
              </Magnet>
              <HoverBorderGradient
                as="div"
                containerClassName="voiceLink"
                duration={2.2}
              >
                <button
                  disabled={busy}
                  className="quiet"
                  onClick={() => launch(false, 12)}
                >
                  <AudioLines /> Explore HEM AI
                </button>
              </HoverBorderGradient>
            </div>
            <small>
              <LockKeyhole />
              No sign-up required. External AI is off by default.
            </small>
          </div>
          <Demonstration />
        </section>
        <section className="walk" id="process">
          <div className="between">
            <div className="kicker">
              <span />
              How it works
            </div>
            <button
              className="link"
              disabled={busy}
              onClick={() => (signed ? go(0) : launch(true))}
            >
              {signed ? "Open your report" : "Explore full sample"}
              <ArrowUpRight />
            </button>
          </div>
          <div className="steps">
            {[
              [
                ArrowUpFromLine,
                "Upload",
                "Choose a PDF or DOCX, or paste your text. Add a job description if you have one.",
              ],
              [
                ScanLine,
                "Understand",
                "See the estimated ATS score, inspect exact lines, and separate missing evidence from missing skills.",
              ],
              [
                FilePenLine,
                "Improve",
                "Test an edit, compare the new score, then save a version or export a clean resume.",
              ],
            ].map(([Icon, title, body]: any, i) => (
              <article key={title}>
                <div>
                  <Icon />
                  <small>0{i + 1}</small>
                </div>
                <h2>{title}</h2>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="privacy" className="privacy">
          <div>
            <div className="kicker">
              <span />
              Your data
            </div>
            <h2>Stay in control.</h2>
          </div>
          <div>
            <p>
              We process documents on the server. Guest data expires after 24
              hours and is removed at sign-out or during cleanup. You can export
              or delete saved records in Settings.
            </p>
            <p>
              Scoring uses transparent rules. HEM AI only sends selected text
              and context to an external provider with your permission.
            </p>
            <button
              className="solid"
              disabled={busy}
              onClick={() => launch(false, 1)}
            >
              Analyze my resume
              <ArrowRight />
            </button>
          </div>
        </section>
      </main>
      <Signature />
    </div>
  );
}
