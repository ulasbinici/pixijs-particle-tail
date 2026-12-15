import { build } from "esbuild";
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const { outputFiles } = await build({
  stdin: {
    resolveDir: resolve("node_modules/tail-test"),
    contents: `
 import {ParticleTail} from "pixi-particle-tail"
 import {Application,Texture} from "pixi.js"
 window.run=async()=>{
  const app=new Application()
  await app.init({width:1920,height:1080,background:0xffffff,autoStart:false})
  const cfg={speed:1000,trailErase:true,eraseMs:600,colors:["#ff0000","#00ff00"],path:[[100,500],[1100,500]],dimmer:true,dimPercent:40,vignette:true,vignettePercent:80,textures:{star:"/bg_main.png"}}
  const a=new ParticleTail(cfg)
  await a.ready
  const b=new ParticleTail({speed:300},{star:Texture.WHITE,particles:[Texture.WHITE]})
  const before=app.ticker.count
  b.attach(app.ticker)
  b.destroy()
  if(app.ticker.count!==before||Texture.WHITE.destroyed||a.settings.speed!==1000)throw Error("Instance isolation")
  app.stage.addChild(a)
  a.advance(1000)
  const rope=a.children[2].children[1]
  const lengths=[]
  for(const dt of [0,300,300]){
   a.advance(dt)
   app.render()
   lengths.push(rope.visible?Math.round(rope.geometry.points.at(-1).x-rope.geometry.points[0].x):0)
  }
  a.animationVisible=false
  const pixels=app.renderer.extract.pixels({target:app.stage,frame:app.screen,clearColor:0xffffff}).pixels
  const values=[pixels[0],pixels[(1920*540+960)*4]]
  const result=a.exportConfig()
  a.destroy()
  app.destroy()
  return {lengths,values,result}
 }
 `,
  },
  write: false,
  bundle: true,
  format: "iife",
});
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage();
  await p.route("http://localhost:3000/test", (r) =>
    r.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await p.goto("http://localhost:3000/test");
  await p.addScriptTag({ content: outputFiles[0].text });
  const { lengths, values, result } = await p.evaluate(() => window.run());
  console.log(lengths, values, result.colors, result.textures);
  assert.deepEqual(lengths, [850, 425, 0]);
  assert(values[0] < values[1] && Math.abs(values[1] - 153) < 3);
  assert.deepEqual(result.colors, ["#ff0000", "#00ff00"]);
  assert.equal(result.textures.star, "/bg_main.png");
} finally {
  await browser.close();
}


