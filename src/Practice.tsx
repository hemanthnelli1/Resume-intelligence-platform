import { useState, useEffect } from "react";
import { Clock, Volume2, ArrowRight, Mic } from "lucide-react";
import {
  api,
  Panel,
  Tags,
  Bar,
  date,
  Voice,
  speak,
  save,
  useOS,
  Remove,
  Go,
} from "./core";
const modes = [
  "HR",
  "Technical",
  "Behavioral",
  "Project deep dive",
  "Resume-based",
  "Job-description-based",
  "Mixed",
  "Mock coding",
];
function Arena() {
  const { s, v, job, run, busy, reload } = useOS();
  const [mode, choose] = useState("Mixed"),
    [level, pick] = useState("Adaptive"),
    [session, set] = useState<any>(null),
    [start, time] = useState(0),
    [seconds, tick] = useState(0),
    [answer, edit] = useState("");
  useEffect(() => {
    if (!start) return;
    const t = setInterval(
      () => tick(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [start]);
  function next(end = false) {
    const history = session
      ? [...session.history, ...(answer.trim() ? [{ answer }] : [])]
      : [];
    run(async () => {
      const res = await api("interview", {
        mode,
        level,
        version: v?.id,
        job: job?.id,
        seconds,
        history,
        end,
      });
      edit("");
      if (res.id) {
        set(null);
        time(0);
        await reload();
        return;
      }
      if (!session) {
        tick(0);
        time(Date.now());
      }
      set(res);
    });
  }
  return (
    <div className="split">
      <div>
        {!session ? (
          <Panel cls="welcome" title="Practice interview">
            <h2>What do you want to practice?</h2>
            <div className="row">
              {modes.map((x) => (
                <button
                  key={x}
                  className={x === mode ? "active" : ""}
                  onClick={() => choose(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            <label>
              Difficulty
              <select value={level} onChange={(e) => pick(e.target.value)}>
                {["Beginner", "Intermediate", "Advanced", "Adaptive"].map(
                  (x) => (
                    <option key={x}>{x}</option>
                  ),
                )}
              </select>
            </label>
            <p>
              {v?.name || "General practice"} · {job?.name || "No target job"}
            </p>
            <button className="solid" disabled={busy} onClick={() => next()}>
              <Mic />
              Start interview
            </button>
            <small>
              Up to five questions. Mock code stays as text. Dictation may use
              your browser’s speech provider.
            </small>
          </Panel>
        ) : (
          <Panel
            title={mode + " · " + level}
            action={
              <code>
                <Clock /> {seconds}s
              </code>
            }
          >
            <Bar
              label={`Question ${session.history.length + 1} of 5`}
              n={(session.history.length + 1) * 20}
            />
            <h2>{session.question}</h2>
            <div className="row">
              <Voice onText={(t) => edit(answer + " " + t)} />
              {"speechSynthesis" in window && (
                <button onClick={() => speak(session.question)}>
                  <Volume2 />
                  Read question
                </button>
              )}
            </div>
            <textarea
              className={mode === "Mock coding" ? "coding" : ""}
              aria-label="Answer"
              rows={9}
              placeholder={
                mode === "Mock coding"
                  ? "Write pseudocode or code. No execution."
                  : "Type your response…"
              }
              maxLength={5000}
              value={answer}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="row">
              <button
                disabled={!answer.trim() || busy}
                className="solid"
                onClick={() => next()}
              >
                {session.history.length === 4
                  ? "Finish interview"
                  : "Submit answer"}
                <ArrowRight />
              </button>
              <button
                disabled={(!answer.trim() && !session.history.length) || busy}
                onClick={() => next(true)}
              >
                End and review
              </button>
              <button
                onClick={() => {
                  if (confirm("Discard this interview?")) {
                    set(null);
                    time(0);
                    edit("");
                  }
                }}
              >
                Discard
              </button>
            </div>
          </Panel>
        )}
        {session && (
          <Panel title="Live transcript">
            {session.history.map((x, i) => (
              <Feedback key={i} x={x} />
            ))}
          </Panel>
        )}
      </div>
      <div>
        <Panel title="Practice reports">
          <small>
            Local rubric · equal credit for topic overlap, explanation, example
            and detail. Use HEM AI to review technical correctness.
          </small>
          {!s.interviews.length && (
            <p>Your completed interviews will appear here.</p>
          )}
          {s.interviews.map((x, i) => (
            <details key={x.id} open={!i}>
              <summary>
                {x.name} · {x.score}/100 · {date(x.created)}
              </summary>
              <div className="between">
                <small>
                  {x.difficulty} · {x.seconds}s · {x.answers.length} answers
                </small>
                <Remove kind="interviews" id={x.id} />
              </div>
              {s.interviews[i + 1] && (
                <p>Previous session · {s.interviews[i + 1].score}/100</p>
              )}
              {x.answers.map((t) => (
                <Feedback key={t.id} x={t} />
              ))}
              <button
                onClick={() =>
                  save("interview.json", JSON.stringify(x, null, 2))
                }
              >
                Export transcript
              </button>
            </details>
          ))}
        </Panel>
      </div>
    </div>
  );
}
function Feedback({ x }) {
  const { ask } = useOS();
  return (
    <div className="inset">
      <b>{x.question}</b>
      <pre>{x.answer}</pre>
      <Bar label="Response signals" n={x.data.score} />
      <small>
        {x.data.topics.length
          ? "Practice · " + x.data.topics.join(", ")
          : "All four signals present"}
      </small>
      <button
        className="link"
        onClick={() =>
          ask(
            "Review this answer for technical accuracy. Question: " +
              x.question +
              "\nAnswer: " +
              x.answer,
          )
        }
      >
        Review with HEM AI
      </button>
    </div>
  );
}
const tools = [
  [
    "Resume headline",
    "Target role and specialty",
    "Write three concise role-specific headlines.",
  ],
  [
    "Professional summary",
    "Strength and supporting example",
    "Draft a two-sentence professional summary.",
  ],
  [
    "Cover letter",
    "Company, role and motivation",
    "Draft a concise tailored cover letter.",
  ],
  [
    "LinkedIn profile",
    "Current About section",
    "Suggest specific edits and a new About section.",
  ],
  [
    "Project description",
    "Project, method and result",
    "Rewrite as a portfolio description with evidence.",
  ],
  [
    "Technical introduction",
    "Audience and key project",
    "Create a 45-second technical introduction.",
  ],
  [
    "Question bank",
    "Role, skills or interview topic",
    "Generate five progressively harder interview questions.",
  ],
  [
    "STAR answer",
    "Situation, task, action and result",
    "Organize this as a STAR answer and mark missing evidence.",
  ],
  [
    "Achievement statement",
    "Contribution and verifiable outcome",
    "Write one evidence-based action and outcome bullet.",
  ],
  [
    "Portfolio review",
    "Paste portfolio text or project descriptions",
    "Critique project clarity and evidence. Do not fetch links.",
  ],
  [
    "Recruiter email",
    "Recruiter, role and reason to connect",
    "Draft a brief recruiter email with a subject line.",
  ],
];
function Toolkit() {
  const { s, v, job, run, reload, ask } = useOS();
  const [idx, pick] = useState(0),
    [input, edit] = useState(""),
    [out, set] = useState("");
  const [title, hint, task] = tools[idx];
  const [filter, search] = useState("");
  const x = input.trim(),
    role = job?.name || s.profile.goal || "the role",
    skills =
      v?.skills
        .slice(0, 4)
        .map((x) => x.name)
        .join(" · ") || "";
  function local() {
    const parts = x
      .split(/\n|;/)
      .map((t) => t.trim())
      .filter(Boolean);
    const drafts = [
      x + (skills ? " | " + skills : ""),
      x + (skills ? "\nTechnical focus: " + skills + "." : ""),
      `Dear hiring team,\n\nI’m interested in ${role}. ${x}\n\nI’d welcome a chance to discuss how this work relates to your team’s needs.\n\nThank you`,
      `${parts[0]}\n\n${parts.slice(1).join("\n")}\n\nReview: Lead with your audience and add a link to one relevant project.`,
      ["Project", "Method", "Result"]
        .map((k, i) => k + ": " + (parts[i] || "[add evidence]"))
        .join("\n"),
      `Hello, I’m ${s.profile.name}. My focus is ${role}. ${x}\nI’m happy to walk through the technical trade-offs.`,
      [
        "How did you first approach",
        "Which trade-offs matter in",
        "How would you test",
        "What could fail in",
        "How would you improve",
      ]
        .map((k, i) => `${i + 1}. ${k} ${x}?`)
        .join("\n"),
      ["Situation", "Task", "Action", "Result"]
        .map((k, i) => k + ": " + (parts[i] || "[add details]"))
        .join("\n"),
      "• " +
        parts.join(" — ") +
        (parts.length < 2 ? " [add verified outcome]" : ""),
      `Portfolio review\n${parts.length} entries\n${/\d/.test(x) ? "Check whether each number has a unit." : "Add a concrete example of scale if available."}\n${/https?:/.test(x) ? "Check the linked artifacts." : "Consider linking to a demo or repository."}\n${x}`,
      `Subject: Interest in ${role}\n\nHello,\n\n${x}\nWould you be open to a short conversation about ${role}?\n\nThank you,\n${s.profile.name}`,
    ];
    set(drafts[idx]);
  }
  function record(e, kind) {
    e.preventDefault();
    const f = e.currentTarget;
    const d = Object.fromEntries(new FormData(f));
    run(async () => {
      await api("records/" + kind, d);
      f.reset();
      await reload();
    });
  }
  return (
    <>
      <div className="grid">
        <Panel title="Writing tools">
          <div className="row">
            {tools.map(([name], i) => (
              <button
                key={i}
                onClick={() => {
                  pick(i);
                  edit("");
                  set("");
                }}
                className={idx === i ? "active" : ""}
              >
                {name}
              </button>
            ))}
          </div>
          <label>
            {hint}
            <textarea
              value={input}
              onChange={(e) => edit(e.target.value)}
              rows={5}
              maxLength={4500}
              placeholder="Separate details with new lines or semicolons"
            />
          </label>
          <div className="row">
            <button disabled={x.length < 3} className="solid" onClick={local}>
              Build local draft
            </button>
            <button
              disabled={x.length < 3}
              onClick={() => ask(task + "\n" + x)}
            >
              Ask HEM AI
            </button>
          </div>
          {out && (
            <>
              <textarea
                aria-label="Editable draft"
                rows={7}
                value={out}
                onChange={(e) => set(e.target.value)}
              />
              <button onClick={() => save(title + ".txt", out)}>
                Export draft
              </button>
            </>
          )}
        </Panel>
        <Panel title="Resume keyword explorer">
          <input
            value={filter}
            aria-label="Find keyword"
            placeholder="Search extracted lines"
            onChange={(e) => search(e.target.value)}
          />
          <Tags
            items={
              v?.skills
                .map((x) => x.name)
                .filter((w) =>
                  w.toLowerCase().includes(filter.toLowerCase()),
                ) || []
            }
          />
          {filter &&
            v?.body
              .split("\n")
              .filter((x) => x.toLowerCase().includes(filter.toLowerCase()))
              .map((x, i) => <blockquote key={i}>{x}</blockquote>)}
          <Go p={3}>Job description decoder</Go>
          <Go p={4}>Skill gap analyzer</Go>
        </Panel>
        <Panel title="Application tracker">
          <form onSubmit={(e) => record(e, "applications")}>
            <input
              aria-label="Company and role"
              name="name"
              placeholder="Company and role"
              required
            />
            <input name="notes" aria-label="Notes" placeholder="Next steps" />
            <input type="hidden" name="stage" value="Interested" />
            <button>Add application</button>
          </form>
          {s.applications.map((x) => (
            <div className="inset" key={x.id}>
              <b>{x.name}</b>
              <p>{x.notes}</p>
              <div className="between">
                <select
                  aria-label="Application stage"
                  value={x.stage}
                  onChange={(e) =>
                    run(async () => {
                      await api("records/applications", {
                        ...x,
                        stage: e.target.value,
                      });
                      await reload();
                    })
                  }
                >
                  {[
                    "Interested",
                    "Applied",
                    "Interview",
                    "Offer",
                    "Closed",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <Remove kind="applications" id={x.id} />
              </div>
            </div>
          ))}
        </Panel>
        <Panel title="Career journal">
          <form onSubmit={(e) => record(e, "journal")}>
            <input
              name="name"
              aria-label="Milestone"
              required
              placeholder="Milestone"
            />
            <textarea
              name="body"
              aria-label="Reflection"
              required
              placeholder="What changed? What did you learn?"
            />
            <button>Save entry</button>
          </form>
          {s.journal.map((x) => (
            <details key={x.id}>
              <summary>
                {x.name} · {date(x.created)}
              </summary>
              <pre>{x.body}</pre>
              <Remove kind="journal" id={x.id} />
            </details>
          ))}
        </Panel>
      </div>
    </>
  );
}
export default function Practice() {
  return useOS().page === 6 ? <Arena /> : <Toolkit />;
}
