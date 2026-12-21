import {
  Assets,
  Container,
  Sprite,
  Point,
  Texture,
  MeshRope,
  type Ticker,
} from "pixi.js";
import { decode, defaults, limits, type Preset } from "./presets.js";
import { paint, star, halo, spark, ribbon } from "./art.js";
export { decode, defaults, limits, maxPoints, type Preset } from "./presets.js";
export { motionPath, cubicPath } from "./path.js";
export interface TailImages {
  star?: Texture | string;
  particles?: (Texture | string)[];
}
export const palettes = [
  ["#ff73c6", "#ffabed", "#a598ff", "#67edff", "#8dffce", "#fffe93", "#ffad48"],
  ["#558aff", "#81faff", "#ffffff", "#6cffff", "#a085ff"],
  ["#ff627d", "#ff994c", "#ffffc0", "#ffce56", "#ff7082"],
];
function renderer(root: Container, initial: ReturnType<typeof decode>) {
  const dimmer = root.addChild(new Sprite(Texture.WHITE));
  dimmer.tint = 0;
  dimmer.width = 1920;
  dimmer.height = 1080;
  const shade = paint(1024, 1024, (c) => {
    const gradient = c.createRadialGradient(512, 512, 0, 512, 512, 710);
    gradient.addColorStop(0, "#0000");
    gradient.addColorStop(0.28, "#0000");
    gradient.addColorStop(0.55, "#0004");
    gradient.addColorStop(0.8, "#000b");
    gradient.addColorStop(1, "#000");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 1024, 1024);
  });
  const vignette = root.addChild(new Sprite(shade));
  vignette.width = 1920;
  vignette.height = 1080;
  const flight = root.addChild(new Container());
  let { route, start, end, palette } = initial;
  const settings = initial.values;
  function sprite(texture: Texture, add = false) {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    if (add) s.blendMode = "add";
    flight.addChild(s);
    return s;
  }
  const initialColors = settings.colors ?? palettes[palette];
  let stripe = ribbon(initialColors, settings.taper);
  let key = initialColors.join();
  let lastTaper = settings.taper;
  const points = Array.from({ length: 120 }, () => new Point());
  const glow = new MeshRope({
    points,
    texture: paint(256, 256, (c) => {
      for (let x = 0; x < 256; x++) {
        c.globalAlpha = (x / 256) * Math.min(1, (256 - x) / 15);
        const g = c.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, "#ff60fa00");
        g.addColorStop(0.5, "#ffb673");
        g.addColorStop(1, "#ff60fa00");
        c.fillStyle = g;
        c.fillRect(x, 0, 1, 256);
      }
    }),
  });
  glow.blendMode = "add";
  const trail = new MeshRope({ points, texture: stripe });
  flight.addChild(glow, trail);
  const soft = paint(256, 256, halo),
    glint = paint(128, 128, spark);

  // Soft overlapping sprites avoid folding a wide glow mesh at sharp turns.
  const lights = points.map(() => {
    const s = sprite(soft, true);
    s.tint = 0xffbd88;
    s.width = s.height = 215;
    return s;
  });
  const particles = Array.from({ length: limits.count[1] }, (_, i) => ({
    s: sprite(i % 3 ? soft : glint, true),
    lastAge: -1,
    offset: (i * 0.61803398875) % 1,
    drift: Math.random() * 2 - 1,
    size: Math.random() ** 3 * 50 + 9,
  }));
  const aura = sprite(soft, true),
    head = sprite(paint(256, 256, star));
  const defaultStar = head.texture;
  let particleImages: Texture[] = [];
  aura.tint = 0xffb440;
  let distance = route ? 0 : -140;
  const pos = new Point();
  function sample(d: number, out: Point) {
    if (route) return route.sample(d, out);
    const u = d / 1920;
    out.set(d, start + (end - start) * u + 255 * Math.sin(u * Math.PI));
  }
  let elapsedAtEnd = 0;
  let previousDistance = -Infinity;
  function draw() {
    dimmer.alpha = settings.dimmer ? settings.dimPercent / 100 : 0;
    vignette.alpha = settings.vignette ? settings.vignettePercent / 100 : 0;
    const colors = settings.colors ?? palettes[palette];
    if (lastTaper !== settings.taper || key !== colors.join()) {
      const old = stripe;
      lastTaper = settings.taper;
      stripe = ribbon(colors, lastTaper);
      trail.texture = stripe;
      key = colors.join();
      old.destroy(true);
    }
    const restarted = distance < previousDistance;
    previousDistance = distance;
    const length = route?.length ?? 1920;
    const current =
      route || settings.trailErase ? Math.min(distance, length) : distance;
    const erase = settings.trailErase
      ? Math.min(1, elapsedAtEnd / settings.eraseMs)
      : 0;
    const leftover = 1 - erase;
    const time = current / 530;
    const tail =
      leftover *
      (route
        ? Math.min(distance, settings.tail, route.length * 0.85)
        : settings.tail);
    sample(current, pos);

    const remaining = Math.max(
      0,
      Math.min(1, (length - current) / (length * 0.2)),
    );
    const factor = remaining * remaining * (3 - 2 * remaining);
    flight.alpha = settings.fadeOut
      ? settings.trailErase
        ? leftover
        : factor
      : 1;
    head.position.copyFrom(pos);
    head.rotation = 0.23 * Math.sin(time * 3) + 0.13;
    head.scale.set(
      (256 / Math.max(head.texture.width, head.texture.height)) *
        settings.scale *
        (settings.scaleDown ? factor : 1),
    );
    aura.width = aura.height = (380 * settings.scale) / 0.68;
    aura.position.copyFrom(pos);
    aura.alpha = (0.87 + 0.12 * Math.sin(time * 8)) * settings.brightness;
    glow.alpha = settings.brightness * leftover;
    trail.visible = tail > 2;
    glow.visible = !route && trail.visible;
    points.forEach((p, i) =>
      sample(current - tail * (1 - i / (points.length - 1)), p),
    );
    lights.forEach((light, i) => {
      light.visible = !!route && trail.visible;
      if (!light.visible) return;
      light.position.copyFrom(points[i]);
      light.alpha = (settings.brightness * (i / points.length) * tail) / 13000;
    });
    particles.forEach(({ s, offset, drift, size }, i) => {
      s.visible = i < settings.count && tail > 2;
      if (!s.visible) return;
      const age = (offset + (current / settings.tail) * 1.1 + 4) % 1;
      const particle = particles[i];
      if (
        particleImages.length &&
        (restarted || particle.lastAge < 0 || age < particle.lastAge)
      ) {
        s.texture =
          particleImages[Math.floor(Math.random() * particleImages.length)];
      }
      particle.lastAge = age;
      sample(current - age * tail, pos);
      const spread =
        drift * settings.spread * (0.23 + age) * Math.min(1, tail / 300);
      s.position.set(
        pos.x + spread * Math.cos(i),
        pos.y + spread * Math.sin(i),
      );
      s.rotation = age * 3;
      const diameter =
        settings.size *
        size *
        (1 - age * 0.63) *
        (1 + 0.24 * Math.sin(40 * age + size));
      s.scale.set(diameter / Math.max(s.texture.width, s.texture.height));
      s.alpha =
        Math.min(0.68, tail / 1350) *
        (1 - age) ** 0.75 *
        (0.68 + 0.32 * Math.sin(age * 31 + offset * 73));
      s.tint = particleImages.length
        ? 0xffffff
        : offset < 0.52
          ? 0xffef91
          : 0xffffff;
    });
  }
  function advance(deltaMS: number) {
    const finish = route?.length ?? 1920;
    distance += (deltaMS * settings.speed) / 1000;
    if (settings.trailErase && distance >= finish) {
      elapsedAtEnd += ((distance - finish) * 1000) / settings.speed;
      distance = finish;
      if (elapsedAtEnd >= settings.eraseMs + 150) {
        replay();
        return;
      }
    } else {
      elapsedAtEnd = 0;
      const endDistance =
        route || settings.fadeOut || settings.scaleDown
          ? finish + settings.speed * 0.25
          : 1970 + settings.tail;
      if (distance > endDistance) distance = route ? 0 : -140;
    }
    draw();
  }
  function setParticles(textures: Texture[]) {
    particleImages = textures;
    particles.forEach((particle, i) => {
      particle.lastAge = -1;
      particle.s.texture = i % 3 ? soft : glint;
      particle.s.blendMode = textures.length ? "normal" : "add";
    });
    draw();
  }
  function replay() {
    elapsedAtEnd = 0;
    distance = route ? 0 : -140;
    draw();
  }
  draw();
  return {
    draw,
    advance,
    replay,
    setParticles,
    settings,
    flight,
    sample,
    setStar(texture?: Texture) {
      head.texture = texture ?? defaultStar;
      draw();
    },
    setPalette(index: number) {
      if (!palettes[index]) throw new RangeError("Invalid palette");
      settings.colors = undefined;
      palette = index;
      draw();
    },
    configure(next: ReturnType<typeof decode>) {
      Object.assign(settings, next.values);
      ({ route, start, end, palette } = next);
      replay();
    },
    exportConfig(): Preset {
      return {
        version: 1,
        ...settings,
        colors: settings.colors?.slice(),
        start,
        end,
        palette,
        smoothing: route?.smoothing,
        anchors: route?.anchors?.map((a) => [...a]),
        path: route?.anchors
          ? []
          : (route?.stroke.map((p) => [p.x, p.y]) ?? []),
      };
    },
    dispose() {
      for (const t of [shade, stripe, glow.texture, soft, glint, defaultStar])
        t.destroy(true);
    },
  };
}

export class ParticleTail extends Container {
  private readonly engine: ReturnType<typeof renderer>;
  private ticker?: Ticker;
  paused = false;
  ready: Promise<void> = Promise.resolve();
  private sources: TailImages = {};
  private generation = 0;
  constructor(config: Partial<Preset> = {}, images: TailImages = {}) {
    super();
    this.engine = renderer(
      this,
      decode({
        ...defaults,
        ...config,
        taper: config.taper ?? (config.widenTail ? 100 : defaults.taper),
      }),
    );
    this.useImages({ ...config.textures, ...images });
  }
  private useImages(images: TailImages) {
    const generation = ++this.generation;
    const { star, particles = [] } = images;
    this.sources = { star, particles: [...particles] };
    const load = (asset: Texture | string) =>
      typeof asset === "string" ? Assets.load<Texture>(asset) : asset;
    if (
      typeof star !== "string" &&
      particles.every((t) => typeof t !== "string")
    ) {
      this.engine.setStar(star);
      this.engine.setParticles(particles as Texture[]);
      this.ready = Promise.resolve();
      return;
    }
    this.ready = Promise.all([
      star ? load(star) : undefined,
      Promise.all(particles.map(load)),
    ]).then(([s, p]) => {
      if (this.destroyed || generation !== this.generation) return;
      this.engine.setStar(s);
      this.engine.setParticles(p);
    });
  }
  set animationVisible(value: boolean) {
    this.engine.flight.visible = value;
  }
  get settings() {
    return this.engine.settings;
  }
  setStar(texture?: Texture) {
    this.useImages({ ...this.sources, star: texture });
  }
  setParticles(textures: Texture[] = []) {
    this.useImages({ ...this.sources, particles: textures });
  }
  setPalette(index: number) {
    this.engine.setPalette(index);
  }
  setConfig(config: Partial<Preset>) {
    this.engine.configure(
      decode({
        ...defaults,
        ...config,
        taper: config.taper ?? (config.widenTail ? 100 : defaults.taper),
      }),
    );
    if (config.textures) this.useImages(config.textures);
  }
  exportConfig() {
    const data = this.engine.exportConfig();
    const star =
      typeof this.sources.star === "string" ? this.sources.star : undefined;
    const particles = this.sources.particles?.filter(
      (p): p is string => typeof p === "string",
    );
    if (star || particles?.length) data.textures = { star, particles };
    return data;
  }
  refresh() {
    this.engine.draw();
  }
  replay() {
    this.paused = false;
    this.engine.replay();
  }
  advance(deltaMS: number) {
    if (!this.paused && !this.destroyed) this.engine.advance(deltaMS);
  }
  private tick = (ticker: Ticker) => this.advance(ticker.deltaMS);
  attach(ticker: Ticker) {
    this.detach();
    this.ticker = ticker;
    ticker.add(this.tick);
    return this;
  }
  detach() {
    this.ticker?.remove(this.tick);
    this.ticker = undefined;
  }
  override destroy() {
    if (this.destroyed) return;
    this.detach();
    this.engine.dispose();
    super.destroy({ children: true });
  }
}
