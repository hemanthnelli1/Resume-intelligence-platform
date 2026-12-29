import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  LayoutDashboard,
  FilePenLine,
  Network,
  BriefcaseBusiness,
  Orbit,
  FolderGit2,
  AudioLines,
  Route,
  History,
  Settings2,
  Wrench,
  X,
  Upload,
  Trash2,
  Check,
  ArrowRight,
} from "lucide-react";
import { TextHoverEffect } from "./vendor/.aceternity/text-hover-effect";
import { FileSearch, CircleHelp, ArrowUp, ArrowUpRight } from "lucide-react";
export const pages = [
  "Overview",
  "Resume Analyzer",
  "Career Intelligence",
  "Job Match",
  "Role explorer",
  "Project Proof",
  "Interview practice",
  "Learning roadmap",
  "Analysis History",
  "Resume Studio",
  "Career toolkit",
  "Settings",
  "HEM AI",
  "Help and Feedback",
];
export const navigation = [0, 1, 3, 9, 2, 12, 8, 11, 13];
export const careerPages = [2, 4, 7, 6, 5, 10];
export const icons = [
  LayoutDashboard,
  FileSearch,
  Network,
  BriefcaseBusiness,
  Orbit,
  FolderGit2,
  AudioLines,
  Route,
  History,
  FilePenLine,
  Wrench,
  Settings2,
  AudioLines,
  CircleHelp,
];
export const hints = [
  "View your score and priorities",
  "Upload a resume or paste text",
  "Explore your skills and career options",
  "Compare a role with resume evidence",
  "Explore requirements",
  "Inspect public work",
  "Practice questions",
  "Plan next steps",
  "Compare, restore or delete versions",
  "Edit and simulate improvements",
  "Track opportunities",
  "Manage privacy and preferences",
  "Talk to your career assistant",
  "Find answers or share feedback",
];
export const sample = `Alex Morgan
Software engineer · alex@example.invalid

SUMMARY
Backend developer building data tools with Python and SQL.

SKILLS
Python, JavaScript, SQL, PostgreSQL, Flask, Git, Docker, React, Linux

EXPERIENCE
Software Engineer · Example Studio
• Built a Flask API serving 300 requests per minute.
• Reduced PostgreSQL query latency by 24% using targeted indexes.
• Helped with various deployment tasks.

PROJECTS
• Atlas — Built a Python data pipeline for 12 teams using Docker.
• Pulse — Created a React dashboard to visualize service health.

EDUCATION
BSc Computer Science · Example University

CERTIFICATIONS
Linux fundamentals`;
export const sampleJob = `Required skills
Python, Flask, SQL, Docker, Redis
Responsibilities
Build data services for a hybrid engineering team.
Preferred
AWS and Kubernetes.`;
let csrf = "";
export async function request(
  path: string,
  payload?: any,
  opts: RequestInit = {},
) {
  const form = payload instanceof FormData;
  const res = await fetch("/api/" + path, {
    method: payload === undefined ? "GET" : "POST",
    body:
      payload === undefined
        ? undefined
        : form
          ? payload
          : JSON.stringify(payload),
    signal: AbortSignal.timeout(100000),
    ...opts,
    headers: {
      "X-CSRF": csrf,
      ...(form ? {} : { "Content-Type": "application/json" }),
      ...opts.headers,
    },
  });
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => ({}))).error ||
        "Unable to reach the workspace.",
    );
  return res;
}
export async function api(path: string, payload?: any, opts?: RequestInit) {
  const r = await (await request(path, payload, opts)).json();
  if (r.csrf) csrf = r.csrf;
  return r;
}
// Fetch does not expose upload byte counts. XHR supplies real upload progress
// and responseText lets us consume the same incremental Flask SSE contract.
export function uploadResume(
  body: FormData,
  signal: AbortSignal,
  progress: (sent: number, total: number) => void,
  onEvent: (e: any) => void,
) {
  return new Promise<number>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let offset = 0,
      version = 0;
    const cancel = () => xhr.abort();
    xhr.open("POST", "/api/analyze");
    xhr.timeout = 120000;
    xhr.setRequestHeader("X-CSRF", csrf);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(e.loaded, e.total);
    };
    const consume = () => {
      if (xhr.status !== 200) return;
      const text = xhr.responseText;
      let end = text.indexOf("\n\n", offset);
      while (end >= 0) {
        try {
          const event = JSON.parse(text.slice(offset + 6, end));
          offset = end + 2;
          if (event.error) {
            reject(Error(event.error));
            xhr.abort();
            return;
          }
          if (event.version) version = event.version;
          onEvent(event);
        } catch {
          reject(Error("Unexpected server response. Please retry."));
          xhr.abort();
          return;
        }
        end = text.indexOf("\n\n", offset);
      }
    };
    xhr.onprogress = consume;
    xhr.onload = () => {
      consume();
      if (version) return resolve(version);
      let message = "Analysis did not finish. Retry or check your connection.";
      try {
        message = JSON.parse(xhr.responseText).error || message;
      } catch {}
      reject(Error(message));
    };
    xhr.onerror = () =>
      reject(Error("Connection lost. Check your network and retry."));
    xhr.ontimeout = () =>
      reject(Error("Analysis timed out. Retry with a smaller document."));
    xhr.onabort = () => reject(new DOMException("Stopped", "AbortError"));
    xhr.onloadend = () => signal.removeEventListener("abort", cancel);
    signal.addEventListener("abort", cancel, { once: true });
    xhr.send(body);
  });
}
export async function stream(
  path: string,
  body: any,
  onEvent: (e: any) => void,
  signal?: AbortSignal,
) {
  const reader = (
    await request(path, body, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(120000)])
        : AbortSignal.timeout(120000),
    })
  )
    .body!.pipeThrough(new TextDecoderStream())
    .getReader();
  let buffer = "",
    done = false;
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    buffer += r.value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop()!;
    for (const item of parts) {
      const e = JSON.parse(item.slice(6));
      if (e.error) throw Error(e.error);
      onEvent(e);
      if (e.version || e.done) done = true;
    }
  }
  if (!done) throw Error("The connection ended early. Retry.");
}
export function save(name: string, body: string | Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    typeof body === "string" ? new Blob([body], { type: "text/plain" }) : body,
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const C = createContext<any>(null);
export function useOS() {
  return useContext(C);
}
export const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const percent = (v?: number | null) => (v == null ? "—" : v + "%");
export function Logo() {
  return (
    <span className="logo">
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <path fill="currentColor" d="M3 35V5h7l20 21V5h7v30h-7L10 14v21z" />
        <path fill="var(--cyan)" d="M14 5h10v10zM16 25l10 10H16z" />
      </svg>
      <b>NEXHEM</b>
    </span>
  );
}
export function Panel({
  title,
  action,
  children,
  cls = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"panel " + cls}>
      {(title || action) && (
        <div className="between paneltitle">
          <h3>{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Dialog({ close, title, children, cls = "" }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      className={cls}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogbody">
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close} className="icon">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Tags({
  items = [],
  tone = "",
}: {
  items?: string[];
  tone?: string;
}) {
  return (
    <div className={"tags " + tone}>
      {items.map((s, i) => (
        <span key={i}>{s}</span>
      ))}
      {!items.length && <small>None detected</small>}
    </div>
  );
}
export function Bar({ label, n, info = "", tone = "" }) {
  return (
    <div className="bar" title={info}>
      <div className="between">
        <span>{label}</span>
        <code>{percent(n)}</code>
      </div>
      <div>
        <i className={tone} style={{ width: percent(n || 0) }} />
      </div>
      {info && <small>{info}</small>}
    </div>
  );
}
export function Ring({ n, size = 126, label = "" }) {
  return (
    <div className="ring" style={{ width: size, height: size }} title={label}>
      <svg viewBox="0 0 110 110">
        <circle cx="55" cy="55" r="49" />
        <circle
          className="arc"
          cx="55"
          cy="55"
          r="49"
          pathLength="100"
          strokeDasharray={`${n ?? 0} 100`}
        />
      </svg>
      <strong>
        {n ?? "—"}
        <small>{label}</small>
      </strong>
    </div>
  );
}
export function Go({
  p,
  children = null,
}: {
  p: number;
  children?: ReactNode;
}) {
  const { go } = useOS();
  return (
    <button className="link" onClick={() => go(p)}>
      {children || pages[p]}
      <ArrowRight />
    </button>
  );
}
export function Empty({
  p = 1,
  text = "Analyze a resume to see your profile.",
  children = null,
}: {
  p?: number;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Orbit />
      <h3>{text}</h3>
      {children || <Go p={p} />}
    </div>
  );
}
export function Remove({ kind, id, label = "Delete" }) {
  const { reload, run } = useOS();
  return (
    <button
      className="icon danger"
      aria-label={label}
      title={label}
      onClick={() => {
        if (confirm(label + "? This cannot be undone."))
          run(async () => {
            await api("remove/" + kind + "/" + id, {}, { method: "DELETE" });
            await reload(
              kind === "versions" || kind === "documents" ? 0 : undefined,
            );
          });
      }}
    >
      <Trash2 />
    </button>
  );
}
export function FileInput({ file, setFile }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        hidden
        type="file"
        accept=".pdf,.txt,.docx"
        aria-label="Choose file"
        onChange={(e) => setFile(e.target.files?.[0])}
      />
      <button
        type="button"
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          setFile(e.dataTransfer.files[0]);
        }}
        onClick={() => ref.current?.click()}
      >
        {file ? <Check /> : <Upload />}
        <strong>{file?.name || "Drop a file or browse"}</strong>
        <small>PDF, DOCX or TXT · 5 MB max</small>
      </button>
      {file && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setFile(null);
            ref.current!.value = "";
          }}
        >
          Remove file
        </button>
      )}
    </>
  );
}
export function Voice({ onText, onState = (_s: string) => {} }) {
  const Speech =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  const [on, set] = useState(false),
    rec = useRef<any>(null);
  const { notify } = useOS();
  useEffect(
    () => () => {
      rec.current?.abort();
    },
    [],
  );
  if (!Speech) return null;
  return (
    <button
      type="button"
      className={on ? "active" : ""}
      title="Browser dictation may use an external speech service"
      onClick={() => {
        if (on) return rec.current.stop();
        const r = (rec.current = new Speech());
        r.onresult = (e) => onText(e.results[0][0].transcript);
        r.onend = () => {
          set(false);
          onState("idle");
        };
        r.onerror = () => notify("Microphone or speech service unavailable.");
        r.start();
        set(true);
        onState("listening");
      }}
    >
      <AudioLines />
      {on ? "Stop mic" : "Dictate"}
    </button>
  );
}
export function speak(text: string) {
  if (window.speechSynthesis) {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}
export function useVisibleCanvas(
  draw: (
    ctx: CanvasRenderingContext2D,
    t: number,
    w: number,
    h: number,
  ) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext("2d")!;
    let id = 0,
      visible = true,
      last = 0;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function frame(t = 0) {
      cancelAnimationFrame(id);
      if (document.hidden || !visible) return;
      if (!t || t - last > 32) {
        last = t;
        const w = el.clientWidth,
          h = el.clientHeight,
          d = Math.min(2, devicePixelRatio);
        if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
          el.width = w * d;
          el.height = h * d;
        }
        ctx.setTransform(d, 0, 0, d, 0, 0);
        ctx.clearRect(0, 0, w, h);
        draw(ctx, motion.matches ? 0 : t / 1000, w, h);
      }
      if (!motion.matches) id = requestAnimationFrame(frame);
    }
    const obs = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      frame();
    });
    const resize = new ResizeObserver(() => frame());
    frame();
    obs.observe(el);
    resize.observe(el);
    const restart = () => frame();
    document.addEventListener("visibilitychange", restart);
    motion.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      obs.disconnect();
      document.removeEventListener("visibilitychange", restart);
      motion.removeEventListener("change", restart);
    };
  }, [draw]);
  return ref;
}

export function Tabs({ items, value, onChange, label = "Sections" }) {
  return (
    <div className="switches" role="group" aria-label={label}>
      {items.map((item, i) => (
        <button
          type="button"
          key={item}
          aria-pressed={value === i}
          onClick={() => onChange(i)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function Signature() {
  return (
    <footer className="signature">
      <div className="credit">
        <span>
          <svg aria-hidden="true" viewBox="0 0 44 32">
            <path d="M4 27 13 5m5 22L27 5M12 16h12m-1 11 9-22 1 22L42 5" />
          </svg>
          Designed &amp; built by
        </span>
        <div className="creditRule" aria-hidden="true" />
        <button
          aria-label="Back to top"
          title="Back to top"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
            })
          }
        >
          <ArrowUp />
        </button>
      </div>
      <div className="creator">
        <strong>HEMANTH NELLI.</strong>
        <div aria-hidden="true" className="creatorArt">
          <TextHoverEffect text="HEMANTH NELLI" duration={0.16} />
        </div>
        <i aria-hidden="true" />
      </div>
      <div className="creatorLinks">
        <nav aria-label="Creator links">
          {[
            ["GitHub", "https://github.com/hemanthnelli1"],
            ["LinkedIn", "https://linkedin.com/in/hemanthnelli"],
            ["Portfolio", "https://hemanthnelliportfolio.vercel.app/"],
          ].map(([title, url]) => (
            <a href={url} target="_blank" key={url} rel="noreferrer">
              {title} <ArrowUpRight />
            </a>
          ))}
        </nav>
        <div className="creatorBars" aria-hidden="true" />
      </div>
    </footer>
  );
}
