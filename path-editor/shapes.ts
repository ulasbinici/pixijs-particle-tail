type Values = Record<string, number>;
type Spec = [
  label: string,
  min: number,
  max: number,
  step: number,
  initial: number,
];
type Shape = {
  fields: Record<string, Spec>;
  steps: (p: Values) => number;
  point: (t: number, p: Values) => number[];
};
export type Template = {
  transform?: [number, number, number, number];
  name: string;
  params: Values;
  reversed?: boolean;
  tolerance?: number;
};
const tau = 2 * Math.PI;
const width: Spec = ["Width (px)", 200, 1800, 10, 1660];
const phase: Spec = ["Phase (°)", -180, 180, 5, 0];
const amplitude: Spec = ["Amplitude (px)", 20, 490, 5, 300];
const steps = (p: Values) => Math.max(80, Math.ceil(32 * p.repeat));
export const shapes: Record<string, Shape> = {
  Spiral: {
    fields: {
      turns: ["Turns", 0.25, 12, 0.25, 2.5],
      diameter: ["Diameter (px)", 160, 1040, 10, 910],
      inner: ["Inner radius (%)", 0, 90, 1, 10],
      angle: ["Rotation (°)", -180, 180, 5, 0],
    },
    steps: (p) => Math.max(80, Math.ceil(32 * p.turns)),
    point(t, p) {
      const r = p.diameter * 0.5 * (t + ((1 - t) * p.inner) / 100),
        a = tau * (t * p.turns + p.angle / 360);
      return [960 + r * Math.cos(a), 540 + r * Math.sin(a)];
    },
  },
  Wave: {
    fields: {
      repeat: ["Repeat", 0.5, 12, 0.25, 2],
      wavelength: ["Wavelength (px)", 100, 1800, 1, 830],
      amplitude,
      phase,
    },
    steps,
    point: (t, p) => [
      960 + (t - 0.5) * p.repeat * p.wavelength,
      540 + p.amplitude * Math.sin(tau * (p.repeat * t + p.phase / 360)),
    ],
  },
  Arc: {
    fields: {
      width,
      height: ["Height (px)", -960, 960, 10, 640],
      peak: ["Peak position (%)", 10, 90, 1, 50],
    },
    steps: () => 80,
    point(t, p) {
      const peak = p.peak / 100;
      const u = t < peak ? t / peak : (1 - t) / (1 - peak);
      return [
        960 + (t - 0.5) * p.width,
        540 + p.height * (0.5 - Math.sin((u * Math.PI) / 2)),
      ];
    },
  },
  Swirl: {
    fields: {
      repeat: ["Loops", 0.5, 8, 0.25, 1.5],
      radius: ["Loop width (px)", 80, 960, 10, 690],
      height: ["Loop height (px)", 80, 980, 10, 650],
      phase,
    },
    steps,
    point(t, p) {
      const a = tau * (p.repeat * t + p.phase / 360);
      return [
        960 + 1600 * (t - 0.5) + p.radius * 0.5 * Math.sin(a),
        540 - p.height * 0.5 * Math.cos(a),
      ];
    },
  },
  Zigzag: {
    fields: {
      repeat: ["Peaks", 1, 24, 1, 3],
      width,
      amplitude,
      skew: ["Peak position (%)", 10, 90, 1, 50],
    },
    steps: (p) => 2 * p.repeat,
    point(t, p) {
      const i = Math.round(t * 2 * p.repeat),
        odd = i % 2;
      return [
        960 + p.width * (t - 0.5 + (odd * (p.skew / 100 - 0.5)) / p.repeat),
        540 + p.amplitude * (odd ? -1 : 1),
      ];
    },
  },
  Sweep: {
    fields: {
      width,
      height: ["Height (px)", -960, 960, 10, 680],
      bend: ["Bend position (%)", 10, 90, 1, 50],
      ease: ["Curvature", 1, 5, 0.1, 1],
    },
    steps: () => 80,
    point(t, p) {
      const u =
        t < p.bend / 100 ? t / (p.bend / 100) : (1 - t) / (1 - p.bend / 100);
      return [
        960 + p.width * (t - 0.5),
        540 + p.height * (Math.sin((u * Math.PI) / 2) ** (2 * p.ease) - 0.5),
      ];
    },
  },
};
export function template(name: string): Template {
  return {
    name,
    params: Object.fromEntries(
      Object.entries(shapes[name].fields).map(([key, s]) => [key, s[4]]),
    ),
  };
}
export function parseTemplate(input: unknown): Template | undefined {
  if (!input || typeof input !== "object") return;
  const m = input as Template;
  if (typeof m.name !== "string" || !Object.hasOwn(shapes, m.name) || !m.params)
    return;
  const result = template(m.name);
  for (const [key, [, min, max]] of Object.entries(shapes[m.name].fields)) {
    const v = m.params[key];
    if (!Number.isFinite(v) || v < min || v > max) return;
    result.params[key] = v;
  }
  if (typeof m.reversed === "boolean") result.reversed = m.reversed;
  if (
    m.tolerance !== undefined &&
    Number.isFinite(m.tolerance) &&
    m.tolerance >= 0 &&
    m.tolerance <= 50
  )
    result.tolerance = m.tolerance;
  if (
    Array.isArray(m.transform) &&
    m.transform.length === 4 &&
    m.transform.every(Number.isFinite)
  )
    result.transform = m.transform;
  return result;
}
export function generate(m: Template) {
  const { params: p, name } = m,
    shape = shapes[name],
    n = shape.steps(p);
  const path = Array.from({ length: n + 1 }, (_, i) => shape.point(i / n, p));
  // Fit wide loops horizontally without distorting their vertical amplitude.
  const xs = path.map(([x]) => x),
    left = Math.min(...xs),
    right = Math.max(...xs);
  if (left < 60 || right > 1860) {
    const scale = Math.min(1, 1800 / (right - left));
    for (const point of path)
      point[0] = 960 + (point[0] - (left + right) / 2) * scale;
  }
  if (m.transform) {
    const [sx, sy, tx, ty] = m.transform;
    for (const p of path) {
      p[0] = p[0] * sx + tx;
      p[1] = p[1] * sy + ty;
    }
  }
  return m.reversed ? path.reverse() : path;
}
