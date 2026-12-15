import { Texture } from "pixi.js";
import type { GUI } from "dat.gui";

export function imagePicker(
  panel: GUI,
  label: string,
  multiple: boolean,
  apply: (textures: Texture[]) => void,
) {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.multiple = multiple;
  picker.accept = "image/png,image/jpeg,image/webp,image/avif";
  let owned: Texture[] = [],
    version = 0;
  function replace(next: Texture[]) {
    apply(next);
    owned.forEach((t) => t.destroy(true));
    owned = next;
    control.name(label + (next.length ? " (" + next.length + ")" : ""));
  }
  const control = panel
    .add(
      {
        choose() {
          picker.value = "";
          picker.click();
        },
      },
      "choose",
    )
    .name(label);
  picker.onchange = async () => {
    const files = Array.from(picker.files ?? []);
    if (!files.length) return;
    const ticket = ++version;
    const textures: Texture[] = [];
    try {
      for (const file of files) {
        const bitmap = await createImageBitmap(file);
        const ratio = Math.min(
          1,
          (multiple ? 256 : 2048) / Math.max(bitmap.width, bitmap.height),
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
        canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
        canvas
          .getContext("2d")!
          .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        textures.push(Texture.from(canvas, true));
        if (ticket !== version) throw new Error("Cancelled");
      }
      replace(textures);
    } catch {
      textures.forEach((t) => t.destroy(true));
      if (ticket === version)
        alert("Could not load the images. Try PNG, JPEG or WebP.");
    }
  };
  return () => {
    version++;
    replace([]);
  };
}
