import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1000, height: 562 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("http://localhost:3000");
  await p.waitForSelector(".dg.main");
  await p.locator(".dg input[type=text]").nth(0).fill("240");
  await p.keyboard.press("Enter");
  await p.locator(".dg input[type=text]").nth(1).fill("500");
  await p.keyboard.press("Enter");
  const studio = p.frameLocator("iframe");
  await p.click("#pen");
  const surface = studio.locator("#curveLayer");
  await surface.waitFor();
  const box = await surface.boundingBox();
  await p.waitForSelector("main.preview");
  await p.screenshot({ path: "preview-check.png" });
  assert.equal((await p.locator("#pen").innerText()).trim(), "");
  const scene = await p.locator("canvas").boundingBox();
  assert(
    Math.abs(scene.width - box.width) < 2 && Math.abs(scene.x - box.x) < 2,
  );
  await p.mouse.move(
    Math.round(box.x + box.width * 0.65),
    Math.round(box.y + box.height * 0.35),
  );
  const coords = studio.locator("#coords");
  const xy = await coords.textContent();
  await p.mouse.wheel(0, -350);
  await p.waitForTimeout(250);
  assert.equal(await coords.textContent(), xy);
  assert((await p.locator("canvas").boundingBox()).width > box.width * 1.5);
  await p.keyboard.down("Space");
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, {
    steps: 4,
  });
  await p.mouse.up();
  await p.keyboard.up("Space");
  assert(
    Math.abs(
      parseInt((await coords.textContent()).split(" ")[1]) -
        parseInt(xy.split(" ")[1]),
    ) < 3,
  );
  await studio.locator("#home").click();
  await studio.locator("#axes").click();
  await studio.locator("#axes").click();
  console.log("Zoom, pan and axes passed");
  const move = (x, y, steps = 1) =>
    p.mouse.move(
      box.x + (x * box.width) / 1920,
      box.y + (y * box.height) / 1080,
      { steps },
    );
  await move(125, 300);
  await p.mouse.down();
  for (const [x, y] of [
    [600, 140],
    [980, 890],
    [1750, 150],
  ])
    await move(x, y, 10);
  await p.mouse.up();
  const before = await studio.locator("#count").textContent();
  await studio.locator("#optimize").click();
  const counts = await studio.locator("#count").textContent();
  console.log("Freehand points", counts);
  assert(parseInt(counts.split("→")[1]) < parseInt(before));
  await studio.locator("#restore").click();
  assert.equal(await studio.locator("#count").textContent(), before);
  await studio.locator("#optimize").click();
  await studio.locator("#round").click();
  await studio.locator("#apply").click();
  await p.click("#play");
  await p.getByText("Show path").locator("..").locator("input").check();
  await p.waitForTimeout(400);
  await p.screenshot({ path: "check.png" });
  await p.click("#color");
  await p.getByText("Background effects").click();
  for (const label of ["Dimmer", "Vignette"]) {
    await p
      .getByText(label, { exact: true })
      .locator("..")
      .locator("input")
      .check();
    const slider = p
      .getByText(label + " %", { exact: true })
      .locator("..")
      .locator("input");
    await slider.fill("72");
    await slider.press("Enter");
  }
  await p.getByText("Background effects").click();
  for (const label of ["Fade out", "Scale down", "Trail erase"])
    await p.getByText(label).locator("..").locator("input").check();
  const taper = p.getByText("Taper (%)").locator("..").locator("input");
  for (const v of ["-80", "0", "65", "250", "500"]) {
    await taper.fill(v);
    await taper.press("Enter");
  }
  await p.getByText("Presets", { exact: true }).click();
  async function save() {
    const event = p.waitForEvent("download");
    await p.getByText("Export JSON").click();
    return JSON.parse(await readFile(await (await event).path(), "utf8"));
  }
  async function load(data) {
    const event = p.waitForEvent("filechooser");
    await p.getByText("Import JSON").click();
    await (
      await event
    ).setFiles({
      name: "preset.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  }
  const saved = await save();
  assert(
    saved.path.length > 2 &&
      saved.path.length < parseInt(before) &&
      saved.smoothing === 85 &&
      saved.taper === 500 &&
      saved.trailErase &&
      saved.dimmer &&
      saved.vignette &&
      saved.dimPercent === 72 &&
      saved.vignettePercent === 72 &&
      saved.speed === 240 &&
      saved.count === 500 &&
      saved.guide &&
      saved.fadeOut &&
      saved.scaleDown,
  );
  await p.getByText("Restore defaults").click();
  await load(saved);
  await p.waitForFunction(
    () => document.querySelector(".dg input[type=text]").value === "240",
  );
  assert.deepEqual(await save(), saved);
  const warning = p.waitForEvent("dialog");
  await load({ ...saved, speed: -1 });
  await (await warning).dismiss();
  assert.deepEqual(await save(), saved);
  console.log("Preset round-trip and invalid input checks passed");
  await p.click("#reset");
  await p.getByText("Reset path").click();
  console.log(await p.locator("#play").getAttribute("title"));
  await p.click("#pen");
  await studio.locator("#bezier").click();
  for (const [x, y] of [
    [210, 200],
    [950, 640],
    [1600, 270],
  ]) {
    await move(x, y);
    await p.mouse.down();
    await p.mouse.up();
  }
  await move(950, 640);
  await p.mouse.down();
  await move(930, 590, 5);
  await p.mouse.up();
  const handle = await studio
    .locator('circle[data-i="1"][data-k="4"]')
    .boundingBox();
  await p.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await p.mouse.down();
  await move(1120, 1160, 5);
  await p.mouse.up();
  await studio.locator("#apply").click();
  const curve = await save();
  assert.equal(curve.anchors.length, 3);
  assert(curve.anchors[1][1] < 650 && curve.anchors[1][5] > 1080);
  await p.getByText("Reset path").click();
  await load(curve);
  await p.click("#pen");
  await studio.locator('#curveLayer circle[data-k="0"]').first().waitFor();
  assert.equal(
    await studio.locator('#curveLayer circle[data-k="0"]').count(),
    3,
  );
  await studio.locator("#cancel").click();
  await p.click("#pen");
  await studio.locator("[data-shape=Spiral]").click();
  const turns = studio.getByLabel("Turns value");
  await turns.fill("4");
  await turns.press("Enter");
  await studio.locator("#apply").click();
  const spiral = await save();
  assert.equal(spiral.path.length, 129);
  assert.equal(spiral.template.params.turns, 4);
  await p.click("#pen");
  await turns.waitFor();
  assert.equal(await turns.inputValue(), "4");
  await studio.locator("#cancel").click();
  await p.getByText("Presets", { exact: true }).click();
  await p.getByText("Local images").click();
  for (const [label, files] of [
    ["Background", ["check.png"]],
    ["Star", ["public/bg_main.png"]],
    ["Particles", ["check.png", "public/bg_main.png"]],
  ]) {
    const event = p.waitForEvent("filechooser");
    await p.getByText(label, { exact: true }).click();
    await (await event).setFiles(files);
    await p.getByText(label + " (" + files.length + ")").waitFor();
  }
  await p.getByText("Reset images").click();
  await p.getByText("Particles", { exact: true }).waitFor();
  console.log("Curve editing and local image tests passed");
  await p.goto("http://localhost:3000/path.html");
  await p.getByText("Zigzag").click();
  const path = p.locator("#curveLayer > path").first();
  const sharp = await path.getAttribute("d");
  await p.click("#round");
  assert.notEqual(await path.getAttribute("d"), sharp);
  for (const name of ["Wave", "Arc", "Swirl", "Zigzag", "Sweep", "Spiral"]) {
    await p.locator("[data-shape=" + name + "]").click();
    const initial = await path.getAttribute("d");
    await p.locator("#params input[type=range]").first().press("ArrowRight");
    assert.notEqual(await path.getAttribute("d"), initial);
  }
  await p.setViewportSize({ width: 1200, height: 800 });
  assert.equal(await p.locator("#shapes #free, #shapes #bezier").count(), 2);
  assert.equal(await p.locator(".marker").count(), 2);
  const startMarker = p.locator(".marker").first();
  const direction = await startMarker.getAttribute("transform");
  await p.click("#reverse");
  assert.notEqual(await startMarker.getAttribute("transform"), direction);
  await p.click("#reverse");
  await p.screenshot({ path: "check.png" });
  await p.click("#modify");
  const surface2 = p.locator("#curveLayer");
  await surface2.hover();
  await p.mouse.wheel(0, 450);
  await p.waitForTimeout(250);
  const beforePan = await surface2.getAttribute("viewBox");
  await p.mouse.down({ button: "right" });
  await p.mouse.move(520, 430, { steps: 5 });
  await p.mouse.up({ button: "right" });
  assert.notEqual(await surface2.getAttribute("viewBox"), beforePan);
  async function dragBox(action, dx, dy) {
    const rect = await p.locator("[data-action=" + action + "]").boundingBox();
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y + dy, { steps: 6 });
    await p.mouse.up();
  }
  await dragBox("se", 60, 60);
  await dragBox("move", -235, -65);
  await p.click("#fitPath");
  await p.screenshot({ path: "check.png" });
  const download = p.waitForEvent("download");
  await p.click("#export");
  const exported = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  await p.goto("http://localhost:3000");
  await p.getByText("Presets", { exact: true }).click();
  assert(exported.path.some(([x]) => x < 0));
  assert(exported.template.transform[0] > 1);
  await load(exported);
  const imported = await save();
  assert.deepEqual(imported.template, exported.template);
  assert.deepEqual(imported.path, exported.path);
  assert.equal(imported.smoothing, exported.smoothing);
  console.log("Standalone path studio and path-only transfer passed");
} finally {
  await browser.close();
}
