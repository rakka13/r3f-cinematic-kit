// Contact sheet of one composition, to judge a shot before the full render.
//   node scripts/storyboard.mjs <composition> <out.png> <t1,t2,...> [columns] [scale]
// Set BUNDLE=<folder> to reuse a bundle made with `npx remotion bundle`, so several sheets can run at once.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, openBrowser, renderStill, selectComposition } from "@remotion/renderer";

const [id, out, times, columns = "4", scale = "0.5"] = process.argv.slice(2);
if (!times) {
  console.error("usage: storyboard.mjs <composition> <out.png> <t1,t2,...> [columns] [scale]");
  process.exit(1);
}
const chromiumOptions = { gl: "angle" };
const started = Date.now();
const shared = process.env.BUNDLE;
const serveUrl =
  shared ??
  (await bundle({ entryPoint: path.resolve("examples/index.tsx"), publicDir: path.resolve("examples/public") }));
await ensureBrowser();
const browser = await openBrowser("chrome", { chromiumOptions });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "storyboard-"));
try {
  const options = {
    serveUrl,
    chromiumOptions,
    puppeteerInstance: browser,
    timeoutInMilliseconds: 90000,
    onBrowserLog: (l) => l.type === "error" && console.log(l.text.slice(0, 600)),
  };
  const composition = await selectComposition({ ...options, id });
  const shots = [];
  for (const s of times.split(",").map(Number)) {
    const { buffer } = await renderStill({
      ...options,
      composition,
      imageFormat: "jpeg",
      scale: Number(scale),
      frame: Math.min(composition.durationInFrames - 1, Math.round(s * composition.fps)),
    });
    shots.push(`<figure><img src="data:image/jpeg;base64,${buffer.toString("base64")}"><b>${s} s</b></figure>`);
  }
  const n = Math.min(Number(columns), shots.length);
  const width = Math.round(composition.width * scale) * n;
  const height = Math.round(composition.height * scale) * Math.ceil(shots.length / n);
  const html = path.join(tmp, "sheet.html");
  fs.writeFileSync(
    html,
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${n},1fr);width:${width}px}figure{margin:0;position:relative;line-height:0}img{width:100%}b{position:absolute;left:10px;bottom:22px;color:#ffeb78;font:700 20px sans-serif;text-shadow:0 0 4px #000}</style>${shots.join("")}`,
  );
  const page = await browser.newPage({
    context: () => null,
    logLevel: "error",
    indent: false,
    pageIndex: 0,
    onBrowserLog: null,
    onLog: () => undefined,
  });
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.goto({ url: `file:///${html.replaceAll("\\", "/")}`, timeout: 30000 });
  const client = page._client();
  const { value } = await client.send("Page.captureScreenshot", { format: "png" });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, Buffer.from(value.data, "base64"));
  console.log(`${shots.length} pictures, ${((Date.now() - started) / 1000).toFixed(0)} s -> ${out}`);
} finally {
  await browser.close({ silent: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!shared) fs.rmSync(serveUrl, { recursive: true, force: true });
}
