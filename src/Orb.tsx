import { useRef, type RefObject } from "react";
import { useVisibleCanvas } from "./core";
export type AudioFeed = {
  node: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  bins: Uint8Array<ArrayBuffer>;
};
export default function Orb({
  phase,
  feed,
}: {
  phase: string;
  feed: RefObject<AudioFeed | null>;
}) {
  const level = useRef(0);
  const canvas = useVisibleCanvas((c, t, w, h) => {
    if (!w || !h) return;
    const a = feed.current,
      live = phase === "listening" && a;
    let rms = 0;
    if (live) {
      a.node.getFloatTimeDomainData(a.samples);
      a.node.getByteFrequencyData(a.bins);
      for (const v of a.samples) rms += v * v;
      rms = Math.sqrt(rms / a.samples.length);
    }
    level.current = live
      ? level.current * 0.65 + Math.min(1, rms * 7) * 0.35
      : 0;
    const energy = live
      ? level.current
      : phase === "speaking"
        ? 0.24 + 0.14 * Math.sin(t * 9)
        : phase === "thinking"
          ? 0.18
          : 0;
    const speed = phase === "thinking" ? 1.45 : 0.3,
      dark = phase === "error",
      tone = dark ? "191,82,91" : "206,152,144";
    const small = w < 490 || (navigator.hardwareConcurrency || 4) < 4;
    const x = w / 2,
      y = h / 2,
      R =
        Math.min(w * 0.292, h * 0.332) *
        (1 + energy * 0.105 + Math.sin(t * 1.65) * 0.018);
    const tau = Math.PI * 2;
    c.save();
    c.translate(x, y);
    const radial = (r: number, stops: [number, string][]) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      stops.forEach(([p, color]) => g.addColorStop(p, color));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.fill();
    };
    radial(R * 1.62, [
      [0, "rgba(" + tone + ",.15)"],
      [0.62, "rgba(" + tone + ",.15)"],
      [1, "rgba(" + tone + ",0)"],
    ]);
    // Live spectrum bars use analyser bins. Other phases are stylized activity indicators.
    for (let i = 0; i < w / 2; i += 4) {
      const f = i / (w / 2),
        bin = live
          ? a.bins[Math.floor(f * f * (a.bins.length * 0.66))] / 255
          : 0;
      const v = live
        ? bin * (0.45 + energy)
        : (0.08 + energy) *
          (0.62 +
            Math.sin(i * 0.21 + t * 2) * 0.28 +
            Math.sin(i * 0.77 + t * 4) * 0.1);
      const extent = 1 + v * h * 0.32 * (1 - f * 0.8);
      c.fillStyle = "rgba(" + tone + "," + (1 - f) * 0.76 + ")";
      for (const sign of [-1, 1])
        c.fillRect(sign * i, -extent, 1.6, 2 * extent);
    }
    radial(R, [
      [0, "#16141d"],
      [0.55, "#31222d"],
      [0.84, "#51343f"],
      [0.99, "rgba(" + tone + ",.56)"],
      [1, "#ecd0bf"],
    ]);
    c.globalCompositeOperation = "lighter";
    // Rotating 3D surface; the projected curves brighten toward the silhouette.
    const rot = t * speed,
      cr = Math.cos(rot),
      sr = Math.sin(rot);
    for (let j = 0; j < (small ? 26 : 44); j++) {
      const lat = (j / (small ? 25 : 43) - 0.5) * Math.PI;
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const angle = (i * tau) / 120,
          p =
            lat +
            0.067 * Math.sin(angle * 3 + rot + lat * 6) +
            0.031 * Math.sin(angle * 7 - t + lat * 8);
        const radius =
          R * (0.985 + 0.024 * Math.sin(angle * 4 + lat * 5 + t * 2 + energy));
        const u = Math.cos(p) * Math.sin(angle),
          v = Math.sin(p),
          z = Math.cos(p) * Math.cos(angle);
        const xx = u * cr + z * sr,
          zz = z * cr - u * sr,
          yy = v * 0.92 - zz * 0.392;
        const px = radius * (xx * 0.88 - yy * 0.475),
          py = radius * (xx * 0.475 + yy * 0.88);
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.strokeStyle = "rgba(" + tone + "," + (j % 6 === 0 ? 0.31 : 0.11) + ")";
      c.lineWidth = 0.74;
      c.stroke();
    }
    for (let k = 0; k < (small ? 6 : 10); k++) {
      const phaseAngle = t * (0.34 + k * 0.013) + k * 0.851;
      c.beginPath();
      for (let i = 0; i <= 250; i++) {
        const angle = (i / 250) * tau;
        const plasma =
          Math.sin(5 * angle + phaseAngle * 4) * 0.044 +
          Math.sin(13 * angle - 2 * t + k) * 0.017 +
          Math.sin(39 * angle + phaseAngle) * 0.009 +
          Math.sin(79 * angle - k + t * 6) * 0.005;
        const r =
          R *
          (1 + plasma * (0.8 + energy) + 0.025 * Math.cos(angle * 2 + k + rot));
        c.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      c.strokeStyle =
        k === 1 || (phase === "listening" && k % 3 === 0)
          ? "rgba(174,69,80,.68)"
          : k % 3
            ? "rgba(" + tone + ",.4)"
            : "rgba(165,158,175,.39)";
      c.lineWidth = k % 3 ? 0.7 : 1.25;
      c.stroke();
    }
    for (let i = 0; i < (small ? 200 : 530); i++) {
      const a = i * 2.39996 + rot * (i % 2 ? 1 : -1),
        z = 1 - (2 * (i + 0.5)) / (small ? 200 : 530),
        r = R * Math.sqrt(1 - z * z);
      const factor = i % 5 === 0 ? 1.32 + 0.19 * Math.sin(t + i) : 0.99;
      const u = Math.cos(a) * r * factor,
        v = Math.sin(a) * r * factor;
      c.fillStyle =
        i % 13 === 0
          ? "rgba(185,86,94,.89)"
          : "rgba(" + tone + "," + (0.48 + 0.36 * Math.sin(2 * t + i)) + ")";
      c.fillRect(u, v, 1 + (i % 3) * 0.5, 1 + (i % 3) * 0.5);
    }
    c.restore();
  });
  return <canvas ref={canvas} aria-hidden="true" className="orbCanvas" />;
}
