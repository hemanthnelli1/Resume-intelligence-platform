import { useRef, useEffect, useState } from "react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import { Send, Square, Copy, Volume2, RefreshCw } from "lucide-react";
import { Core } from "./Landing";
import { useOS, stream, pages, Voice, speak, Dialog, Remove, Go } from "./core";
const tools = {
  general: "Ask anything",
  resume: "Explain scores",
  skill: "Find skill gaps",
  jobs: "Compare jobs",
  projects: "Review projects",
  question: "Ask an interview question",
  answer: "Review answer",
  roadmap: "Plan learning",
  versions: "Compare versions",
  rewrite: "Revise wording",
};
export default function Assistant() {
  const { open, prompt, s, v, job, page, go, notify, reload, run } = useOS();
  const [tool, choose] = useState(
    prompt.startsWith("Review this answer")
      ? "answer"
      : prompt.startsWith("Compare my saved")
        ? "jobs"
        : [
            "resume",
            "rewrite",
            "skill",
            "jobs",
            "skill",
            "projects",
            "question",
            "roadmap",
            "versions",
            "resume",
            "general",
            "general",
          ][page],
  );
  const [q, ask] = useState(prompt),
    [context, toggle] = useState(false),
    [state, set] = useState("idle"),
    [reply, output] = useState(""),
    [message, error] = useState(""),
    [last, remember] = useState("");
  const ref = useRef<AbortController | null>(null),
    end = useRef<HTMLDivElement>(null);
  const enabled = s.preferences.external;
  const working = ["processing", "responding"].includes(state);
  useEffect(
    () => () => {
      ref.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [reply, s.messages.length]);
  async function send(question: string) {
    if (!question.trim()) return;
    remember(question);
    error("");
    output("");
    set("processing");
    ask("");
    try {
      ref.current = new AbortController();
      await stream(
        "ai",
        {
          question,
          page: pages[page],
          tool,
          version: v?.id,
          job: job?.id,
          context,
          save: true,
        },
        (e) => {
          if (e.token) {
            set("responding");
            output((r) => r + e.token);
          }
        },
        ref.current.signal,
      );
      await reload();
      output("");
      set("completed");
    } catch (e: any) {
      set(e.name === "AbortError" ? "idle" : "error");
      error(e.name === "AbortError" ? "Generation stopped." : e.message);
      ask(question);
    }
  }
  const mode = !enabled || s.ai.provider === "None" ? "offline" : state;
  return (
    <Dialog cls="assistant" title="HEMIX AI" close={() => open("")}>
      <div className="neural">
        <Core state={mode} />
        <div>
          <div className="eyebrow">{mode}</div>
          <b>{pages[page]}</b>
          <small>
            {v?.name || "No resume"} · {job?.name || "No job"}
          </small>
        </div>
      </div>
      <div className="row">
        <Go p={1}>Resume</Go>
        <Go p={3}>Jobs</Go>
        <Go p={6}>Practice</Go>
        <Go p={7}>Learning</Go>
      </div>
      <div className="conversation" aria-live="polite">
        {!s.messages.length && (
          <p>
            {enabled
              ? "Select a tool or ask about this workspace."
              : "External AI is off. Local scoring and practice are available."}
          </p>
        )}
        {s.messages.map((x) => (
          <article key={x.id}>
            <blockquote>{x.question}</blockquote>
            <Markdown
              skipHtml
              disallowedElements={["img", "a"]}
              unwrapDisallowed
              rehypePlugins={[highlight]}
            >
              {x.answer}
            </Markdown>
            <small>
              AI · {x.data.sources.join(" · ") || "No profile context"}
            </small>
            <div className="row">
              <button
                aria-label="Copy answer"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(x.answer);
                    notify("Copied");
                  })
                }
              >
                <Copy />
              </button>
              {"speechSynthesis" in window && (
                <button
                  aria-label="Speak answer"
                  onClick={() => speak(x.answer)}
                >
                  <Volume2 />
                </button>
              )}
              <button
                disabled={!enabled || working}
                onClick={() => {
                  ask(x.question);
                  choose(x.data.tool);
                }}
              >
                <RefreshCw />
                Reuse prompt
              </button>
            </div>
          </article>
        ))}
        {working && <blockquote>{last}</blockquote>}
        {reply && <pre>{reply}</pre>}
        {message && <p role="alert">{message}</p>}
        <div ref={end} />
      </div>
      {!enabled ? (
        <button className="solid" onClick={() => go(11)}>
          Review AI privacy settings
        </button>
      ) : (
        <>
          <div className="between">
            <select
              aria-label="HEMIX tool"
              value={tool}
              onChange={(e) => choose(e.target.value)}
            >
              {Object.entries(tools).map(([k, x]) => (
                <option key={k} value={k}>
                  {x}
                </option>
              ))}
            </select>
            <button
              className="link"
              onClick={() =>
                ask(
                  (tools as any)[tool] +
                    " for " +
                    (job?.name || pages[page]) +
                    ". Explain your reasoning with evidence.",
                )
              }
            >
              Suggest prompt
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={context}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Include resume excerpts, job and recent chat
          </label>
          <small>
            {context
              ? "Relevant tool context may include saved jobs, repositories, scores or practice answers."
              : "Only your typed prompt, tool and page are sent."}{" "}
            Chat is saved.
          </small>
          <textarea
            aria-label="Ask HEMIX"
            maxLength={6000}
            rows={3}
            value={q}
            placeholder="Ask a question…"
            onChange={(e) => ask(e.target.value)}
          />
          <div className="row">
            {working ? (
              <button onClick={() => ref.current?.abort()}>
                <Square />
                Stop
              </button>
            ) : (
              <>
                <Voice onText={(x) => ask(q + " " + x)} onState={set} />
                <button
                  className="solid"
                  disabled={!q.trim()}
                  onClick={() => send(q)}
                >
                  <Send />
                  Send
                </button>
                {(last || s.messages.length > 0) && (
                  <button
                    onClick={() => send(last || s.messages.at(-1).question)}
                  >
                    {message ? "Retry" : "Regenerate"}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
      {!!s.messages.length && !working && (
        <div className="between">
          <small>Clear conversation</small>
          <Remove kind="messages" id={0} label="Clear conversation" />
        </div>
      )}
    </Dialog>
  );
}
