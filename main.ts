import { imagePicker } from "./images";
import { curveEditor } from "./curve";
import { download } from "./download";
import {
  ParticleTail,
  decode,
  limits,
  maxPoints,
  motionPath,
  palettes,
} from "./particle-tail/src/index";
import preset from "./preset.json";
import { Assets, Application, Graphics, Texture, Sprite, Point } from "pixi.js";
import { GUI } from "dat.gui";
const initial = decode(preset);
const app = new Application();
await app.init({ width: 1920, height: 1080, antialias: true });
const main = document.querySelector("main")!;
main.prepend(app.canvas);
function resize() {
  const a = innerWidth / 1920,
    b = innerHeight / 1080;
  const s = Math.min(Math.max(a, b), Math.min(a, b) / 0.9);
  main.style.width = Math.min(innerWidth, 1920 * s) + "px";
  main.style.height = Math.min(innerHeight, 1080 * s) + "px";
  const overlay = document.getElementById("curveLayer")!;
  overlay.style.width = 1920 * s + "px";
  overlay.style.height = 1080 * s + "px";
  app.canvas.style.width = 1920 * s + "px";
  app.canvas.style.height = 1080 * s + "px";
}
window.addEventListener("resize", resize);
resize();
const defaultBackground = await Assets.load<Texture>("/bg_main.png");
const background = app.stage.addChild(new Sprite(defaultBackground));
background.anchor.set(0.5);
background.position.set(960, 540);
const effect = app.stage.addChild(new ParticleTail(preset));
await effect.ready;
if (!initial.route) effect.advance((1560 / initial.values.speed) * 1000);
const settings = effect.settings;
const draw = () => effect.refresh();
const guide = app.stage.addChild(new Graphics());
let start = initial.start,
  end = initial.end,
  palette = initial.palette;
let route = initial.route;
let stroke: Point[] = [],
  pointer: number | undefined;
const pos = new Point();
function sample(d: number, out: Point) {
  if (route) return route.sample(d, out);
  const u = d / 1920;
  out.set(d, start + (end - start) * u + 255 * Math.sin(u * Math.PI));
}
let paused = false;
const play = document.getElementById("play")!;
function pause(value: boolean) {
  paused = value;
  play.title = value ? "Play" : "Pause";
  play.innerHTML =
    '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="' +
    (value ? "M6 3L21 12L6 21Z" : "M5 3H10V21H5ZM14 3H19V21H14Z") +
    '"/></svg>';
}
pause(false);
play.onclick = () => pause(!paused);

const tools = {
  drawMode: false,
  resetPath() {
    route = undefined;
    start = 145;
    end = 580;
    setMode(false);
    replay();
  },
};
function replay(textures?: typeof initial.textures) {
  effect.setConfig({
    ...settings,
    textures,
    start,
    end,
    palette,
    anchors: route?.anchors,
    path: route?.anchors ? [] : (route?.stroke.map((p) => [p.x, p.y]) ?? []),
  });
  pause(false);
}
app.ticker.add(({ deltaMS }) => {
  if (!paused && pointer === undefined && guide.visible)
    effect.advance(deltaMS);
});
const button = (id: string) => document.getElementById(id)!;
button("reset").onclick = () => replay();
button("color").onclick = () => selectPalette((palette + 1) % palettes.length);
function updateSwatch() {
  document.querySelector("i")!.style.background =
    "conic-gradient(" + (settings.colors ?? palettes[palette]).join(",") + ")";
}
function selectPalette(index: number) {
  palette = index;
  effect.setPalette(index);
  rebuildColors();
}
button("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();

GUI.TEXT_OPEN = "Open controls";
GUI.TEXT_CLOSED = "Close controls";
const gui = new GUI({ width: 268 });
gui.add(settings, "speed", ...limits.speed).name("Speed (px/s)");
gui
  .add(settings, "count", ...limits.count)
  .name("Particle count")
  .onChange(draw);
gui
  .add(settings, "tail", ...limits.tail)
  .name("Trail length")
  .onChange(draw);
gui.add(tools, "drawMode").name("Draw path").listen().onChange(setMode);
gui.add(settings, "guide").name("Show path").onChange(showGuide);
gui.add(tools, "resetPath").name("Reset path");
gui.add(settings, "fadeOut").name("Fade out").onChange(draw);
gui.add(settings, "scaleDown").name("Scale down").onChange(draw);
gui.add(settings, "trailErase").name("Trail erase").onChange(draw);
gui
  .add(settings, "eraseMs", ...limits.eraseMs)
  .name("Erase (ms)")
  .onChange(draw);
const shading = gui.addFolder("Background effects");
shading.add(settings, "dimmer").name("Dimmer").onChange(draw);
shading
  .add(settings, "dimPercent", ...limits.dimPercent)
  .name("Dimmer %")
  .onChange(draw);
shading.add(settings, "vignette").name("Vignette").onChange(draw);
shading
  .add(settings, "vignettePercent", ...limits.vignettePercent)
  .name("Vignette %")
  .onChange(draw);
const effects = gui.addFolder("Appearance");
effects
  .add(settings, "spread", ...limits.spread)
  .name("Spread")
  .onChange(draw);
effects
  .add(settings, "size", ...limits.size)
  .name("Particle size")
  .onChange(draw);
effects
  .add(settings, "scale", ...limits.scale)
  .name("Star size")
  .onChange(draw);
effects
  .add(settings, "brightness", ...limits.brightness)
  .name("Glow")
  .onChange(draw);
if (innerWidth < 700 || innerHeight < 450) gui.close();
function showGuide() {
  guide.clear();
  if (!settings.guide) return;
  const length = route?.length ?? 1920;
  for (let d = 0; d <= length; d += 4) {
    sample(d, pos);
    if (d === 0) guide.moveTo(pos.x, pos.y);
    else guide.lineTo(pos.x, pos.y);
  }
  guide.stroke({ color: 0xffffff, width: 3, alpha: 0.55 });
}
function setMode(value: boolean) {
  tools.drawMode = value;
  button("pen").setAttribute("aria-pressed", String(value));
  document.querySelector("output")!.hidden = !value;
  if (value) gui.close();
  pointer = undefined;
  stroke = [];
  showGuide();
}
button("pen").onclick = () => setMode(!tools.drawMode);
const canvas = app.canvas;
function locationOf(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return new Point(
    Math.max(0, Math.min(1920, ((e.clientX - r.left) * 1920) / r.width)),
    Math.max(0, Math.min(1080, ((e.clientY - r.top) * 1080) / r.height)),
  );
}
canvas.onpointerdown = (e: PointerEvent) => {
  if (pointer !== undefined || e.button !== 0) return;
  const p = locationOf(e);
  if (!tools.drawMode) {
    route = undefined;
    const u = p.x / 1920;
    start = p.y - 255 * Math.sin(u * Math.PI) - 350 * u;
    end = start + 350;
    showGuide();
    replay();
    return;
  }
  pointer = e.pointerId;
  canvas.setPointerCapture(pointer);
  stroke = [p];
  guide.clear();
};
canvas.onpointermove = (e: PointerEvent) => {
  if (pointer !== e.pointerId) return;
  const p = locationOf(e),
    last = stroke[stroke.length - 1];
  if (stroke.length >= maxPoints || Math.hypot(p.x - last.x, p.y - last.y) < 6)
    return;
  stroke.push(p);
  guide
    .moveTo(last.x, last.y)
    .lineTo(p.x, p.y)
    .stroke({ width: 5, color: 0xffffff, cap: "round" });
};
canvas.onpointerup = (e: PointerEvent) => {
  if (pointer !== e.pointerId) return;
  const p = locationOf(e),
    last = stroke[stroke.length - 1];
  if (stroke.length < maxPoints && !last.equals(p)) stroke.push(p);
  pointer = undefined;
  if (stroke.length < 2) {
    showGuide();
    return;
  }
  const next = motionPath(stroke);
  if (next.length < 20) {
    showGuide();
    return;
  }
  route = next;
  setMode(false);
  replay();
};
canvas.onpointercancel = (e: PointerEvent) => {
  if (pointer === e.pointerId) setMode(false);
};
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setMode(false);
});

const colorFolder = gui.addFolder("Trail colors");
const controls: ReturnType<GUI["addColor"]>[] = [];
function rebuildColors() {
  for (const c of controls.splice(0)) colorFolder.remove(c);
  const stops = [...(settings.colors ?? palettes[palette])];
  stops.forEach((_, i) => {
    const controller = colorFolder
      .addColor(stops, String(i))
      .name("Color " + (i + 1));
    controller.onChange(() => {
      settings.colors = stops.slice();
      updateSwatch();
      draw();
    });
    controls.push(controller);
  });
  updateSwatch();
}
rebuildColors();
showGuide();
function applyPreset(preset: typeof initial) {
  Object.assign(settings, preset.values);
  start = preset.start;
  end = preset.end;
  route = preset.route;
  palette = preset.palette;
  rebuildColors();
  setMode(false);
  gui.updateDisplay();
  effects.updateDisplay();
  shading.updateDisplay();
  replay(preset.textures);
  effect.ready.catch(() => alert("Unable to load one or more textures."));
}
const picker = document.createElement("input");
picker.type = "file";
picker.accept = ".json,application/json";
picker.onchange = async () => {
  const file = picker.files?.[0];
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error("File too large");
    applyPreset(decode(JSON.parse(await file.text())));
  } catch {
    alert(
      "Could not load this preset. Choose a valid Shooting Star JSON file under 2 MB.",
    );
  }
};
const actions = {
  exportPreset() {
    download(effect.exportConfig());
  },
  importPreset() {
    picker.value = "";
    picker.click();
  },
  restore() {
    applyPreset(initial);
  },
};
const presets = gui.addFolder("Presets");
presets.add(actions, "exportPreset").name("Export JSON");
presets.add(actions, "importPreset").name("Import JSON");
presets.add(actions, "restore").name("Restore defaults");

const images = gui.addFolder("Local images");
const resetBackground = imagePicker(
  images,
  "Background",
  false,
  ([texture]) => {
    background.texture = texture ?? defaultBackground;
    background.scale.set(
      Math.max(
        1920 / background.texture.width,
        1080 / background.texture.height,
      ),
    );
  },
);
const resetStar = imagePicker(images, "Star", false, ([texture]) =>
  effect.setStar(texture),
);
const resetParticles = imagePicker(images, "Particles", true, (textures) =>
  effect.setParticles(textures),
);
images
  .add(
    {
      reset() {
        resetBackground();
        resetStar();
        resetParticles();
      },
    },
    "reset",
  )
  .name("Reset images");

let reopen = false;
const editCurve = curveEditor(
  (next) => {
    route = next;
    showGuide();
    replay();
  },
  () => {
    effect.animationVisible = true;
    guide.visible = true;
    gui.domElement.style.display = "";
    if (reopen) gui.open();
  },
);
button("curve").onclick = () => {
  setMode(false);
  reopen = !gui.closed;
  gui.close();
  gui.domElement.style.display = "none";
  effect.animationVisible = false;
  guide.visible = false;
  editCurve(route?.anchors);
};
