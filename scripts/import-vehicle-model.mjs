// Optimizes a Sketchfab vehicle model (GLB) for the web and prints the catalog.json "model" entry.
// Usage:
//   node scripts/import-vehicle-model.mjs <sketchfab-uid> <name> [downloaded.glb] [simplify-ratio]
// Without a local file the GLB is downloaded via the API (needs $env:SKETCHFAB_TOKEN).
// Result: public/vehicles/<name>.glb
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [uid, name, file, ratio = "0.35"] = process.argv.slice(2);
const token = process.env.SKETCHFAB_TOKEN;
if (!uid || !name || (!file && !token)) {
  console.error("Usage: node scripts/import-vehicle-model.mjs <sketchfab-uid> <name> [downloaded.glb] [simplify-ratio]");
  process.exit(1);
}

const api = (path) =>
  fetch(`https://api.sketchfab.com/v3/models/${uid}${path}`, { headers: token ? { Authorization: `Token ${token}` } : {} }).then(async (r) => {
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    return r.json();
  });

const info = await api("");
let raw = file;
if (raw) {
  if (!existsSync(raw)) throw new Error(`File not found: ${raw}`);
} else {
  const links = await api("/download");
  if (!links.glb?.url) throw new Error("No GLB download offered for this model.");
  raw = join(tmpdir(), `${uid}.glb`);
  const bytes = new Uint8Array(await (await fetch(links.glb.url)).arrayBuffer());
  writeFileSync(raw, bytes);
  console.log(`downloaded ${(bytes.length / 1e6).toFixed(1)} MB`);
}

mkdirSync("public/vehicles", { recursive: true });
const out = `public/vehicles/${name}.glb`;
execFileSync(
  "npx",
  [
    "-y", "@gltf-transform/cli@4", "optimize", `"${raw}"`, out,
    "--compress", "meshopt",
    "--texture-compress", "webp",
    "--texture-size", "1024",
    "--simplify-ratio", ratio,
    "--simplify-error", "0.0008",
  ],
  { stdio: "inherit", shell: true },
);

console.log(
  JSON.stringify(
    {
      src: `vehicles/${name}.glb`,
      front: "+z",
      title: info.name,
      author: info.user?.displayName || info.user?.username,
      license: info.license?.label === "CC Attribution" ? "CC BY 4.0" : info.license?.label,
      sourceUrl: info.viewerUrl,
    },
    null,
    2,
  ),
);
