import { useOS } from "./core";
export function Trend() {
  const { s, v, reload, run } = useOS();
  const versions = [...s.versions].reverse();
  return (
    <>
      <svg className="trend" viewBox="0 0 300 75">
        <polyline
          points={versions
            .map((x, i) =>
              [
                10 + (280 * i) / Math.max(1, versions.length - 1),
                68 - x.score * 0.6,
              ].join(","),
            )
            .join(" ")}
        />
        {versions.map((x, i) => (
          <circle
            key={i}
            cx={10 + (280 * i) / Math.max(1, versions.length - 1)}
            cy={68 - x.score * 0.6}
            r={x.id === v.id ? 5 : 3}
            onClick={() => run(() => reload(x.id))}
          >
            <title>
              {x.name} · {x.score}
            </title>
          </circle>
        ))}
      </svg>
      {s.versions.slice(0, 3).map((x) => (
        <button
          className="list"
          onClick={() => run(() => reload(x.id))}
          key={x.id}
        >
          {x.name}
          <code>{x.score}/100</code>
        </button>
      ))}
    </>
  );
}
