import { cubicPath } from "./particle-tail/src/path";

export function curveEditor(
  commit: (route: ReturnType<typeof cubicPath>) => void,
  restore: () => void,
) {
  const el = (id: string) => document.getElementById(id)! as HTMLButtonElement;
  const layer = document.querySelector<SVGSVGElement>("#curveLayer")!;
  const note = document.querySelector("output")!;
  let nodes: number[][] = [],
    selected = -1;
  let drag:
    | {
        id: number;
        index: number;
        key: number;
        original: number[];
        x: number;
        y: number;
      }
    | undefined;
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  function render() {
    let d = "",
      lines = "",
      handles = "",
      pins = "";
    nodes.forEach(([x, y, l, m, r, s], i) => {
      const prev = nodes[i - 1];
      d += prev
        ? " C" + prev[4] + " " + prev[5] + " " + l + " " + m + " " + x + " " + y
        : "M" + x + " " + y;
      const dot = (a: number, b: number, k: number) =>
        '<circle data-i="' +
        i +
        '" data-k="' +
        k +
        '" cx="' +
        a +
        '" cy="' +
        b +
        '" r="' +
        (k ? 13 : 17) +
        '" fill="' +
        (k ? "#6ffaff" : i === selected ? "#ffcc54" : "white") +
        '" stroke="#41255f" stroke-width="4"/>';
      if (i > 0) {
        lines += "M" + x + " " + y + "L" + l + " " + m;
        handles += dot(l, m, 2);
      }
      if (i < nodes.length - 1) {
        lines += "M" + x + " " + y + "L" + r + " " + s;
        handles += dot(r, s, 4);
      }
      pins += dot(x, y, 0);
    });
    layer.innerHTML =
      '<path d="' +
      d +
      '" fill="none" stroke="#472765" stroke-width="10"/><path d="' +
      d +
      '" fill="none" stroke="white" stroke-width="5"/><path d="' +
      lines +
      '" stroke="#41255f" stroke-width="4" stroke-dasharray="10 6"/>' +
      handles +
      pins;
    el("remove").disabled = selected < 0;
    el("apply").disabled = nodes.length < 2;
    note.textContent =
      nodes.length < 2
        ? "Click to add points · Drag to set handles"
        : "Drag points or handles · Click to extend";
  }
  function close() {
    drag = undefined;
    layer.classList.remove("active");
    document.querySelector("main")!.classList.remove("editing");
    el("tools").hidden = note.hidden = true;
    note.textContent = "Drag to draw a path";
    restore();
  }
  function open(anchors?: number[][]) {
    nodes = structuredClone(anchors ?? []);
    selected = nodes.length - 1;
    layer.classList.add("active");
    document.querySelector("main")!.classList.add("editing");
    el("tools").hidden = note.hidden = false;
    render();
  }
  function position(e: PointerEvent) {
    const r = layer.getBoundingClientRect();
    return [
      clamp(((e.clientX - r.left) * 1920) / r.width, 1920),
      clamp(((e.clientY - r.top) * 1080) / r.height, 1080),
    ];
  }
  layer.onpointerdown = (e) => {
    if (drag || e.button !== 0) return;
    const [x, y] = position(e);
    const target = e.target as SVGElement;
    let key = -1;
    if (target.dataset.i !== undefined) {
      selected = Number(target.dataset.i);
      key = Number(target.dataset.k);
    } else {
      if (nodes.length >= 100) return;
      const dir = nodes.length && nodes[nodes.length - 1][0] > x ? -1 : 1;
      nodes.push([
        x,
        y,
        clamp(x - dir * 115, 1920),
        y,
        clamp(x + dir * 115, 1920),
        y,
      ]);
      selected = nodes.length - 1;
    }
    drag = {
      id: e.pointerId,
      index: selected,
      key,
      original: [...nodes[selected]],
      x,
      y,
    };
    layer.setPointerCapture(e.pointerId);
    render();
  };
  layer.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { index, key, original: a } = drag;
    const [x, y] = position(e),
      dx = x - drag.x,
      dy = y - drag.y;
    if (key === -1) {
      if (Math.hypot(dx, dy) < 6) return;
      nodes[index] = [
        a[0],
        a[1],
        clamp(a[0] - dx, 1920),
        clamp(a[1] - dy, 1080),
        x,
        y,
      ];
    } else
      nodes[index] = a.map((v, k) =>
        key && k !== key && k !== key + 1
          ? v
          : k % 2
            ? clamp(v + dy, 1080)
            : clamp(v + dx, 1920),
      );
    render();
  };
  layer.onlostpointercapture = () => {
    drag = undefined;
  };
  el("cancel").onclick = close;
  el("remove").onclick = () => {
    nodes.splice(selected, 1);
    selected = Math.min(selected, nodes.length - 1);
    render();
  };
  el("clear").onclick = () => {
    nodes = [];
    selected = -1;
    render();
  };
  el("apply").onclick = () => {
    const route = cubicPath(nodes);
    if (route.length < 20) {
      note.textContent = "Move the points farther apart";
      return;
    }
    close();
    commit(route);
  };
  window.addEventListener("keydown", (e) => {
    if (el("tools").hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "Delete") el("remove").click();
    if (e.key === "Enter") el("apply").click();
  });
  return open;
}

