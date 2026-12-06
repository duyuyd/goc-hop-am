import { access, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve("public/_worker.js");
const candidates = [resolve("dist"), resolve("dist/client"), resolve("dist/static")];
let copied = 0;

await access(source);
for (const directory of candidates) {
  try {
    await access(directory);
    await copyFile(source, resolve(directory, "_worker.js"));
    copied++;
    console.log("Pages proxy worker copied to " + directory);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

if (!copied) {
  throw new Error("No supported Cloudflare Pages output directory found under dist/.");
}
