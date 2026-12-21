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


## Path Studio

Open [Path Studio](http://localhost:3000/path.html) on its own or click **Path Studio** in the animation toolbar. The HTML and SVG editor runs independently of PixiJS. Both pages use the same curve sampling math.

- Draw a freehand stroke or switch to Bézier and drag anchors and handles.
- Choose Spiral, Wave, Arc, Swirl, Zigzag or Sweep. Reverse swaps the start and end.
- Optimize path uses Ramer–Douglas–Peucker simplification with 0–50 pixels of tolerance in a 1920 × 1080 scene. Smoothing is applied after simplification. Use Smooth path to round corners with centripetal Catmull–Rom interpolation. The two controls apply to freehand paths and templates.
- Use Show points to move individual controls. Undo restores the previous edit. Restore original discards refinement until the next edit.
- Apply path sends the draft to the star without changing the animation settings. Cancel keeps the existing route.
- Export JSON saves only the path. Import it in Path Studio or through Presets in the animation editor. The standalone package accepts this JSON directly in its constructor.
Use **Modify** (M) to select the whole path. Drag inside the selection to move it, drag a corner to scale proportionally, or hold Shift to stretch. Right-drag pans the view. **Fit path** centers the selection, and the percentage button restores the canvas. Off-stage points are retained.
