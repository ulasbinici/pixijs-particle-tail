export class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

// Round corners twice, preserving the two ends of the stroke.
export function motionPath(
  stroke: Point[],
  anchors?: number[][],
  smoothing?: number,
) {
  let path =
    smoothing === undefined ? stroke : interpolate(stroke, smoothing / 100);
  for (
    let pass = 0;
    pass < (anchors || smoothing !== undefined ? 0 : 2);
    pass++
  ) {
    const result = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      for (const t of [0.25, 0.75])
        result.push(new Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
    }
    result.push(path[path.length - 1]);
    path = result;
  }
  const distances = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    distances.push(distances[i - 1] + Math.hypot(a.x - b.x, a.y - b.y));
  }
  const length = distances[distances.length - 1];
  function sample(
    distance: number,
    out: { set(x: number, y: number): unknown },
  ) {
    let lo = 0,
      hi = path.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (distances[mid] < distance) lo = mid;
      else hi = mid;
    }
    const a = path[lo],
      b = path[hi];
    const t =
      (Math.max(0, Math.min(length, distance)) - distances[lo]) /
      (distances[hi] - distances[lo] || 1);
    out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  }
  return { length, sample, stroke, anchors, smoothing, samples: path };
}

// Each anchor stores its position, incoming handle and outgoing handle.
export function cubicPath(anchors: number[][]) {
  const points = [new Point(anchors[0][0], anchors[0][1])];
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1],
      b = anchors[i];
    for (let j = 1; j <= 96; j++) {
      const t = j / 96,
        u = 1 - t;
      const axis = (k: number) =>
        u ** 3 * a[k] +
        3 * u * u * t * a[k + 4] +
        3 * u * t * t * b[k + 2] +
        t ** 3 * b[k];
      points.push(new Point(axis(0), axis(1)));
    }
  }
  return motionPath(points, anchors);
}

// Centripetal Catmull–Rom expressed as cubic Hermite segments.
// Blend with the straight chord for lower smoothing values.
function interpolate(stroke: Point[], amount: number) {
  if (amount === 0 || stroke.length < 3) return stroke;
  const points = stroke.filter(
    (p, i) => i === 0 || p.x !== stroke[i - 1].x || p.y !== stroke[i - 1].y,
  );
  if (points.length < 3) return stroke;
  const knots = points.map((p, i) =>
    i ? Math.sqrt(Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y)) : 0,
  );
  const tangent = points.map((p, i) => {
    const a = points[i - 1],
      b = points[i + 1];
    const l = knots[i],
      r = knots[i + 1];
    function slope(k: "x" | "y") {
      if (!a) return (b[k] - p[k]) / r;
      if (!b) return (p[k] - a[k]) / l;
      return (((p[k] - a[k]) * r) / l + ((b[k] - p[k]) * l) / r) / (l + r);
    }
    return new Point(slope("x"), slope("y"));
  });
  const samples = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      h = knots[i];
    const steps = Math.min(48, Math.max(3, Math.ceil((h * h) / 8)));
    for (let j = 1; j < steps; j++) {
      const t = j / steps,
        u = 1 - t;
      function axis(k: "x" | "y") {
        const linear = a[k] * u + b[k] * t;
        const curve =
          a[k] * u * u * (1 + 2 * t) +
          b[k] * t * t * (1 + 2 * u) +
          h * u * t * (u * tangent[i - 1][k] - t * tangent[i][k]);
        return linear + amount * (curve - linear);
      }
      samples.push(new Point(axis("x"), axis("y")));
    }
    samples.push(b);
  }
  return samples;
}
