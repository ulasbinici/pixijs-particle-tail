import { Point, motionPath, cubicPath } from "../particle-tail/src/path";
import { simplify } from "./simplify";
import {
  shapes,
  generate,
  template,
  parseTemplate,
  type Template,
} from "./shapes";
type Data = {
  template?: Template;
  path: number[][];
  anchors?: number[][];
  smoothing?: number;
};
const el = (id: string) => document.getElementById(id)! as HTMLButtonElement;
const input = (id: string) => document.getElementById(id)! as HTMLInputElement;
const layer = document.querySelector<SVGSVGElement>("#curveLayer")!;
const note = document.querySelector("output")!;
const embedded = parent !== window;
document.body.classList.toggle("solo", !embedded);
el("cancel").hidden = el("apply").hidden = !embedded;
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
const line = (points: number[][]) =>
  points.length
    ? "M" + points.map((p) => p.slice(0, 2).join(" ")).join(" L")
    : "";
for (const name of Object.keys(shapes)) {
  const b = document.createElement("button");
  b.innerHTML =
    '<svg viewBox="0 0 1920 1080"><path stroke-width="60" d="' +
    line(generate(template(name))) +
    '"/></svg>' +
    name;
  b.dataset.shape = name;
  b.onclick = () => choose(name);
  el("shapes").append(b);
}
let data: Data = { path: [] },
  selected = -1,
  original: Data | undefined;
const history: Data[] = [];
let drag:
  | {
      id: number;
      x: number;
      y: number;
      action?: string;
      key: number;
      start: number[];
      before: Data;
    }
  | undefined;
const points = (d: Data) => d.path.map(([x, y]) => new Point(x, y));
const rows = () => data.anchors ?? data.path;
function geometry(d: Data) {
  if (d.anchors) return cubicPath(d.anchors);
  return motionPath(points(d), undefined, d.smoothing);
}
function remember(d = data) {
  history.push(structuredClone(d));
  if (history.length > 32) history.shift();
}
function replace(next: Data, save = true) {
  if (save) remember();
  data = next;
  selected = -1;
  original = undefined;
  input("smooth").value = String(data.smoothing ?? 85);
  render();
}
let zoom = 1;
let wide = false,
  axes = true,
  space = false;
let cx = 960,
  cy = 540;
let pan:
  { id: number; x: number; y: number; cx: number; cy: number } | undefined;
function center(scale = 1) {
  cx = 960;
  cy = 540;
  zoom = scale;
}
function axisMarkup() {
  if (!axes) return "";
  const w = 960 * zoom,
    h = 540 * zoom;
  const unit = (1920 * zoom) / (layer.clientWidth || 960);
  const step = 50 * 2 ** Math.round(Math.log2(unit / 2));
  const left = cx - w,
    top = cy - h;
  let ticks = "";
  for (
    let x = 960 + Math.ceil((left - 960) / step) * step;
    x < cx + w;
    x += step
  )
    ticks += "M" + x + " " + (540 - unit * 3) + "v" + 6 * unit;
  for (
    let y = 540 + Math.ceil((top - 540) / step) * step;
    y < cy + h;
    y += step
  )
    ticks += "M" + (960 - unit * 3) + " " + y + "h" + 6 * unit;
  return `<g pointer-events="none" font-family="system-ui" font-weight="bold" font-size="${12 * unit}">
 <path stroke="#ff8997" stroke-width="${unit}" d="M${left} 540h${2 * w}"/>
 <path stroke="#71e9ae" stroke-width="${unit}" d="M960 ${top}v${2 * h}"/>
 <path stroke="#fff9" stroke-width="${unit}" d="${ticks}"/>
 <text fill="#ff8997" x="${cx + w - 18 * unit}" y="${540 - 8 * unit}">X</text>
 <text fill="#71e9ae" x="${960 + 8 * unit}" y="${top + 18 * unit}">Y</text></g>`;
}
el("axes").onclick = () => {
  axes = !axes;
  el("axes").setAttribute("aria-pressed", String(axes));
  render();
};
el("home").onclick = () => {
  wide = false;
  center();
  render();
};
function fitScale() {
  let factor = 1.4;
  for (const a of data.anchors ?? []) {
    for (let i = 2; i < 6; i += 2)
      factor = Math.max(
        factor,
        Math.abs(a[i] - 960) / 870,
        Math.abs(a[i + 1] - 540) / 480,
      );
  }
  return factor;
}
el("zoom").onclick = () => {
  wide = !wide;
  center(wide ? fitScale() : 1);
  render();
};
let lastBounds = "";
function syncScene() {
  if (!embedded) return;
  const r = layer.getBoundingClientRect();
  if (!r.width) {
    lastBounds = "";
    return;
  }
  const width = r.width / zoom,
    height = r.height / zoom;
  const data = {
    x: r.left + r.width / 2 - (width * cx) / 1920,
    y: r.top + r.height / 2 - (height * cy) / 1080,
    width,
    height,
    clip: [r.top, r.right, r.bottom, r.left],
  };
  const bounds = JSON.stringify(data);
  if (bounds === lastBounds) return;
  lastBounds = bounds;
  parent.postMessage({ action: "viewport", data }, location.origin);
}
function render() {
  if (!data.anchors) wide = false;
  el("zoom").hidden = !data.anchors;
  el("zoom").textContent = wide ? "Actual size" : "Fit handles";
  el("home").textContent = Math.round(100 / zoom) + "%";
  layer.setAttribute(
    "viewBox",
    [cx - 960 * zoom, cy - 540 * zoom, 1920 * zoom, 1080 * zoom].join(" "),
  );
  syncPanel();
  syncScene();
  const nodes = rows(),
    bez = !!data.anchors;
  if (nodes.length < 2) modifying = false;
  el("modify").disabled = el("fitPath").disabled = nodes.length < 2;
  el("modify").setAttribute("aria-pressed", String(modifying));
  const route = nodes.length >= 2 ? geometry(data) : undefined;
  let d = route ? line(route.samples.map((p) => [p.x, p.y])) : "";
  const markerScale =
    zoom * Math.max(1, Math.min(4, 1280 / (layer.clientWidth || 1280)));
  let markers = "";
  let controls = "",
    dots = "";
  function dot(i: number, k: number, fill: string, r: number) {
    const p = nodes[i];
    return (
      '<circle data-i="' +
      i +
      '" data-k="' +
      k +
      '" cx="' +
      p[k] +
      '" cy="' +
      p[k + 1] +
      '" r="' +
      r * zoom +
      '" fill="' +
      fill +
      '" stroke="#151627" stroke-width="4"/>'
    );
  }
  nodes.forEach((p, i) => {
    if (bez) {
      for (const k of [2, 4]) {
        if ((k === 2 && !i) || (k === 4 && i === nodes.length - 1)) continue;
        controls +=
          '<path d="M' +
          p[0] +
          " " +
          p[1] +
          "L" +
          p[k] +
          " " +
          p[k + 1] +
          '" stroke="#afa4ff" stroke-width="4" stroke-dasharray="10 6"/>' +
          dot(i, k, "#bdabff", 14);
      }
    }
    if (i === 0 || i === nodes.length - 1) {
      const first = i === 0;
      const next = first
        ? route?.samples.find((q) => Math.hypot(q.x - p[0], q.y - p[1]) > 0.01)
        : undefined;
      const angle = next
        ? (Math.atan2(next.y - p[1], next.x - p[0]) * 180) / Math.PI
        : 0;
      const icon = first
        ? "M-10 0H10 M2 -8L10 0L2 8"
        : "M0 -10L10 0L0 10L-10 0Z";
      markers +=
        '<g transform="translate(' +
        p[0] +
        " " +
        p[1] +
        ") scale(" +
        markerScale +
        ')"><title>' +
        (first ? "Start" : "End") +
        '</title><circle data-i="' +
        i +
        '" data-k="0" r="18" fill="' +
        (first ? "#76ffe4" : "#ff94bb") +
        '" stroke="' +
        (i === selected ? "#ffdc7a" : "#151627") +
        '" stroke-width="3"/><path class="marker' +
        (first ? "" : " finish") +
        '" transform="rotate(' +
        angle +
        ')" d="' +
        icon +
        '"/></g>';
    } else if (bez || input("points").checked)
      dots += dot(i, 0, i === selected ? "#ffdc7a" : "white", bez ? 17 : 9);
  });
  layer.innerHTML =
    (zoom > 1 || cx !== 960 || cy !== 540
      ? '<rect width="1920" height="1080" fill="#57568a33" stroke="#aea1ff" stroke-width="4" stroke-dasharray="16 9"/>'
      : "") +
    '<path fill="none" stroke="#060818" stroke-width="12" d="' +
    d +
    '"/><path fill="none" stroke="#7af4df" stroke-width="6" stroke-linejoin="round" d="' +
    d +
    '"/>' +
    (modifying ? selection() : controls + dots + markers);
  layer.insertAdjacentHTML("afterbegin", axisMarkup());
  el("count").textContent =
    (original ? original.path.length + " → " : "") +
    nodes.length +
    (bez ? " anchors" : " points");
  note.textContent = bez
    ? "Click to add anchors · Drag handles to bend"
    : "Drag to draw · Arrow starts, diamond ends";
  if (modifying)
    note.textContent =
      "Drag to move · Corners scale · Shift stretches · Right-drag pans";
  el("free").setAttribute(
    "aria-pressed",
    String(!modifying && !bez && !data.template),
  );
  el("bezier").setAttribute("aria-pressed", String(!modifying && bez));
  el("apply").disabled = el("export").disabled = !route || route.length < 20;
  el("remove").disabled = selected < 0;
  el("undo").disabled = !history.length;
  el("restore").disabled = !original;
  el("reverse").disabled = nodes.length < 2;
  el("optimize").disabled = el("round").disabled = bez || nodes.length < 3;
  input("smooth").disabled = input("tolerance").disabled = bez;
  el("percent").textContent = input("smooth").value + "%";
  el("px").textContent = input("tolerance").value + " px";
}
el("free").onclick = () => {
  if (modifying) {
    modifying = false;
    render();
    return;
  }
  if (data.anchors || data.template) replace({ path: [] });
};
el("bezier").onclick = () => {
  modifying = false;
  if (data.anchors) render();
  if (!data.anchors) replace({ anchors: [], path: [] });
};
el("clear").onclick = () =>
  replace(data.anchors ? { path: [], anchors: [] } : { path: [] });
el("remove").onclick = () => {
  if (selected >= 0) {
    remember();
    delete data.template;
    rows().splice(selected, 1);
    replace(data, false);
  }
};
el("undo").onclick = () => {
  if (history.length) replace(history.pop()!, false);
};
el("reverse").onclick = () => {
  remember();
  rows().reverse();
  if (data.template) data.template.reversed = !data.template.reversed;
  if (data.anchors)
    data.anchors = data.anchors.map(([x, y, l, m, r, s]) => [x, y, r, s, l, m]);
  replace(data, false);
};
let optimized = false;
function refine(reduce: boolean) {
  if (data.anchors || (data.path.length < 3 && !original)) return;
  if (!original) {
    remember();
    original = structuredClone(data);
    optimized = false;
  }
  optimized ||= reduce;
  const source = points(original);
  const filtered = optimized
    ? simplify(source, +input("tolerance").value)
    : source;
  const next = {
    template: original.template
      ? {
          ...original.template,
          tolerance: optimized
            ? +input("tolerance").value
            : original.template.tolerance,
        }
      : undefined,
    path: filtered.map((p) => [p.x, p.y]),
    smoothing: +input("smooth").value,
  };
  if (geometry(next).length < 20) {
    note.textContent = "Reduce tolerance to keep this path.";
    return;
  }
  data = next;
  selected = -1;
  render();
}
el("optimize").onclick = () => refine(true);
el("round").onclick = () => {
  if (input("smooth").value === "0") input("smooth").value = "85";
  refine(false);
};
input("smooth").oninput = () => {
  el("percent").textContent = input("smooth").value + "%";
  refine(false);
};
input("tolerance").oninput = () => {
  el("px").textContent = input("tolerance").value + " px";
  if (original && optimized) refine(true);
};
input("points").onchange = render;
el("restore").onclick = () => {
  if (original) replace(original);
};
function position(e: MouseEvent) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
    layer.getScreenCTM()!.inverse(),
  );
  return [p.x, p.y];
}
const bound = (v: number) => Math.max(-100000, Math.min(100000, v));
let modifying = false;
function bounds(d: Data) {
  const samples = geometry(d).samples;
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const p of samples) {
    l = Math.min(l, p.x);
    t = Math.min(t, p.y);
    r = Math.max(r, p.x);
    b = Math.max(b, p.y);
  }
  return { l, t, r, b };
}
function selection() {
  const { l, t, r, b } = bounds(data);
  const pad = 32 * zoom;
  let html = `<rect data-action="move" x="${l - pad}" y="${t - pad}" width="${r - l + 2 * pad}" height="${b - t + 2 * pad}" fill="#82ffe808" stroke="#86fce0" stroke-dasharray="6 4" style="cursor:move"/>`;
  for (const [k, x, y] of [
    ["nw", l - pad, t - pad],
    ["ne", r + pad, t - pad],
    ["sw", l - pad, b + pad],
    ["se", r + pad, b + pad],
  ] as const) {
    const h = 15 * zoom;
    html += `<rect data-action="${k}" x="${x - h}" y="${y - h}" width="${h * 2}" height="${h * 2}" rx="${zoom * 4}" style="fill:#92ffe7;cursor:${k}-resize" stroke="#101426"/>`;
  }
  return html;
}
function transform(
  before: Data,
  corner: string,
  dx: number,
  dy: number,
  stretch: boolean,
) {
  let sx = 1,
    sy = 1,
    tx = dx,
    ty = dy;
  if (corner !== "move") {
    const { l, t, r, b } = bounds(before);
    const east = corner.includes("e"),
      south = corner.includes("s");
    const x = east ? l : r,
      y = south ? t : b;
    const w = (east ? 1 : -1) * (r - l + 64 * zoom),
      h = (south ? 1 : -1) * (b - t + 64 * zoom);
    if (stretch) {
      sx = Math.max(0.02, 1 + dx / w);
      sy = Math.max(0.02, 1 + dy / h);
    } else sx = sy = Math.max(0.02, 1 + (dx * w + dy * h) / (w * w + h * h));
    tx = x * (1 - sx);
    ty = y * (1 - sy);
  }
  const next = structuredClone(before);
  for (const row of next.anchors ?? next.path) {
    for (let k = 0; k < row.length; k += 2) {
      row[k] = row[k] * sx + tx;
      row[k + 1] = row[k + 1] * sy + ty;
      if (Math.abs(row[k]) > 100000 || Math.abs(row[k + 1]) > 100000) return;
    }
  }
  if (next.template) {
    const [a, b, c, d] = next.template.transform ?? [1, 1, 0, 0];
    next.template.transform = [a * sx, b * sy, c * sx + tx, d * sy + ty];
  }
  if (geometry(next).length >= 20) data = next;
}
el("modify").onclick = () => {
  modifying = !modifying;
  selected = -1;
  render();
};
el("fitPath").onclick = () => {
  const { l, r, t, b } = bounds(data);
  cx = (l + r) / 2;
  cy = (t + b) / 2;
  zoom = Math.max(0.125, (r - l) / 1640, (b - t) / 900);
  wide = false;
  render();
};
layer.oncontextmenu = (e) => e.preventDefault();
layer.onpointerdown = (e) => {
  if (drag || pan) return;
  e.preventDefault();
  if (e.button === 2 || e.button === 1 || (space && e.button === 0)) {
    e.preventDefault();
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, cx, cy };
    layer.setPointerCapture(e.pointerId);
    layer.style.cursor = "grabbing";
    return;
  }
  if (e.button !== 0) return;
  const before = structuredClone(data),
    [x, y] = position(e);
  const target = e.target as SVGElement;
  if (modifying) {
    if (!target.dataset.action) return;
    drag = {
      id: e.pointerId,
      x,
      y,
      key: -2,
      start: [],
      before,
      action: target.dataset.action,
    };
    layer.setPointerCapture(e.pointerId);
    return;
  }
  let key = -1;
  if (target.dataset.i !== undefined) {
    selected = Number(target.dataset.i);
    key = Number(target.dataset.k);
  } else if (data.anchors) {
    if (data.anchors.length >= 100) return;
    const dir = data.anchors.length && data.anchors.at(-1)![0] > x ? -1 : 1;
    data.anchors.push([x, y, x - dir * 115, y, x + dir * 115, y]);
    selected = data.anchors.length - 1;
  } else {
    data = { path: [[x, y]], smoothing: 0 };
    input("smooth").value = "0";
    selected = -1;
  }
  drag = {
    id: e.pointerId,
    x,
    y,
    key,
    start: rows()[selected]?.slice() ?? [],
    before,
  };
  layer.setPointerCapture(e.pointerId);
  render();
};
function move(e: PointerEvent, final = false) {
  if (!drag || drag.id !== e.pointerId) return;
  const [x, y] = position(e),
    { key, start: a } = drag,
    dx = x - drag.x,
    dy = y - drag.y;
  if (drag.action) {
    transform(drag.before, drag.action, dx, dy, e.shiftKey);
    render();
    return;
  }
  if (key === -1 && !data.anchors) {
    const last = data.path.at(-1)!;
    if (
      data.path.length >= 10000 ||
      Math.hypot(x - last[0], y - last[1]) <
        (final ? 0.01 : 6 * Math.min(zoom, 1))
    )
      return;
    data.path.push([bound(x), bound(y)]);
  } else if (key === -1) {
    if (Math.hypot(dx, dy) < 6) return;
    rows()[selected] = [
      a[0],
      a[1],
      bound(a[0] - dx),
      bound(a[1] - dy),
      bound(x),
      bound(y),
    ];
  } else {
    const tx = dx;
    const ty = dy;
    rows()[selected] = a.map((v, k) => {
      if (key && k !== key && k !== key + 1) return v;

      return bound(v + (k % 2 ? ty : tx));
    });
  }
  render();
}
function coordinates(e: MouseEvent) {
  const [x, y] = position(e);
  el("coords").textContent =
    "X " + Math.round(x - 960) + " · Y " + Math.round(540 - y);
}
layer.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (drag || pan) return;
    const [x, y] = position(e);
    const delta =
      e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    const next = Math.min(4, Math.max(0.125, zoom * Math.exp(delta * 0.0015)));
    cx = x + ((cx - x) * next) / zoom;
    cy = y + ((cy - y) * next) / zoom;
    zoom = next;
    wide = false;
    render();
    coordinates(e);
  },
  { passive: false },
);
layer.onpointermove = (e) => {
  if (pan?.id === e.pointerId) {
    wide = false;
    const scale = (1920 * zoom) / layer.clientWidth;
    cx = pan.cx - (e.clientX - pan.x) * scale;
    cy = pan.cy - (e.clientY - pan.y) * scale;
    render();
  } else move(e);
  coordinates(e);
};
layer.onlostpointercapture = () => {
  pan = undefined;
  layer.style.cursor = space ? "grab" : "";
};
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    space = false;
    if (!pan) layer.style.cursor = "";
  }
});
window.addEventListener("blur", () => {
  space = false;
  pan = undefined;
  layer.style.cursor = "";
});
layer.onpointerup = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  move(e, true);
  if (
    !drag.action &&
    drag.key !== 0 &&
    zoom === 1 &&
    cx === 960 &&
    cy === 540 &&
    data.anchors?.[selected]?.some(
      (v, k) => k >= 2 && (v < 0 || v > (k % 2 ? 1080 : 1920)),
    )
  ) {
    wide = true;
    center(fitScale());
  }
  const transformed = !!drag.action;
  const before = drag.before;
  drag = undefined;
  if (!data.anchors && (data.path.length < 2 || geometry(data).length < 20)) {
    data = before;
    selected = -1;
  } else if (JSON.stringify(before) !== JSON.stringify(data)) {
    if (!transformed) delete data.template;
    remember(before);
    original = undefined;
  }
  render();
};
layer.onpointercancel = () => {
  if (drag) {
    data = drag.before;
    drag = undefined;
    selected = -1;
    render();
  }
};
function read(value: Data) {
  const bez = value.anchors !== undefined,
    nodes = bez ? value.anchors! : value.path;
  if (
    !Array.isArray(nodes) ||
    nodes.length < 2 ||
    nodes.length > (bez ? 100 : 10000) ||
    !nodes.every(
      (p) =>
        Array.isArray(p) &&
        p.length === (bez ? 6 : 2) &&
        p.every((v, k) => Number.isFinite(v) && bound(v) === v),
    )
  )
    throw Error();
  if (
    value.smoothing !== undefined &&
    (!Number.isFinite(value.smoothing) ||
      value.smoothing < 0 ||
      value.smoothing > 100)
  )
    throw Error();
  const next = bez
    ? { path: [], anchors: nodes }
    : {
        path: nodes,
        smoothing: value.smoothing,
        template: parseTemplate(value.template),
      };
  if (geometry(next).length < 20) throw Error();
  return next;
}
el("import").onclick = () => input("file").click();
input("file").onchange = async () => {
  const file = input("file").files?.[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw Error();
    replace(read(JSON.parse(await file.text())));
  } catch {
    note.textContent = "Invalid path JSON";
  }
  input("file").value = "";
};
el("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "path.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
const send = (action: string) =>
  parent.postMessage({ action, data }, location.origin);
el("apply").onclick = () => send("apply");
el("cancel").onclick = () => send("cancel");
window.addEventListener("message", (e) => {
  if (
    !embedded ||
    e.source !== parent ||
    e.origin !== location.origin ||
    e.data.action !== "open"
  )
    return;
  lastBounds = "";
  modifying = false;
  history.length = 0;
  center();
  wide = false;
  replace(
    { ...e.data.data, template: parseTemplate(e.data.data.template) },
    false,
  );
});
window.onkeydown = (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === "Space") {
    e.preventDefault();
    space = true;
    if (!pan) layer.style.cursor = "grab";
    return;
  }
  if (drag) return;
  if (e.key.toLowerCase() === "m") el("modify").click();
  if (modifying && e.key === "Escape") {
    modifying = false;
    render();
    return;
  }
  if (e.key === "Escape") el("cancel").click();
  if (e.key === "Delete") el("remove").click();
  if (e.ctrlKey && e.key === "z") el("undo").click();
};
let active = "",
  editing = false;
const panel = el("params");
function choose(name: string, save = true) {
  const m = template(name);
  replace(
    { template: m, path: generate(m), smoothing: name === "Zigzag" ? 0 : 100 },
    save,
  );
}
function changeParam(key: string, value: number) {
  if (!data.template || !Number.isFinite(value)) return;
  if (!editing) {
    remember();
    editing = true;
  }
  const m = structuredClone(data.template),
    p = m.params;
  const [, lo, hi, step] = shapes[m.name].fields[key];
  p[key] = +Math.max(
    lo,
    Math.min(hi, lo + step * Math.round((value - lo) / step)),
  ).toFixed(3);
  if (m.name === "Wave")
    p.wavelength = Math.min(p.wavelength, Math.floor(1800 / p.repeat));
  const path = generate(m);
  const next: Data = { template: m, path, smoothing: data.smoothing };
  if (m.tolerance !== undefined) {
    const reduced = simplify(points(next), m.tolerance);
    if (reduced.length > 1) next.path = reduced.map((p) => [p.x, p.y]);
  }
  replace(next, false);
}
function syncPanel() {
  const m = data.template,
    name = m?.name ?? "";
  if (active !== name) {
    active = name;
    panel.replaceChildren();
    panel.hidden = !m;
    for (const b of document.querySelectorAll<HTMLButtonElement>(
      "[data-shape]",
    ))
      b.setAttribute("aria-pressed", String(b.dataset.shape === name));
    if (!m) return;
    const heading = document.createElement("h2");
    heading.textContent = name + " settings";
    panel.append(heading);
    for (const [key, [label, min, max, step]] of Object.entries(
      shapes[name].fields,
    )) {
      const row = document.createElement("label");
      row.textContent = label;
      for (const type of ["number", "range"]) {
        const control = document.createElement("input");
        control.type = type;
        control.min = String(min);
        control.max = String(max);
        control.step = String(step);
        control.dataset.param = key;
        control.setAttribute(
          "aria-label",
          label + (type === "number" ? " value" : ""),
        );
        if (type === "range")
          control.oninput = () => changeParam(key, control.valueAsNumber);
        control.onchange = () => {
          if (type === "number") changeParam(key, control.valueAsNumber);
          editing = false;
          syncPanel();
        };
        control.onblur = () => {
          editing = false;
          syncPanel();
        };
        if (type === "number") {
          row.append(control);
          panel.append(row);
        } else panel.append(control);
      }
    }
    const reset = document.createElement("button");
    reset.textContent = "Reset shape";
    reset.onclick = () => choose(name);
    panel.append(reset);
  }
  if (!m) return;
  for (const control of panel.querySelectorAll<HTMLInputElement>("input")) {
    const key = control.dataset.param!;
    if (key === "wavelength")
      control.max = String(Math.min(1800, Math.floor(1800 / m.params.repeat)));
    control.value = String(m.params[key]);
  }
}
if (embedded) {
  render();
  send("ready");
} else choose("Spiral", false);

new ResizeObserver(() => render()).observe(layer);

window.addEventListener("resize", syncScene);
