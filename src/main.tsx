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
  Dialog,
  sample,
  sampleJob,
  stream,
} from "./core";
import Landing, { Core } from "./Landing";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./styles.css";
const Overview = lazy(() => import("./Overview")),
  Lab = lazy(() => import("./Lab")),
  DNA = lazy(() => import("./DNA")),
  Career = lazy(() => import("./Career")),
  Practice = lazy(() => import("./Practice")),
  Settings = lazy(() => import("./Settings")),
  Assistant = lazy(() => import("./Assistant"));
const routes = [
  Overview,
  Lab,
  DNA,
  Career,
  Career,
  Career,
  Practice,
  Career,
  Lab,
  Overview,
  Practice,
  Settings,
];
const pageIndex = () =>
  pages.findIndex(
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
    [upload, setUpload] = useState(false);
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
    if (p !== 1) setUpload(false);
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
  async function launch(demo: boolean) {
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
      go(0);
    });
  }
  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    if (s) run(() => api("profile", { theme: next }));
  }
  function ask(q = "") {
    setPrompt(q);
    open("ai");
  }
  function palette() {
    search("");
    open("search");
  }
  function startUpload() {
    go(1);
    setUpload(true);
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
      if (b.signed) await reload();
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
  const job = s?.jobs.find((j) => j.id === s.preferences.job) || s?.jobs[0];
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
    issues,
    upload,
    setUpload,
    startUpload,
    open,
    prompt,
  };
  const suggestions = [
    ...pages.map((name, i) => ({ name, action: () => go(i) })),
    { name: "Ask HEMIX AI", action: () => ask() },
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
        go(1);
        sessionStorage.find = name;
      },
    })),
  ]
    .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 35);
  return (
    <C.Provider value={ctx}>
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
              {pages.map((label, i) => {
                const Icon = icons[i];
                return (
                  <div key={i}>
                    {[0, 6, 9].includes(i) && (
                      <small>
                        {i === 0
                          ? "Workspace"
                          : i === 6
                            ? "Development"
                            : "Resources"}
                      </small>
                    )}
                    <button
                      title={label}
                      aria-current={page === i ? "page" : undefined}
                      onClick={() => go(i)}
                      className={page === i ? "active" : ""}
                    >
                      <Icon />
                      <span>{label}</span>
                    </button>
                  </div>
                );
              })}
            </nav>
            <button
              className="hemix"
              onClick={() => ask()}
              title="Ask HEMIX AI"
            >
              <Core />
              <span>HEMIX AI</span>
              <AudioLines />
            </button>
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
            <main className="content" key={page}>
              {temporaryStorage && (
                <p className="storage-notice" role="status">
                  Temporary storage · A server restart can erase this workspace.{" "}
                  <button className="link" onClick={() => go(11)}>
                    Export in Settings
                  </button>
                </p>
              )}
              <div className="between heading">
                <div>
                  <div className="eyebrow">
                    {s.email
                      ? "Personal workspace"
                      : v?.name.startsWith("Sample ·")
                        ? "Guest · Sample data"
                        : "Guest · Temporary data"}
                  </div>
                  <h1>{pages[page]}</h1>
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
                    Ask HEMIX
                  </button>
                </div>
              </div>
              <Suspense fallback={<Loader />}>
                <Component key={v?.id || 0} />
              </Suspense>
            </main>
          </div>
        </div>
      )}
      {busy && (
        <div className="loading" role="progressbar" aria-label="Working" />
      )}
      {modal && modal !== "ai" && (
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
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") suggestions[0]?.action();
                }}
              />
              {suggestions.map((x, i) => (
                <button key={i} className="list" onClick={x.action}>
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
                <button key={i} className="list" onClick={() => go(1)}>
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
      {modal === "ai" && (
        <Suspense fallback={<Loader />}>
          <Assistant />
        </Suspense>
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
