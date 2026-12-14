import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { copyPublicMedia } from "./migration_tools.mjs";

const args = process.argv.slice(2);
const catalogIndex = args.indexOf("--catalog-json");
const outputIndex = args.indexOf("--output-dir");
if (catalogIndex < 0 || outputIndex < 0) {
  throw new Error("Usage: node copy_public_media.mjs --catalog-json <file> --output-dir <dir>");
}
const payload = JSON.parse(await readFile(args[catalogIndex + 1], "utf8"));
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const copied = await copyPublicMedia(payload.media, resolve(root, "backend/uploads"), args[outputIndex + 1]);
console.error(`Copied ${copied} public media file(s). No R2 upload was performed.`);
