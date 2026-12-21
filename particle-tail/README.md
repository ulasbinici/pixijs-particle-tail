# Pixi Particle Tail

Browser ESM package for PixiJS 8.9+ and TypeScript. The host supplies PixiJS, a stage and a ticker. No editor, dat.GUI, background file or network access is required.

## Install

Run `npm run pack:lib` in the demo project. Copy the generated archive and your exported JSON into the consuming app. In that app run `npm install ./pixi-particle-tail-1.0.0.tgz` with PixiJS 8 installed.

## Use

```ts
import { ParticleTail } from "pixi-particle-tail"
import preset from "./preset.json"

// Add the effect after your background and before the HUD.
const tail = new ParticleTail(preset)
app.stage.addChild(tail)
tail.attach(app.ticker)
tail.scale.set(app.screen.width / 1920, app.screen.height / 1080)
```

The local coordinate space is 1920 × 1080. Use a uniform scale and center the effect for other aspect ratios if you want to preserve proportions. The example stretches to fill the viewport. Reapply the scale on resize.

Use `tail.paused = true` to pause, `tail.replay()` to restart, and `tail.destroy()` to detach and free generated textures. For manual stepping call `tail.advance(deltaMS)` without attaching a ticker. Each instance loops independently.

## Configuration

The constructor accepts a partial preset. For example, `new ParticleTail({ speed: 700, count: 150, vignette: true, vignettePercent: 70 })`. Use `tail.setConfig(json)` to replace the preset and restart from the beginning. Missing fields use built-in defaults. Use `tail.exportConfig()` for JSON-compatible data. For a live adjustment change `tail.settings.dimPercent` and call `tail.refresh()`.

- Dimmer overlays black at dimPercent (0–100) when dimmer is true.
- Vignette darkens the edges at vignettePercent (0–100) when vignette is true. Both overlays affect everything behind this container, including any earlier effects. Enable shading on just one instance for a shared backdrop.
- The editor exports either freehand path coordinates or cubic anchors. Each anchor contains x, y, incoming x/y and outgoing x/y. The guide flag is editor-only.
- Images are not serialized. Pass optional Pixi textures using `new ParticleTail(preset, { star, particles: [sparkA, sparkB] })`. Call `setStar()` or `setParticles()` without arguments to revert. The caller owns custom textures.

## Trail erase, colors and textures

```ts
const effect = new ParticleTail({
  speed: 620,
  count: 200,
  trailErase: true,
  eraseMs: 600,
  colors: ["#ff7996", "#fff38a", "#74ffdf", "#7a98ff"],
  path: [[100, 200], [900, 820], [1600, 300]],
  textures: {
    star: "/assets/star.png",
    particles: ["/assets/diamond.png", "/assets/spark.png"]
  }
})
await effect.ready
app.stage.addChild(effect)
effect.attach(app.ticker)
```

The tail retracts along the path after the head arrives. The head stays in place until the next loop. Scale down only changes the head. When both erase and fade are enabled, the fade runs during retraction. The default erase time is 600 ms, adjustable from 50 to 3000 ms.

Use 2–16 hex colors in #RRGGBB format. When colors is absent, palette selects a built-in gradient by index (0–2). Use `effect.setPalette(1)` to switch back to a built-in palette.

URLs use Pixi Assets and resolve relative to the host page. After passing URLs to the constructor or setConfig, await effect.ready before playing. Handle rejected loads in your app. The second constructor argument accepts Texture instances, URLs or a mix of both and overrides matching JSON entries. Each emitted particle randomly selects one texture. Only string paths are exported. Omit textures in setConfig to keep the current assets or pass an empty textures object to reset them. The host manages the Pixi Assets cache.
Use `taper` from -100 to 500. Above 100, the head width stays fixed while the trailing end expands. Negative values narrow the trailing end, zero keeps a constant width, and positive values widen it. Legacy `widenTail` values map to -100 (false) and 100 (true).

Freehand presets can specify `smoothing` from 0 to 100. The runtime interpolates the saved controls with a centripetal Catmull–Rom curve and samples by arc length. Zero gives straight segments. Omitting the field retains legacy Chaikin smoothing. Simplification runs only in the editor.
