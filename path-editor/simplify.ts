import type { Point } from "../particle-tail/src/path";

// Iterative Ramer–Douglas–Peucker with squared distance to a finite segment.
export function simplify(points: Point[], epsilon: number) {
  if (points.length < 3 || epsilon === 0) return points.slice();
  const end = points.length - 1;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[end] = 1;
  const stack = [0, end];
  while (stack.length) {
    const right = stack.pop()!,
      left = stack.pop()!;
    const a = points[left],
      b = points[right];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len2 = dx * dx + dy * dy;
    let max = epsilon * epsilon,
      split = -1;
    for (let i = left + 1; i < right; i++) {
      const x = points[i].x - a.x,
        y = points[i].y - a.y;
      const t = len2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / len2)) : 0;
      const d = (x - dx * t) ** 2 + (y - dy * t) ** 2;
      if (d > max) {
        max = d;
        split = i;
      }
    }
    if (split >= 0) {
      keep[split] = 1;
      stack.push(left, split, split, right);
    }
  }
  return points.filter((_, i) => keep[i]);
}
