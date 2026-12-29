import { createRoot } from "react-dom/client";
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import {
  Bell,
  ChevronRight,
  ChevronsUpDown,
  Command,
  Menu,
  Moon,
  PanelLeft,
  Search,
  Sun,
  X,
  LogOut,
  AudioLines,
  Upload,
} from "lucide-react";
import {
  C,
  Logo,
  api,
  pages,
  icons,
  Signature,
  navigation,
  hints,
  careerPages,
  Tabs,
  Dialog,
  sample,
  sampleJob,
  stream,
} from "./core";
import Landing from "./Landing";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./styles.css";
import "./design.css";
import "./refine.css";
const Overview = lazy(() => import("./Overview")),
  Lab = lazy(() => import("./Lab")),
  DNA = lazy(() => import("./DNA")),
  Analyzer = lazy(() => import("./Analyzer")),
  Help = lazy(() => import("./Help")),
  Career = lazy(() => import("./Career")),
  Practice = lazy(() => import("./Practice")),
  Settings = lazy(() => import("./Settings")),
  Assistant = lazy(() => import("./Assistant"));
const routes = [
  Overview,
  Analyzer,
  DNA,
  Career,
  Career,
  Career,
  Practice,
  Career,
  Lab,
  Lab,
  Practice,
  Settings,
  Assistant,
  Help,
];
const legacy = [
  "overview",
  "resume-laboratory",
  "career-dna",
  "job-intelligence",
  "career-multiverse",
  "project-proof",
  "interview-arena",
  "skill-evolution",
  "resume-time-machine",
  "reports",
  "toolkit",
  "settings",
];
const pageIndex = () =>
  location.hash === "#reports"
    ? 0
    : legacy.includes(location.hash.slice(1))
      ? legacy.indexOf(location.hash.slice(1))
      : pages.findIndex(
          (p) => "#" + p.toLowerCase().replaceAll(" ", "-") === location.hash,
        );
function App() {
  const [ready, setReady] = useState(false),
    [temporaryStorage, setTemporaryStorage] = useState(false),
    [signed, setSigned] = useState(false),
    [s, setState] = useState<any>(null),
    [page, select] = useState(pageIndex),
    [theme, setTheme] = useState(
      localStorage.theme === "light" ? "light" : "dark",
    );
  const [modal, open] = useState(""),
    [query, search] = useState(""),
    [collapsed, collapse] = useState(localStorage.collapsed === "1"),
    [mobile, show] = useState(false),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [prompt, setPrompt] = useState(""),
    [reportTab, setReportTab] = useState(0),
    [selectedRole, setSelectedRole] = useState(""),
    [focusLine, setFocusLine] = useState(-1),
    [selection, setSelection] = useState(0);
  const revision = useRef(0),
    timer = useRef<number>(0),
    generation = useRef(0);
  function notify(t: string) {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = window.setTimeout(() => setToast(""), 5500);
  }
  async function run(fn: () => any) {
    setBusy(true);
    setError("");
    try {
      return await fn();
    } catch (e: any) {
      if (e.name !== "AbortError") {
        setError(e.message);
        notify(e.message);
      }
    } finally {
      setBusy(false);
    }
  }
  async function reload(id = revision.current) {
    const n = ++generation.current;
    const next = await api("state" + (id ? "?version=" + id : ""));
    if (n !== generation.current) return;
    revision.current = next.active?.id || 0;
    setState(next);
    setTheme(next.preferences.theme);
  }
  function go(p: number) {
    if (p === 0) {
      setReportTab(0);
      setFocusLine(-1);
    }
    if (p !== 9 && p !== 0) setFocusLine(-1);
    if (p !== 12) setPrompt("");
    if (p !== 4) setSelectedRole("");
    open("");
    show(false);
    setError("");
    select(p);
    location.hash = p < 0 ? "" : pages[p].toLowerCase().replaceAll(" ", "-");
    window.scrollTo(0, 0);
  }
  function auth(m: string) {
    setError("");
    open(m);
  }
  async function login(action: string, d: any) {
    await api("auth/" + action, { ...d, theme });
    setSigned(true);
    await reload(0);
    go(0);
  }
  async function launch(demo = false, destination = 1) {
    run(async () => {
      if (!signed) {
        await api("auth/guest", { theme });
        setSigned(true);
        if (demo) {
          const body = new FormData();
          body.set("body", sample);
          body.set("name", "Sample · Alex Morgan");
          await stream("analyze", body, () => {});
          const form = new FormData();
          form.set("body", sampleJob);
          form.set("name", "Sample · Backend Engineer");
          await api("jobs", form);
        }
      }
      await reload();
      go(demo ? 0 : destination);
    });
  }
  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    if (s) run(() => api("profile", { theme: next }));
  }
  function ask(q = "") {
    setPrompt(q);
    go(12);
  }
  function palette() {
    setSelection(0);
    search("");
    open("search");
  }
  function startUpload() {
    go(1);
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    run(async () => {
      const b = await api("bootstrap");
      setTemporaryStorage(!!b.temporaryStorage);
      setSigned(b.signed);
      if (!b.signed && pageIndex() === 12) {
        await api("auth/guest", { theme });
        setSigned(true);
        await reload(0);
      } else if (b.signed) await reload();
      setReady(true);
    });
    function hash() {
      select(pageIndex());
      open("");
      show(false);
    }
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        revision.current >= 0
      ) {
        e.preventDefault();
        if (pageIndex() >= 0) palette();
      }
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("hashchange", hash);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const job = s?.jobs.find((j) => j.id === s.preferences.job);
  const v = s?.active;
  const inApp = s && page >= 0,
    Component = routes[page];
  const issues = v?.data.issues.filter((x) => x.severity !== "Strength") || [];
  const ctx = {
    s,
    v,
    job,
    page,
    go,
    run,
    notify,
    reload,
    theme,
    toggle,
    launch,
    auth,
    signed,
    temporaryStorage,
    busy,
    ask,
    selectedRole,
    exploreRole: (role: string) => {
      setSelectedRole(role);
      go(4);
    },
    issues,
    reportTab,
    setReportTab,
    focusLine,
    setFocusLine,
    inspect: (line = -1) => {
      go(0);
      setFocusLine(line);
      setReportTab(3);
    },
    editLine: (line = -1) => {
      setFocusLine(line);
      go(9);
    },
    startUpload,
    open,
    prompt,
  };
  const suggestions = [
    ...pages.map((name, i) => ({ name, action: () => go(i) })),
    { name: "Ask HEM AI", action: () => ask() },
    { name: "Upload resume", action: startUpload },
    {
      name: "Toggle theme",
      action: () => {
        toggle();
        open("");
      },
    },
    ...(v?.body.split("\n").filter(Boolean) || []).map((name: string) => ({
      name,
      action: () => {
        ctx.inspect(v.body.split("\n").indexOf(name));
      },
    })),
  ]
    .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 35);
  return (
    <C.Provider value={ctx}>
      <div className="ambient" aria-hidden="true" />
      {!ready ? (
        error ? (
          <div className="empty">
            {error}
            <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : (
          <Loader />
        )
      ) : !inApp ? (
        <Landing />
      ) : (
        <div
          className={`shell ${collapsed ? "collapsed" : ""} ${mobile ? "mobile" : ""}`}
        >
          {mobile && (
            <button
              className="shade"
              aria-label="Dismiss menu"
              onClick={() => show(false)}
            />
          )}
          <aside>
            <div className="between">
              <button
                className="brand"
                aria-label="NEXHEM home"
                onClick={() => go(-1)}
              >
                <Logo />
              </button>
              <button
                aria-label="Collapse sidebar"
                className="icon fold"
                onClick={() => {
                  collapse(!collapsed);
                  localStorage.collapsed = collapsed ? "0" : "1";
                }}
              >
                <PanelLeft />
              </button>
            </div>
            <button
              className="workspace"
              onClick={() => open("versions")}
              title="Switch resume version"
            >
              <span className="avatar">{s.profile.name[0]}</span>
              <span>
                {s.email ? s.profile.name : "Guest workspace"}
                <small>{v?.name || "No resume"}</small>
              </span>
              <ChevronsUpDown />
            </button>
            <nav>
              {navigation.map((i) => {
                const label = pages[i];
                const active =
                  page === i || (i === 2 && careerPages.includes(page));
                const Icon = icons[i];
                return (
                  <div key={i}>
                    {(i === 0 || i === 8) && (
                      <small>{i === 0 ? "Workspace" : "Resources"}</small>
                    )}
                    <button
                      title={hints[i]}
                      aria-label={label}
                      aria-current={active ? "page" : undefined}
                      onClick={() => go(i)}
                      className={
                        (active ? "active" : "") + (i === 12 ? " hemNav" : "")
                      }
                    >
                      <Icon />
                      <span>{label}</span>
                    </button>
                  </div>
                );
              })}
            </nav>
            {page !== 1 && (
              <button
                className="asideUpload solid"
                title="Analyze my resume"
                onClick={startUpload}
              >
                <Upload />
                <span>Analyze my resume</span>
              </button>
            )}
          </aside>
          <div className="stage">
            <header className="top">
              <button
                className="icon menu"
                aria-label="Menu"
                onClick={() => show(true)}
              >
                <Menu />
              </button>
              <button
                className="icon unfold"
                aria-label="Expand sidebar"
                onClick={() => {
                  collapse(false);
                  localStorage.collapsed = "0";
                }}
              >
                <PanelLeft />
              </button>
              <div className="crumb">
                <button onClick={() => go(0)}>Workspace</button>
                <ChevronRight />
                {pages[page]}
              </div>
              <button
                className="search"
                aria-label="Search workspace"
                onClick={palette}
              >
                <Search />
                <span>Search workspace</span>
                <kbd>
                  <Command /> K
                </kbd>
              </button>
              <button className="status" onClick={() => go(11)}>
                <i
                  className={
                    s.preferences.external && s.ai.state === "Connected"
                      ? "live"
                      : ""
                  }
                />
                {s.preferences.external ? s.ai.state : "Local mode"}
              </button>
              <button
                className="icon"
                aria-label="Toggle theme"
                onClick={toggle}
              >
                {theme === "dark" ? <Sun /> : <Moon />}
              </button>
              <button
                aria-label="Notifications"
                className={"icon " + (issues.length ? "alerts" : "")}
                onClick={() => open("notifications")}
              >
                <Bell />
              </button>
              <button
                aria-label="Profile"
                className="avatar"
                onClick={() => open("profile")}
              >
                {s.profile.name[0]}
              </button>
            </header>
            <main className={"content route" + page} key={page}>
              {temporaryStorage && (
                <p className="storage-notice" role="status">
                  Temporary storage · A server restart can erase this workspace.{" "}
                  <button className="link" onClick={() => go(11)}>
                    Export in Settings
                  </button>
                </p>
              )}
              {page !== 1 && page !== 12 && (
                <div className="between heading">
                  <div>
                    <div className="eyebrow">
                      {s.email
                        ? "Personal workspace"
                        : v?.name.startsWith("Sample ·")
                          ? "Guest · Sample data"
                          : "Guest · Temporary data"}
                    </div>
                    <h1>
                      {careerPages.includes(page)
                        ? "Career Intelligence"
                        : pages[page]}
                    </h1>
                  </div>
                  <div className="row">
                    {page !== 1 && (
                      <button onClick={startUpload}>
                        <Upload />
                        Upload resume
                      </button>
                    )}
                    <button className="solid" onClick={() => ask()}>
                      <AudioLines />
                      Ask HEM AI
                    </button>
                  </div>
                </div>
              )}
              {careerPages.includes(page) && (
                <Tabs
                  items={[
                    "Skill map",
                    "Roles",
                    "Roadmap",
                    "Interviews",
                    "Project Proof",
                    "Toolkit",
                  ]}
                  value={careerPages.indexOf(page)}
                  onChange={(i) => go(careerPages[i])}
                />
              )}
              {error && (
                <p className="failure" role="alert">
                  {error} <button onClick={() => setError("")}>Dismiss</button>
                </p>
              )}
              <Suspense fallback={<Loader />}>
                <Component key={v?.id || 0} />
              </Suspense>
            </main>
            <Signature />
          </div>
        </div>
      )}
      {busy && (
        <div className="loading" role="progressbar" aria-label="Working" />
      )}
      {modal && (
        <Dialog
          title={
            (
              {
                search: "Command palette",
                login: "Sign in",
                register: "Create account",
                profile: "Your profile",
                notifications: "Review queue",
                versions: "Workspace versions",
              } as any
            )[modal]
          }
          close={() => open("")}
        >
          {["login", "register"].includes(modal) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                run(() => login(modal, values));
              }}
            >
              {modal === "register" && (
                <>
                  {temporaryStorage && (
                    <p className="storage-notice">
                      Accounts and saved data on this server can be erased on
                      restart. Export a copy before leaving.
                    </p>
                  )}
                  <label>
                    Display name
                    <input name="name" required maxLength={80} />
                  </label>
                </>
              )}
              <label>
                Email
                <input name="email" type="email" required />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete={
                    modal === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button disabled={busy} className="solid">
                {modal === "login" ? "Sign in" : "Create account"}
              </button>
              <button
                className="link"
                type="button"
                onClick={() => auth(modal === "login" ? "register" : "login")}
              >
                {modal === "login"
                  ? "Create account"
                  : "Already registered? Sign in"}
              </button>
            </form>
          )}
          {modal === "search" && (
            <>
              <input
                aria-label="Search"
                autoFocus
                placeholder="Search pages, actions and resume lines"
                value={query}
                onChange={(e) => {
                  setSelection(0);
                  search(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    const n =
                      (selection +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        suggestions.length) %
                      Math.max(suggestions.length, 1);
                    setSelection(n);
                    document
                      .getElementById("cmd" + n)
                      ?.scrollIntoView({ block: "nearest" });
                  }
                  if (e.key === "Enter") suggestions[selection]?.action();
                }}
              />
              {suggestions.map((x, i) => (
                <button
                  key={i}
                  id={"cmd" + i}
                  className={"list " + (selection === i ? "active" : "")}
                  onClick={x.action}
                >
                  {x.name}
                  <ChevronRight />
                </button>
              ))}
              {!suggestions.length && <p>No matches</p>}
            </>
          )}
          {modal === "profile" && (
            <>
              <p>
                {s.profile.name} ·{" "}
                {s.email || "Guest data expires after 24 hours or on sign out."}
              </p>
              <button onClick={() => go(11)}>Profile and privacy</button>
              <button
                onClick={() => {
                  if (s.email || confirm("End and erase this guest workspace?"))
                    run(async () => {
                      await api("logout", {});
                      location.replace("/");
                    });
                }}
              >
                <LogOut />
                Sign out
              </button>
            </>
          )}
          {modal === "notifications" &&
            (issues.length ? (
              issues.slice(0, 15).map((x, i) => (
                <button
                  key={i}
                  className="list"
                  onClick={() => ctx.inspect(x.line)}
                >
                  {x.title} {x.line >= 0 ? " · L" + (x.line + 1) : ""}
                  <ChevronRight />
                </button>
              ))
            ) : (
              <p>No pending suggestions.</p>
            ))}
          {modal === "versions" && (
            <>
              {s.versions.map((x) => (
                <button
                  key={x.id}
                  className={v.id === x.id ? "active" : ""}
                  onClick={() =>
                    run(async () => {
                      await reload(x.id);
                      open("");
                    })
                  }
                >
                  {x.name} · {x.score}/100
                </button>
              ))}
              <button onClick={startUpload}>Upload a new version</button>
            </>
          )}
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button
            aria-label="Dismiss"
            className="icon"
            onClick={() => setToast("")}
          >
            <X />
          </button>
        </div>
      )}
    </C.Provider>
  );
}
function Loader() {
  return (
    <div className="skeleton" role="status">
      Loading workspace…
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
