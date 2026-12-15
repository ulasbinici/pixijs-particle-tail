import type { Preset } from "./particle-tail/src/presets";
export function download(preset: Preset) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "preset.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
