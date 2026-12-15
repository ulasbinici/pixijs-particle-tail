# PixiJS Particle Tail

[Open the live editor](https://pixijs-particle-tail.vercel.app) or [integrate the standalone PixiJS 8 package](particle-tail/README.md).

## Run the editor

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Draw a freehand path with the pencil or use the Bézier tool to place anchors and drag handles. Choose **Apply path** to play the curve.

Use **Presets → Export JSON** to save the path, colors and effect settings. Import that JSON in another session or replace the root preset.json to change the editor defaults. Locally selected images are session-only. Supply texture URLs or PixiJS textures in the host application.

## Build

- `npm run build` checks TypeScript and builds the library and Vite editor.
- `npm run pack:lib` creates an installable archive without the editor or dat.GUI.
