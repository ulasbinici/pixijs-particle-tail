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
  await p.click("#pen");
  await p.mouse.move(100, 300);
  await p.mouse.down();
  for (const [x, y] of [
    [300, 110],
    [490, 390],
    [880, 150],
  ])
    await p.mouse.move(x, y, { steps: 10 });
  await p.mouse.up();
  await p.waitForTimeout(2400);
  await p.click("#play");
  await p.click(".close-button");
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
  await p.click("#curve");
  await p.mouse.click(170, 180);
  await p.mouse.click(490, 380);
  await p.mouse.click(840, 160);
  await p.mouse.move(490, 380);
  await p.mouse.down();
  await p.mouse.move(480, 320, { steps: 5 });
  await p.mouse.up();
  await p.mouse.move(540, 320);
  await p.mouse.down();
  await p.mouse.move(620, 430, { steps: 5 });
  await p.mouse.up();
  await p.screenshot({ path: "check.png" });
  await p.click("#apply");
  const curve = await save();
  assert.equal(curve.anchors.length, 3);
  assert(curve.anchors[1][1] < 650 && curve.anchors[1][5] > 780);
  await p.getByText("Reset path").click();
  await load(curve);
  await p.click("#curve");
  assert.equal(await p.locator('#curveLayer circle[data-k="0"]').count(), 3);
  await p.click("#cancel");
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
} finally {
  await browser.close();
}
