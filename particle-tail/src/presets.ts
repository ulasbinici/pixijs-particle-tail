import { Point } from "pixi.js";
import { cubicPath, motionPath } from "./path.js";
export const defaults = {
  version: 1,
  trailErase: false,
  eraseMs: 600,
  dimmer: false,
  dimPercent: 35,
  vignette: false,
  vignettePercent: 65,
  fadeOut: false,
  scaleDown: false,
  speed: 530,
  count: 320,
  spread: 160,
  size: 1,
  tail: 1280,
  brightness: 0.55,
  scale: 0.68,
  guide: false,
  palette: 0,
  start: 145,
  end: 580,
  path: [],
};

export type Preset = Omit<typeof defaults, "path"> & {
  colors?: string[];
  textures?: { star?: string; particles?: string[] };
  anchors?: number[][];
  path: number[][];
};
export const maxPoints = 10000;
export const limits = {
  eraseMs: [50, 3000, 10],
  dimPercent: [0, 100, 1],
  vignettePercent: [0, 100, 1],
  speed: [50, 2000, 10],
  count: [0, 1200, 1],
  spread: [0, 400, 1],
  size: [0.1, 3, 0.05],
  tail: [50, 1800, 10],
  brightness: [0, 1.5, 0.05],
  scale: [0.2, 1.5, 0.01],
} as const;

function valid(value: unknown): asserts value {
  if (!value) throw new Error("Invalid preset");
}
function within(n: unknown, min: number, max: number): n is number {
  return typeof n === "number" && n >= min && n <= max;
}
export function decode(data: unknown) {
  valid(data && typeof data === "object");
  const p = {
    trailErase: false,
    eraseMs: 600,
    dimmer: false,
    dimPercent: 35,
    vignette: false,
    vignettePercent: 65,
    ...data,
  } as Preset;
  const { trailErase, eraseMs, colors, textures } = p;
  valid(typeof trailErase === "boolean");
  if (colors !== undefined)
    valid(
      Array.isArray(colors) &&
        colors.length >= 2 &&
        colors.length <= 16 &&
        colors.every((c) => typeof c === "string" && /^#[\da-f]{6}$/i.test(c)),
    );
  if (textures !== undefined) {
    valid(textures && typeof textures === "object" && !Array.isArray(textures));
    const isPath = (v: unknown) => typeof v === "string" && v.trim().length > 0;
    valid(textures.star === undefined || isPath(textures.star));
    valid(
      textures.particles === undefined ||
        (Array.isArray(textures.particles) && textures.particles.every(isPath)),
    );
  }
  const { dimmer, dimPercent, vignette, vignettePercent } = p;
  valid(typeof dimmer === "boolean" && typeof vignette === "boolean");
  valid(p.version === 1 && typeof p.guide === "boolean");
  const { fadeOut = false, scaleDown = false } = p;
  valid(typeof fadeOut === "boolean" && typeof scaleDown === "boolean");
  for (const key of Object.keys(limits) as Array<keyof typeof limits>) {
    const [min, max] = limits[key];
    valid(within(p[key], min, max));
  }
  valid(
    Number.isInteger(p.count) &&
      Number.isInteger(p.palette) &&
      within(p.palette, 0, 2),
  );
  valid(within(p.start, -1080, 2160) && within(p.end, -1080, 2160));
  valid(
    Array.isArray(p.path) && p.path.length <= maxPoints && p.path.length !== 1,
  );
  const points = p.path.map((pair) => {
    valid(
      Array.isArray(pair) &&
        pair.length === 2 &&
        within(pair[0], 0, 1920) &&
        within(pair[1], 0, 1080),
    );
    return new Point(pair[0], pair[1]);
  });
  if (p.anchors !== undefined) {
    valid(
      !points.length &&
        Array.isArray(p.anchors) &&
        p.anchors.length >= 2 &&
        p.anchors.length <= 100,
    );
    for (const a of p.anchors)
      valid(
        Array.isArray(a) &&
          a.length === 6 &&
          a.every((v, i) => within(v, 0, i % 2 ? 1080 : 1920)),
      );
  }
  const route = p.anchors
    ? cubicPath(p.anchors)
    : points.length
      ? motionPath(points)
      : undefined;
  valid(!route || route.length >= 20);
  const {
    speed,
    count,
    spread,
    size,
    tail,
    brightness,
    scale,
    guide,
    palette,
    start,
    end,
  } = p;
  return {
    textures,
    values: {
      trailErase,
      eraseMs,
      colors: colors?.slice(),
      dimmer,
      dimPercent,
      vignette,
      vignettePercent,
      fadeOut,
      scaleDown,
      speed,
      count,
      spread,
      size,
      tail,
      brightness,
      scale,
      guide,
    },
    palette,
    start,
    end,
    route,
  };
}
