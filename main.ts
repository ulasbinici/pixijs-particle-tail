import { parseTemplate } from "./path-editor/shapes";
import { imagePicker } from "./images";

import { download } from "./download";
import {
  ParticleTail,
  decode,
  limits,
  palettes,
} from "./particle-tail/src/index";
import preset from "./preset.json";
import { Assets, Application, Texture, Sprite, Point } from "pixi.js";
import { GUI } from "dat.gui";
const initial = decode(preset);
const app = new Application();
await app.init({ width: 1920, height: 1080, antialias: true });
const main = document.querySelector("main")!;
main.prepend(app.canvas);
function resize() {
  if (main.classList.contains("preview")) return;
  const a = innerWidth / 1920,
    b = innerHeight / 1080;
  const s = Math.min(Math.max(a, b), Math.min(a, b) / 0.9);
  main.style.width = Math.min(innerWidth, 1920 * s) + "px";
  main.style.height = Math.min(innerHeight, 1080 * s) + "px";
  const overlay = document.getElementById("guide")!;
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
const guide = document.querySelector<SVGPathElement>("#guide path")!;
const studio = document.querySelector("iframe")!;
const origin = location.origin;
let start = initial.start,
  end = initial.end,
  palette = initial.palette;
let route = initial.route;
let template = parseTemplate((preset as { template?: unknown }).template);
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
  edit() {
    openStudio();
  },
  resetPath() {
    template = undefined;
    route = undefined;
    start = 145;
    end = 580;
    showGuide();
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
    smoothing: route?.smoothing,
    anchors: route?.anchors,
    path: route?.anchors ? [] : (route?.stroke.map((p) => [p.x, p.y]) ?? []),
  });
  pause(false);
}
app.ticker.add(({ deltaMS }) => {
  if (!paused && studio.hidden) effect.advance(deltaMS);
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
gui.add(tools, "edit").name("Path Studio");
gui.add(settings, "guide").name("Show path").onChange(showGuide);
gui.add(tools, "resetPath").name("Reset path");
gui.add(settings, "fadeOut").name("Fade out").onChange(draw);
gui.add(settings, "scaleDown").name("Scale down").onChange(draw);
gui
  .add(settings, "taper", ...limits.taper)
  .name("Taper (%)")
  .onChange(draw);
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
  let d = "";
  if (settings.guide) {
    const length = route?.length ?? 1920;
    for (let i = 0; i < length; i += Math.max(4, length / 10000)) {
      sample(i, pos);
      d += (i ? "L" : "M") + pos.x + " " + pos.y;
    }
    sample(length, pos);
    d += "L" + pos.x + " " + pos.y;
  }
  guide.setAttribute("d", d);
}
app.canvas.onpointerdown = (e: PointerEvent) => {
  if (e.button !== 0) return;
  const r = app.canvas.getBoundingClientRect(),
    u = (e.clientX - r.left) / r.width;
  template = undefined;
  route = undefined;
  start =
    ((e.clientY - r.top) * 1080) / r.height -
    255 * Math.sin(u * Math.PI) -
    350 * u;
  end = start + 350;
  showGuide();
  replay();
};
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
function applyPreset(preset: typeof initial, meta?: unknown) {
  template = parseTemplate(meta);
  Object.assign(settings, preset.values);
  start = preset.start;
  end = preset.end;
  route = preset.route;
  palette = preset.palette;
  rebuildColors();
  showGuide();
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
    const config = JSON.parse(await file.text());
    if (config.version === undefined && Array.isArray(config.path)) {
      applyPath(config);
    } else applyPreset(decode(config), config.template);
  } catch {
    alert(
      "Could not load this preset. Choose a valid Shooting Star JSON file under 2 MB.",
    );
  }
};
const actions = {
  exportPreset() {
    const config = { ...effect.exportConfig(), template };
    download(config);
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

let ready = false;
function openStudio() {
  studio.hidden = false;
  gui.domElement.style.display = "none";
  if (!studio.hasAttribute("src")) studio.src = "./path.html";
  if (ready) {
    const config = effect.exportConfig();
    studio.contentWindow!.postMessage(
      {
        action: "open",
        data: {
          template,
          path: config.path,
          anchors: config.anchors,
          smoothing: config.smoothing,
        },
      },
      origin,
    );
    studio.focus();
  }
}
button("pen").onclick = openStudio;
window.addEventListener("message", (event) => {
  if (
    event.source !== studio.contentWindow ||
    event.origin !== origin ||
    studio.hidden
  )
    return;
  const { action, data } = event.data;
  if (action === "viewport") {
    main.classList.add("preview");
    const [top, right, bottom, left] = data.clip;
    main.style.clipPath =
      "inset(" +
      [
        top - data.y,
        data.x + data.width - right,
        data.y + data.height - bottom,
        left - data.x,
      ]
        .map((n) => Math.max(0, n) + "px")
        .join(" ") +
      ")";
    Object.assign(main.style, {
      left: data.x + "px",
      top: data.y + "px",
      width: data.width + "px",
      height: data.height + "px",
    });
    return;
  }
  if (action === "ready") {
    ready = true;
    openStudio();
    return;
  }
  if (action === "apply") {
    applyPath(data);
  } else if (action !== "cancel") return;
  studio.hidden = true;
  main.classList.remove("preview");
  main.style.clipPath = "";
  main.style.left = main.style.top = "";
  resize();
  gui.domElement.style.display = "";
});

function applyPath(data: {
  template?: unknown;
  path: number[][];
  anchors?: number[][];
  smoothing?: number;
}) {
  const next = decode({
    ...preset,
    path: data.path,
    anchors: data.anchors,
    smoothing: data.smoothing,
  }).route;
  if (!next) throw new Error("Empty path");
  template = parseTemplate(data.template);
  route = next;
  showGuide();
  replay();
}
