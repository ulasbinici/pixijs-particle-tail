import { Texture } from "pixi.js";

type Ctx = CanvasRenderingContext2D;
export function paint(w: number, h: number, draw: (ctx: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  return Texture.from(canvas, true);
}
function ramp(g: CanvasGradient, ...colors: string[]) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function light(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = ramp(
    c.createRadialGradient(x, y, 0, x, y, r),
    color,
    color + "00",
  );
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
export function star(c: Ctx) {
  c.translate(128, 128);
  const p = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      r = i % 2 ? 65 : 125;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const [x, y] = p[i],
      t = i % 2 ? 0.13 : 0.29;
    const near = ([u, v]: number[]): [number, number] => [
      x + (u - x) * t,
      y + (v - y) * t,
    ];
    c.lineTo(...near(p[(i + 9) % 10]));
    c.quadraticCurveTo(x, y, ...near(p[(i + 1) % 10]));
  }
  c.closePath();
  c.shadowBlur = 18;
  c.shadowColor = "#ffb51b";
  c.fillStyle = ramp(
    c.createLinearGradient(0, -95, 18, 95),
    "#fffde0",
    "#fff465",
    "#ffcf27",
    "#ff8a12",
  );
  c.lineWidth = 6;
  c.strokeStyle = "#fff8a1";
  c.stroke();
  c.fill();
  c.clip();
  light(c, -18, -26, 84, "#ffffeb");
  c.fillStyle = "#fffffe";
  c.beginPath();
  c.ellipse(-57, -23, 14, 6, -0.25, 0, 7);
  c.fill();
}
export const halo = (c: Ctx) => light(c, 128, 128, 128, "#ffffff");
export function spark(c: Ctx) {
  light(c, 64, 64, 64, "#fff090");
  c.fillStyle = "white";
  c.translate(64, 64);
  c.beginPath();
  c.moveTo(0, -53);
  for (let i = 0; i < 4; i++) {
    c.bezierCurveTo(6, -12, 10, -6, 53, 0);
    c.rotate(Math.PI / 2);
  }
  c.fill();
}
export function ribbon(colors: string[], taper: number) {
  const base = Math.min(taper, 100);
  const extra = Math.max(0, taper - 100) * 1.06;
  const center = 64 + Math.ceil(extra / 2);
  return paint(1024, center * 2, (c) => {
    for (let x = 0; x < 1024; x++) {
      const t = x / 1024,
        profile = taper > 0 ? 12 + 106 * (1 - t) : 6 + 78 * Math.sin(t * 2.55),
        w = 64 + ((profile - 64) * Math.abs(base)) / 100 + extra * (1 - t);
      c.globalAlpha = t ** (0.535 - 0.00115 * base);
      c.fillStyle = ramp(
        c.createLinearGradient(0, center - w / 2, 0, center + w / 2),
        ...colors,
      );
      c.fillRect(x, center - w / 2, 1, w);
      c.fillStyle = "#ffffff66";
      for (const f of [-0.45, -0.16, 0.17, 0.45])
        c.fillRect(x, center + w * f, 1, 2);
    }
  });
}
