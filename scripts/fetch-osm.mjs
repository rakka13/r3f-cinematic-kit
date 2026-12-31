// Downloads buildings and streets from OpenStreetMap and writes the small format of src/osm.ts.
//   node scripts/fetch-osm.mjs <latitude> <longitude> <radius in metres> <out.json>
// Please be gentle with the free Overpass servers, and credit "© OpenStreetMap contributors" in your video.
import fs from "node:fs";

const [lat, lon, radius] = process.argv.slice(2, 5).map(Number);
const out = process.argv[5];
if (![lat, lon, radius].every(Number.isFinite) || !out) {
  console.error("usage: fetch-osm.mjs <latitude> <longitude> <radius in metres> <out.json>");
  process.exit(1);
}
const KX = 111320 * Math.cos((lat * Math.PI) / 180);
const KZ = 110574;
const WIDTH = { motorway: 26, trunk: 22, primary: 17, secondary: 12, tertiary: 8, residential: 5 };
const box = [lat - radius / KZ, lon - radius / KX, lat + radius / KZ, lon + radius / KX]
  .map((v) => v.toFixed(6))
  .join();
const query = `[out:json][timeout:50];(way["building"](${box});way["highway"~"^(${Object.keys(WIDTH).join("|")})$"](${box}););out geom qt;`;

const response = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: { "User-Agent": "r3f-cinematic-kit/0.2" },
  body: new URLSearchParams({ data: query }),
});
if (!response.ok) throw new Error(`Overpass answered ${response.status}, try again in a minute`);
const { elements } = await response.json();

const number = (v) => Number.parseFloat(String(v ?? "").replace(",", ".")) || 0;
const round = (v) => Math.round(v * 10) / 10;
const point = (g) => [round((g.lon - lon) * KX), round((lat - g.lat) * KZ)];
const inside = ([x, z]) => Math.abs(x) <= radius && Math.abs(z) <= radius;
const area = (p) =>
  Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2;

const b = [];
const r = [];
for (const { id, tags = {}, geometry = [] } of elements) {
  let p = geometry.filter(Boolean).map(point);
  if (p.length < 2) continue;
  if (tags.building) {
    if (p[0].join() === p[p.length - 1].join()) p = p.slice(0, -1);
    const size = p.length < 3 ? 0 : area(p);
    if (size < 60) continue; // sheds
    // no height in the map: guess from the footprint
    const height =
      number(tags.height) || number(tags["building:levels"]) * 3.6 || (size < 250 ? 4 : size < 900 ? 9 : 16) + (id % 5);
    b.push([round(height), ...p.flat()]);
  } else {
    // streets run on outside the box: keep only the parts inside
    let piece = [];
    const close = () => {
      if (piece.length > 1) r.push([WIDTH[tags.highway], ...piece.flat()]);
      piece = [];
    };
    for (const q of p) inside(q) ? piece.push(q) : close();
    close();
  }
}
fs.writeFileSync(out, JSON.stringify({ b, r }));
console.log(`${b.length} buildings, ${r.length} streets -> ${out}`);
