import { Coach, RoleGuide } from "./RoleGuide";
import { useOS, Ring, percent, save, Tabs, Empty } from "./core";
import { Issue, Alignment, Skills, Breakdown } from "./Results";
import { Xray } from "./Lab";
import { NumberTicker } from "./vendor/NumberTicker";
import { ArrowRight, Check, Download, SlidersHorizontal } from "lucide-react";
export default function Overview() {
  const {
    v,
    job,
    issues,
    reportTab,
    setReportTab,
    editLine,
    go,
    inspect,
    focusLine,
    startUpload,
  } = useOS();
  if (!v)
    return (
      <Empty text="Build your career profile">
        <p>Start with one resume. Add a target job whenever you’re ready.</p>
        <button className="solid" onClick={startUpload}>
          Analyze my resume <ArrowRight />
        </button>
      </Empty>
    );
  const d = v.data,
    match = job?.match,
    tabs = [
      "Overview",
      "Missing & Improvements",
      "Skills",
      "Resume Review",
      ...(match ? ["Job Match"] : []),
    ];
  const active = reportTab < tabs.length ? reportTab : 0;
  const strengths = [
    ...d.issues.filter((i) => i.severity === "Strength").map((i) => i.text),
    ...Object.values<any>(d.dimensions)
      .filter((k) => k.score >= 80)
      .map((x) => x.evidence),
  ];
  const missing = issues.filter((x) => x.line < 0);
  const groupOf = (x) =>
    x.line < 0 && x.title.startsWith("Missing ")
      ? "Missing sections or contact"
      : x.title.includes("Parsing") || x.title.includes("bullet styles")
        ? "Formatting"
        : x.title.includes("measurable") || x.title.includes("outcome")
          ? "Measurable outcomes"
          : x.title === "Weak verb"
            ? "Weak bullet points"
            : x.section === "Projects" && x.title.includes("description")
              ? "Project descriptions"
              : x.category === "Clarity"
                ? "Grammar and readability"
                : "Information to strengthen";
  const groups = Array.from(new Set<string>(issues.map(groupOf)));
  const quality =
    v.score >= 85
      ? "Strong foundation"
      : v.score >= 65
        ? "A focused revision will help"
        : "Start with the essentials";
  return (
    <>
      <div className="between fileInfo">
        <span>
          {v.name} · {d.stage || "Unspecified stage"}
          {d.inferred ? " (estimated)" : ""}
        </span>
        <button
          className="link"
          onClick={() =>
            save(
              "nexhem-report.json",
              JSON.stringify(
                {
                  name: v.name,
                  score: v.score,
                  analysis: d,
                  roles: v.recommendations,
                  job: match,
                },
                null,
                2,
              ),
            )
          }
        >
          <Download />
          Export report
        </button>
      </div>
      <Tabs
        items={tabs}
        value={active}
        onChange={(i) => (i === 3 ? inspect() : setReportTab(i))}
        label="Analysis details"
      />
      {active === 0 ? (
        <div className="report printable">
          <div className="brief">
            <div className="scoreLine">
              <div className="scoreDial">
                <Ring n={v.score} size={144} />
                <div>
                  {matchMedia("(prefers-reduced-motion: reduce)").matches ? (
                    v.score
                  ) : (
                    <NumberTicker value={v.score} />
                  )}
                  <small>/ 100</small>
                </div>
              </div>
              <div>
                <div className="kicker">Estimated resume score</div>
                <h2>{quality}</h2>
                <p>
                  {v.skills.length} skills found ·{" "}
                  {groups.length
                    ? groups.length +
                      (groups.length === 1
                        ? " area to review"
                        : " areas to review")
                    : "No priority fixes"}
                </p>
                <small>
                  Estimated from readability, structure and evidence. Employer
                  screening systems vary.
                </small>
                {match && (
                  <button
                    className="link jobSlice"
                    onClick={() => setReportTab(4)}
                  >
                    {percent(match.compatibility)} job match · {job.name}{" "}
                    <ArrowRight />
                  </button>
                )}
              </div>
            </div>
            <Coach />
          </div>
          <RoleGuide />
          <div className="columns">
            <section>
              <div className="between">
                <h2>Priority improvements</h2>
                <button className="link" onClick={() => setReportTab(1)}>
                  All {issues.length} <ArrowRight />
                </button>
              </div>
              {groups.slice(0, 3).map((group) => {
                const rows = issues.filter((x) => groupOf(x) === group),
                  first = rows[0];
                return (
                  <div className="nextFix" key={group}>
                    <h3>
                      {group}{" "}
                      <small>
                        {rows.length > 1
                          ? rows.length + " findings"
                          : first.section}
                      </small>
                    </h3>
                    {first.line >= 0 && <blockquote>{first.text}</blockquote>}
                    <p>{first.fix}</p>
                    <button
                      className="link"
                      onClick={() => editLine(first.line)}
                    >
                      {first.line >= 0
                        ? "Edit line " + (first.line + 1)
                        : "Edit resume"}{" "}
                      <ArrowRight />
                    </button>
                  </div>
                );
              })}
              {!issues.length && <p>No flags on this version.</p>}
              <button className="link simulationLink" onClick={() => go(9)}>
                <SlidersHorizontal />
                Preview changes in Resume Studio
              </button>
            </section>
            <section>
              <h2>Score breakdown</h2>
              <Breakdown />
            </section>
          </div>
          <div className="columns secondary">
            <section>
              <h2>Major strengths</h2>
              {strengths.length ? (
                strengths.slice(0, 4).map((x, i) => (
                  <p key={i}>
                    <Check /> {x}
                  </p>
                ))
              ) : (
                <p>More evidence is needed to identify strengths.</p>
              )}
            </section>
            <section>
              <h2>Missing information</h2>
              {missing.length ? (
                missing.map((x, i) => (
                  <p key={i}>
                    {x.title} · {x.fix}
                  </p>
                ))
              ) : (
                <p>
                  Core sections were detected. Review the details for accuracy.
                </p>
              )}
            </section>
          </div>
        </div>
      ) : active === 1 ? (
        <section className="reviewGroups">
          <h2>Missing &amp; Improvements</h2>
          <p>
            Scores reflect extracted text. A missing term may be an extraction
            gap. Only add details you can support.
          </p>
          {groups.map((k) => (
            <section key={k}>
              <h3>{k}</h3>
              {issues
                .filter((x) => groupOf(x) === k)
                .map((x, i) => (
                  <Issue key={i} x={x} />
                ))}
            </section>
          ))}
          {!groups.length && <p>No concerns detected.</p>}
          {match && (
            <section>
              <h3>Job-specific keywords</h3>
              <p>{match.missing.join(", ") || "No recognized skill gaps."}</p>
              <button onClick={() => setReportTab(4)}>View job evidence</button>
            </section>
          )}
        </section>
      ) : active === 2 ? (
        <Skills />
      ) : active === 3 ? (
        <Xray key={focusLine} edit={editLine} />
      ) : (
        <Alignment />
      )}
    </>
  );
}
