import { useMemo, useState, useRef } from "react";
import { Plus, Minus, Maximize2, Download } from "lucide-react";
import { Panel, Empty, save, useOS, Go, Tags } from "./core";
import { Skills } from "./Results";
const colors = [
  "#9b8aff",
  "#42e8d0",
  "#65b6ff",
  "#f4b755",
  "#f692a6",
  "#7dd3fc",
  "#c68afa",
  "#a3e635",
  "#fdba74",
  "#e879f9",
];
export default function DNA() {
  const { v, job } = useOS();
  const [advanced, expand] = useState(false);
  if (!v) return <Empty />;
  const skill = v.skills[0]?.name,
    gap = job?.match?.missing?.[0];
  return (
    <>
      <Skills map />
      <section className="careerNext">
        <div>
          <h2>Where to focus</h2>
          {job ? (
            <>
              <p>{job.name} · These requirements have no direct mention yet.</p>
              <Tags items={job.match?.missing} tone="warn" />
            </>
          ) : (
            <p>
              Choose a role to see its requirements alongside your evidence.
            </p>
          )}
          <div className="row">
            <Go p={4}>Explore roles</Go>
            <Go p={7}>Plan learning</Go>
          </div>
        </div>
        <div>
          <h2>Project to try</h2>
          <p>
            {skill
              ? "Build a small, testable example using " +
                skill +
                (gap ? " and explore " + gap + " for " + job.name : "") +
                ". Document one design decision, compare two outcomes and publish a reproducible example."
              : "Pick a target role and create one example of a typical task."}{" "}
            Add it only after completing the work.
          </p>
          <Go p={5}>Check project evidence</Go>
        </div>
      </section>
      <button aria-expanded={advanced} onClick={() => expand(!advanced)}>
        {advanced ? "Hide" : "Open"} advanced relationship graph
      </button>
      {advanced && <Graph />}
    </>
  );
}
function Graph() {
  const { v, s, job } = useOS();
  const [q, search] = useState(""),
    [filter, choose] = useState(""),
    [layout, arrange] = useState("Clusters"),
    [selected, pick] = useState(""),
    [fold, toggle] = useState<string[]>([]),
    [pos, move] = useState<any>({}),
    [cam, view] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<any>(null);
  const { nodes, edges, kinds } = useMemo(() => {
    const nodes = [...v.graph_nodes],
      edges = [...v.graph_relationships];
    if (job) {
      nodes.push({ key: "job", name: job.name, kind: "Goal", data: [] });
      for (const n of [...job.match.matched, ...job.match.missing]) {
        if (!nodes.some((x) => x.key === n))
          nodes.push({ key: n, name: n, kind: "Gap", data: [] });
        edges.push({
          source: "job",
          target: n,
          relation: job.match.missing.includes(n)
            ? "Missing skill"
            : "Job match",
        });
      }
    }
    for (const skill of job?.match?.missing || [])
      for (const k of s.prereqs[skill] || []) {
        if (!nodes.some((x) => x.key === k))
          nodes.push({ key: k, name: k, kind: "Gap", data: [] });
        edges.push({
          source: skill,
          target: k,
          relation: "Suggested prerequisite",
        });
      }
    // Cross-workspace links remain separate from the resume's scored evidence.
    const overlay = (
      key: string,
      name: string,
      kind: string,
      detail: string,
      links: [string, string][],
    ) => {
      nodes.push({ key, name, kind, detail, data: [] });
      for (const [target, relation] of links) {
        if (nodes.some((n) => n.key === target))
          edges.push({ source: key, target, relation });
      }
    };
    if (s.profile.goal && s.profile.goal !== job?.name) {
      overlay("goal", s.profile.goal, "Goal", "User-provided career goal", []);
    }
    for (const p of s.proofs) {
      const links: [string, string][] = [];
      for (const [skill, verdict] of Object.entries<string>(p.data.verdicts)) {
        if (
          verdict === "Supported by available evidence" ||
          verdict === "Partially supported"
        )
          links.push([skill, verdict]);
      }
      for (const n of v.graph_nodes) {
        if (
          n.kind === "Projects" &&
          n.data.some((i) => v.body.split("\n")[i].trim() === p.data.claim)
        )
          links.push([n.key, "Submitted for comparison"]);
      }
      overlay("proof-" + p.id, p.name, "Repository", p.data.claim, links);
    }
    for (const m of s.roadmaps) {
      overlay(
        "plan-" + m.id,
        m.name,
        "Learning",
        m.steps.filter((x) => x.done).length +
          " of " +
          m.steps.length +
          " milestones marked complete",
        m.steps.map((x) => [
          x.name,
          x.done ? "Self-reported progress" : "Learning target",
        ]),
      );
    }
    for (const session of s.interviews.slice(0, 8)) {
      const text = session.answers
        .map((a) => a.answer)
        .join(" ")
        .toLowerCase();
      const mentioned = v.skills.filter(
        (x) =>
          x.name.length >= 3 &&
          text.split(/[^a-z0-9+#.]+/).includes(x.name.toLowerCase()),
      );
      overlay(
        "practice-" + session.id,
        session.name + " · " + session.score + "/100",
        "Practice",
        session.created.slice(0, 10) + " · Local response rubric",
        mentioned.map((x) => [x.name, "Named in practice answer"]),
      );
    }
    const kinds = Array.from(new Set<string>(nodes.map((n) => n.kind)));
    return { nodes, edges, kinds };
  }, [v, job, s]);
  const focus = nodes.find((x) => x.key === selected);
  const related = edges.filter(
    (e) => e.source === selected || e.target === selected,
  );
  const near = related.map((e) =>
    e.source === selected ? e.target : e.source,
  );
  const found = nodes.filter(
    (n) =>
      (!filter || filter === n.kind) &&
      (!q || n.name.toLowerCase().includes(q.toLowerCase())),
  );
  const visible = found.filter((n) => !fold.includes(n.kind)).slice(0, 120);
  const location = (i, n, r, center = [430, 300], offset = -Math.PI / 2) => [
    center[0] + r * Math.cos((i * 2 * Math.PI) / n + offset),
    center[1] + r * 0.77 * Math.sin((i * 2 * Math.PI) / n + offset),
  ];
  const points: any = {};
  const groups = Array.from(new Set<string>(found.map((x) => x.kind)));
  const hubs = groups.map((kind, i) => {
    const members = visible.filter((x) => x.kind === kind);
    const center = location(
      i,
      groups.length,
      groups.length === 1 ? 0 : groups.length <= 4 ? 210 : 270,
    );
    members.forEach((x, j) => {
      const k = visible.indexOf(x);
      points[x.key] =
        pos[x.key] ||
        (layout === "Clusters"
          ? location(
              j,
              members.length,
              Math.min(150, 74 + members.length * 4),
              center,
              i * 1.1,
            )
          : layout === "Orbit"
            ? location(k, visible.length, k % 2 ? 215 : 320)
            : [95 + 170 * (k % 5), 60 + Math.floor(k / 5) * 95]);
    });
    return { kind, center, members };
  });
  // Resolve label collisions without introducing any new relationships.
  if (layout === "Clusters") {
    const fixed = hubs.map((h) => ({ p: h.center, width: 95, height: 76 }));
    for (const x of visible) {
      const p = points[x.key],
        width = Math.min(152, Math.max(66, x.name.length * 7.5 + 16));
      if (!pos[x.key]) {
        const a = p[0],
          b = p[1];
        for (let k = 0; k < 850; k++) {
          const radius = 11 * Math.sqrt(k);
          p[0] = Math.max(
            width / 2,
            Math.min(860 - width / 2, a + radius * Math.cos(k * 2.4)),
          );
          p[1] = Math.max(22, Math.min(562, b + radius * Math.sin(k * 2.4)));
          if (
            !fixed.some(
              (t) =>
                Math.abs(t.p[0] - p[0]) < (t.width + width) / 2 &&
                Math.abs(t.p[1] - p[1]) < t.height,
            )
          )
            break;
        }
      }
      fixed.push({ p, width, height: 52 });
    }
  }
  const color = (kind) => colors[kinds.indexOf(kind) % colors.length];
  function reset() {
    view({ x: 0, y: 0, k: 1 });
    move({});
  }
  function zoom(f) {
    view((p) => ({ ...p, k: Math.max(0.3, Math.min(4, p.k * f)) }));
  }
  function start(e, key = "") {
    e.stopPropagation();
    const svg = e.currentTarget.ownerSVGElement || e.currentTarget;
    const matrix = svg.getScreenCTM().inverse();
    drag.current = {
      key,
      x: e.clientX,
      y: e.clientY,
      matrix,
      cam,
      base: points[key],
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (key) pick(key);
  }
  function shift(e) {
    const d = drag.current;
    if (!d) return;
    const x = (e.clientX - d.x) * d.matrix.a,
      y = (e.clientY - d.y) * d.matrix.d;
    if (d.key)
      move((p) => ({
        ...p,
        [d.key]: [d.base[0] + x / d.cam.k, d.base[1] + y / d.cam.k],
      }));
    else view({ ...d.cam, x: d.cam.x + x, y: d.cam.y + y });
  }
  function expand(k) {
    toggle(fold.includes(k) ? fold.filter((x) => x !== k) : [...fold, k]);
  }
  return (
    <>
      <div className="between">
        <div className="row">
          <input
            type="search"
            aria-label="Find node"
            placeholder="Search nodes"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              reset();
              toggle([]);
            }}
          />
          <select
            aria-label="Category"
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              reset();
              toggle([]);
            }}
          >
            <option value="">All categories</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Layout"
            value={layout}
            onChange={(e) => {
              arrange(e.target.value);
              reset();
            }}
          >
            {["Clusters", "Orbit", "Grid"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() =>
            save("career-dna.json", JSON.stringify({ nodes, edges }, null, 2))
          }
        >
          <Download />
          Export graph
        </button>
      </div>
      <div className="graphgrid">
        <Panel cls="graph">
          <div className="between">
            <code>
              {nodes.length} nodes · {edges.length} relationships
            </code>
            <div className="row">
              <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
                <Minus />
              </button>
              <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
                <Plus />
              </button>
              <button aria-label="Reset view" onClick={reset}>
                <Maximize2 />
              </button>
            </div>
          </div>
          <svg
            className="dna"
            viewBox="0 0 860 600"
            aria-label="Career evidence graph"
            onPointerDown={(e) => start(e)}
            onPointerMove={shift}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <g
              transform={`translate(${430 + cam.x} ${300 + cam.y}) scale(${cam.k}) translate(-430 -300)`}
            >
              {layout === "Clusters" &&
                hubs.map(({ center, members, kind }) => (
                  <g key={kind}>
                    {members.map((x) => (
                      <line
                        key={x.key}
                        stroke={color(kind)}
                        x1={center[0]}
                        y1={center[1]}
                        x2={points[x.key][0]}
                        y2={points[x.key][1]}
                      />
                    ))}
                    <g
                      className="node"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") expand(kind);
                      }}
                      onClick={() => expand(kind)}
                      transform={`translate(${center.join(" ")})`}
                    >
                      <circle r="30" fill={color(kind)} opacity=".1" />
                      <circle r="21" stroke={color(kind)} fill="var(--bg)" />
                      <text y="5">
                        {found.filter((x) => x.kind === kind).length}
                      </text>
                      <text y="43">{kind}</text>
                    </g>
                  </g>
                ))}
              {edges
                .filter((e) => points[e.source] && points[e.target])
                .map((e, i) => {
                  const [x, y] = points[e.source],
                    [a, b] = points[e.target];
                  return (
                    <path
                      key={i}
                      className={related.includes(e) ? "hot" : ""}
                      d={`M${x} ${y} Q${(x + a) / 2 + 15} ${(y + b) / 2 - 15} ${a} ${b}`}
                    >
                      <title>{e.relation}</title>
                    </path>
                  );
                })}
              {visible.map((x) => (
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={x.name}
                  className="node"
                  key={x.key}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") pick(x.key);
                  }}
                  onPointerDown={(e) => start(e, x.key)}
                  onClick={() => pick(x.key)}
                  transform={`translate(${points[x.key].join(" ")})`}
                  opacity={
                    !focus || selected === x.key || near.includes(x.key)
                      ? 1
                      : 0.43
                  }
                >
                  <title>{x.name}</title>
                  <circle r="16" fill={color(x.kind)} opacity=".17" />
                  <circle
                    r={selected === x.key ? 12 : 8}
                    fill={color(x.kind)}
                    stroke={selected === x.key ? "white" : "none"}
                  />
                  <text y="28">
                    {x.name.slice(0, 18)}
                    {x.name.length > 18 ? "…" : ""}
                  </text>
                </g>
              ))}
            </g>
          </svg>
          <div className="row">
            {kinds.map((k) => (
              <button
                className="legend"
                key={k}
                aria-pressed={!fold.includes(k)}
                onClick={() => expand(k)}
              >
                <i style={{ background: color(k) }} />
                {k}
              </button>
            ))}
          </div>
          {found.length > 120 && (
            <small>
              First 120 visible. Search or filter to narrow the graph.
            </small>
          )}
        </Panel>
        <Panel title="Evidence inspector">
          <select
            aria-label="Inspect node"
            value={selected}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Select a node</option>
            {found.map((x) => (
              <option value={x.key} key={x.key}>
                {x.name}
              </option>
            ))}
          </select>
          {focus ? (
            <>
              <div className="eyebrow">{focus.kind}</div>
              <h2>{focus.name}</h2>
              {focus.detail && <p>{focus.detail}</p>}
              {focus.data.map((i) => (
                <blockquote key={i}>
                  L{i + 1} · {v.body.split("\n")[i]}
                </blockquote>
              ))}
              <h3>Connections</h3>
              {related.map((x, i) => (
                <button className="list" key={i} onClick={() => pick(near[i])}>
                  <span>
                    {nodes.find((n) => n.key === near[i])?.name}
                    <small>{x.relation}</small>
                  </span>
                </button>
              ))}
              <h3>Target roles</h3>
              <Tags
                items={s.jobs
                  .filter((j) =>
                    [...j.match.matched, ...j.match.missing].includes(
                      focus.key,
                    ),
                  )
                  .map((j) => j.name)}
              />
              <button onClick={() => pick("")}>Clear selection</button>
            </>
          ) : (
            <>
              <p>
                Drag a node to arrange it. Select a skill to inspect resume
                lines and target roles.
              </p>
              <p>
                Colored spokes group categories. Curves show evidence or
                suggested foundations.
              </p>
              <Go p={3}>Add a target role</Go>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
