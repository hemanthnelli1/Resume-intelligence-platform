import { useState } from "react";
import { useOS, Panel, percent, Go, Tags } from "./core";
import { ArrowUpRight, Check, ChevronRight } from "lucide-react";
export const labels = {
  Parsing: "ATS readability",
  Structure: "Structure & sections",
  Skills: "Skills & relevance",
  Evidence: "Experience & impact",
  Clarity: "Language & clarity",
};
export function Breakdown() {
  const { v } = useOS();
  return (
    <div className="breakdown">
      {Object.entries<any>(v.data.dimensions)
        .sort(
          ([a], [b]) =>
            Object.keys(labels).indexOf(a) - Object.keys(labels).indexOf(b),
        )
        .map(([key, d]) => (
          <details key={key}>
            <summary>
              <span>{labels[key] || key}</span>
              <b>
                {d.points ?? Math.round((d.score * d.weight) / 100)}{" "}
                <small>/ {d.weight}</small>
              </b>
              <meter value={d.score || 0} min={0} max={100} aria-label={key} />
            </summary>
            <p>{d.evidence}</p>
            {v.data.issues
              .filter((i) => i.category === key && i.deduction)
              .map((i, k) => (
                <small key={k}>
                  {i.title} · −{i.deduction}{" "}
                  {i.line >= 0 ? " · L" + (i.line + 1) : ""}
                  <br />
                </small>
              ))}
          </details>
        ))}
    </div>
  );
}
export function Skills({ map = false }) {
  const { v, job, inspect, s, go } = useOS(),
    [filter, set] = useState("All"),
    [selected, pick] = useState(""),
    [list, switchView] = useState(!map);
  const groups = Array.from(new Set<string>(v.skills.map((x) => x.category)));
  const matches = v.skills.filter(
    (x) => filter === "All" || x.category === filter,
  );
  const current = matches.find((k) => k.name === selected) || matches[0];
  const lines = (skill) =>
    v.graph_nodes.find((x) => x.key === skill)?.data || [];
  const items = matches.map((x) => x.name);
  if (!v.skills.length)
    return (
      <Panel title="No recognized skills">
        <p>
          Use accurate names for tools in your field. The current vocabulary may
          miss specialist terms.
        </p>
        <Go p={9} />
      </Panel>
    );
  return (
    <section className="skillsSection">
      <div className="between">
        <h2>{map ? "Career DNA · Skill map" : "Skills in your resume"}</h2>
        <div className="row">
          <select
            aria-label="Skill category"
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            {["All", ...groups].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <button onClick={() => switchView(!list)}>
            {list ? "Map view" : "List view"}
          </button>
        </div>
      </div>
      <div className="split">
        <div className={list ? "skillRows" : "branches"}>
          {groups.map((g) => {
            const children = matches.filter((x) => x.category === g);
            return children.length ? (
              <section key={g}>
                <h3>{g}</h3>
                <div>
                  {children.map((x) => (
                    <button
                      key={x.name}
                      aria-pressed={x === current}
                      onClick={() => pick(x.name)}
                    >
                      {x.name}{" "}
                      <small>
                        {lines(x.name).length} {list ? "mentions" : ""}
                      </small>
                    </button>
                  ))}
                </div>
              </section>
            ) : null;
          })}
        </div>
        {current && (
          <Panel title={current.name} action={<small>Explicit text</small>}>
            <p>
              {lines(current.name).length} mentions · Proficiency unverified
            </p>
            {lines(current.name).map((n) => (
              <button
                className="list source"
                key={n}
                onClick={() => inspect(n)}
              >
                L{n + 1} · {v.body.split("\n")[n]}
                <ArrowUpRight />
              </button>
            ))}
            <details>
              <summary>Explore relationships</summary>
              {v.graph_relationships
                .filter(
                  (e) => e.source === current.name || e.target === current.name,
                )
                .map((e, i) => {
                  const key = e.source === current.name ? e.target : e.source;
                  const node = v.graph_nodes.find((x) => x.key === key);
                  return (
                    <button
                      className="list"
                      key={i}
                      onClick={() =>
                        items.includes(key) ? pick(key) : inspect(node?.data[0])
                      }
                    >
                      {e.relation} · {node?.name || key}
                    </button>
                  );
                })}
              <p>Related foundations in our reference map</p>
              <Tags items={s.prereqs[current.name]} />
            </details>
            {job && (
              <p>
                {job.name} ·{" "}
                {job.match?.matched.includes(current.name)
                  ? "Matched requirement"
                  : "No direct requirement detected"}
              </p>
            )}
          </Panel>
        )}
      </div>
    </section>
  );
}
export function Alignment() {
  const { job, v, go, inspect } = useOS(),
    m = job?.match;
  if (!m || !v) return null;
  const missing = m.missing.filter((skill) => !m.partial[skill]);
  return (
    <section className="alignment">
      <div className="between">
        <h2>{job.name}</h2>
        <b>{percent(m.compatibility)} job compatibility</b>
      </div>
      <p>
        Required and unspecified skills count twice, preferences once. Related
        skills receive no direct credit. Missing text does not establish a lack
        of experience.
      </p>
      <div className="tri">
        <div>
          <h3>Matched</h3>
          {m.matched.map((skill) => {
            const line = v.graph_nodes.find((n) => n.key === skill)?.data[0];
            return (
              <button
                key={skill}
                className="link"
                onClick={() => inspect(line)}
              >
                {skill} · L{line + 1}
                <ArrowUpRight />
              </button>
            );
          })}
          {!m.matched.length && <small>No exact matches</small>}
        </div>
        <div>
          <h3>Partially matched</h3>
          {Object.entries<any>(m.partial).map(([k, x]) => (
            <p key={k}>
              {k} · related {x.join(", ")}
            </p>
          ))}
          {!Object.keys(m.partial).length && (
            <small>No related terms found</small>
          )}
        </div>
        <div>
          <h3>Not found in resume</h3>
          <Tags items={missing} tone="warn" />
        </div>
      </div>
      <p>
        {m.matched.length
          ? "Lead with an example of " +
            m.matched.slice(0, 2).join(" or ") +
            ". "
          : ""}
        {m.missing.length
          ? "Check " +
            m.missing.slice(0, 3).join(", ") +
            " against your actual work. Add only verifiable experience."
          : ""}
      </p>
      <details>
        <summary>Requirements and supporting lines</summary>
        <p>
          Keyword overlap is a lead for manual review. It cannot confirm
          seniority, education or eligibility.
        </p>
        {m.checks?.map((x, k) => (
          <div key={k} className="checkRow">
            <b>{x.field}</b>
            <p>{x.requirement}</p>
            <small>{x.basis}</small>
            {x.line >= 0 && (
              <button className="list source" onClick={() => inspect(x.line)}>
                L{x.line + 1} · {v.body.split("\n")[x.line]}
              </button>
            )}
          </div>
        ))}
        <p>Required or unspecified</p>
        <Tags items={m.required} />
        <p>Preferred</p>
        <Tags items={m.preferred} />
      </details>
      <button className="link" onClick={() => go(3)}>
        Manage opportunities <ChevronRight />
      </button>
    </section>
  );
}
export function Issue({ x }) {
  const { inspect, editLine } = useOS();
  return (
    <details className="finding">
      <summary>
        <span>
          {x.title}
          <small>
            {x.section || "Resume"} {x.line >= 0 ? " · L" + (x.line + 1) : ""}
          </small>
        </span>
        <b>{x.deduction ? "−" + x.deduction + " pts" : x.severity}</b>
      </summary>
      <p>
        {x.basis || "Rule-based estimate"} · {x.category}
      </p>
      {x.text && <blockquote>{x.text}</blockquote>}
      <h4>Why it matters</h4>
      <p>{x.why}</p>
      <h4>How to improve</h4>
      <p>{x.fix}</p>
      <div className="row">
        {x.line >= 0 && (
          <button onClick={() => inspect(x.line)}>View in X-Ray</button>
        )}
        <button onClick={() => editLine(x.line)}>Edit in Studio</button>
      </div>
    </details>
  );
}
