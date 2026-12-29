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
  ChartNoAxesCombined,
  Settings2,
  Wrench,
  X,
  Upload,
  Trash2,
  Check,
  ArrowRight,
} from "lucide-react";
export const pages = [
  "Overview",
  "Resume Laboratory",
  "Career DNA",
  "Job Intelligence",
  "Career Multiverse",
  "Project Proof",
  "Interview Arena",
  "Skill Evolution",
  "Resume Time Machine",
  "Reports",
  "Toolkit",
  "Settings",
];
export const icons = [
  LayoutDashboard,
  FilePenLine,
  Network,
  BriefcaseBusiness,
  Orbit,
  FolderGit2,
  AudioLines,
  Route,
  History,
  ChartNoAxesCombined,
  Wrench,
  Settings2,
];
export const sample = `Alex Morgan
Software engineer · Sample profile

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
export async function stream(
  path: string,
  body: any,
  onEvent: (e: any) => void,
  signal?: AbortSignal,
) {
  const reader = (await request(path, body, { signal }))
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
      <svg
        width="36"
        height="36"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M7 39V9L39 39V9M7 24H39"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <circle cx="7" cy="39" r="4.8" />
        <circle cx="39" cy="9" r="4.8" />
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
