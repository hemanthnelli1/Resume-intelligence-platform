import {
  ArrowRight,
  AudioLines,
  Mic,
  FileSearch,
  Code2,
  Server,
  Layers,
  PanelsTopLeft,
  Database,
  Cloud,
  Brain,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useOS } from "./core";

// A continuous ribbon behind the voice prompt. The curves share endpoints
// so that the two layers can move independently without revealing an edge.
function Ribbon() {
  return (
    <svg
      className="ribbon"
      viewBox="0 0 480 210"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="silk">
          <stop stopColor="#bc636f" stopOpacity="0" />
          <stop offset=".52" stopColor="#be6b75" />
          <stop offset=".87" stopColor="#f2c2af" />
          <stop offset="1" stopColor="#d48183" />
        </linearGradient>
      </defs>
      {[0, 1].map((k) => (
        <g key={k} fill="none" stroke="url(#silk)" opacity={k ? 0.42 : 0.7}>
          {Array.from({ length: 29 }, (_, i) => (
            <path
              key={i}
              strokeWidth={i % 7 === 0 ? 1.35 : 0.7}
              d={
                "M-30 192 C 150 " +
                (260 - i * 3) +
                " 218 " +
                (40 + 5 * i) +
                " 307 " +
                (114 + k * 66 - i * 2) +
                " S 394 " +
                (258 - i * 10) +
                " 535 " +
                (25 + i * 4)
              }
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export function Coach() {
  const { ask } = useOS();
  return (
    <section className="coach">
      <Ribbon />
      <div className="coachBrand">
        <AudioLines /> HEM AI
      </div>
      <h2>Talk through your next step</h2>
      <p>Try asking “Which role suits me best?”</p>
      <button className="solid" onClick={() => ask()}>
        <Mic />
        Talk to HEM AI <ArrowRight />
      </button>
    </section>
  );
}
type Suggestion = {
  role: string;
  matched: string[];
  missing: string[];
  line: number;
  demonstrated: number;
};
function icon(role: string) {
  if (/Backend/.test(role)) return Server;
  if (/Full-Stack/.test(role)) return Layers;
  if (/Frontend/.test(role)) return PanelsTopLeft;
  if (/Android|iOS/.test(role)) return Smartphone;
  if (/Cloud|DevOps/.test(role)) return Cloud;
  if (/Data/.test(role)) return Database;
  if (/ML/.test(role)) return Brain;
  if (/Security|Cyber|Test/.test(role)) return ShieldCheck;
  return Code2;
}
export function RoleGuide() {
  const { v, go, inspect, exploreRole } = useOS();
  const ideas: Suggestion[] = v.recommendations || [];
  return (
    <section className="roleGuide" aria-label="Suggested roles">
      <div className="between">
        <h2>Roles to explore</h2>
        <button className="link" onClick={() => go(3)}>
          Check a job description <ArrowRight />
        </button>
      </div>
      {ideas.length ? (
        <>
          <p>
            Based on skills in your resume. Each role uses an example skill
            list. Check the actual job before applying.
          </p>
          <div className="roleCards">
            {ideas.map(({ role, matched, missing, line, demonstrated }) => {
              const Icon = icon(role);
              return (
                <article key={role}>
                  <header>
                    <span>
                      <Icon />
                    </span>
                    <h3>{role}</h3>
                  </header>
                  <div className="roleCount">
                    <span aria-hidden="true">
                      {[...matched, ...missing].map((label, i) => (
                        <i
                          key={label}
                          className={i < matched.length ? "found" : ""}
                        />
                      ))}
                    </span>
                    {matched.length} of {matched.length + missing.length} skills
                  </div>
                  <p>
                    <b>Found</b> {matched.join(", ")}
                  </p>
                  <p>
                    {missing.length ? (
                      <>
                        <b>Not listed</b> {missing.join(", ")}
                      </>
                    ) : (
                      <>
                        <b>Next</b> Show these skills in a recent project.
                      </>
                    )}
                  </p>
                  <div className="between">
                    <button
                      className="link"
                      aria-label={"View evidence for " + role}
                      onClick={() => inspect(line)}
                    >
                      <FileSearch />
                      {demonstrated ? "See example" : "See line " + (line + 1)}
                    </button>
                    <button
                      aria-label={"Explore " + role}
                      onClick={() => exploreRole(role)}
                    >
                      Explore <ArrowRight />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <p>
          There isn’t enough overlap with the available technology roles yet.
          Compare a job description from your field or add the tools you’ve used
          in a project.
        </p>
      )}
    </section>
  );
}
