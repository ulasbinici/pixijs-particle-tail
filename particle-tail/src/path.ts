import { Point } from "pixi.js";

// Round corners twice, preserving the two ends of the stroke.
export function motionPath(stroke: Point[], anchors?: number[][]) {
  let path = stroke;
  for (let pass = 0; pass < (anchors ? 0 : 2); pass++) {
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
  function sample(distance: number, out: Point) {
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
  return { length, sample, stroke, anchors };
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
