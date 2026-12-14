import { copyFile, mkdir, lstat, stat, constants } from "node:fs/promises";
import { resolve, extname, basename } from "node:path";

export const PUBLIC_MEDIA_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Floating-point SQL values are not accepted");
    if (!Number.isInteger(value)) throw new Error("Floating-point SQL values are not accepted");
    return String(value);
  }
  if (typeof value !== "string") throw new Error("Unsupported SQL value");
  return `'${value.replaceAll("'", "''")}'`;
}

export function idempotentInsert(table, columns, values, conflictColumns) {
  if (columns.length !== values.length) {
    throw new Error(`Column/value count mismatch for ${table}`);
  }
  const assignments = columns
    .filter((column) => !conflictColumns.includes(column))
    .map((column) => `${column}=excluded.${column}`)
    .join(", ");
  return `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${values.map(sqlLiteral).join(", ")}) ON CONFLICT(${conflictColumns.join(", ")}) DO ${assignments ? `UPDATE SET ${assignments}` : "NOTHING"};`;
}

export function fallbackSlug(value) {
  const slug = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
  return slug || "product";
}

export function orderCategories(categories) {
  const remaining = new Map(categories.map((category) => [category.id, category]));
  if (remaining.size !== categories.length) {
    throw new Error("Duplicate category ID in catalog export");
  }
  for (const category of categories) {
    if (category.parent_id !== null && !remaining.has(category.parent_id)) {
      throw new Error(`Missing parent category ${category.parent_id}`);
    }
  }

  const ordered = [];
  while (remaining.size) {
    const ready = [...remaining.values()].filter(
      (category) =>
        category.parent_id === null || !remaining.has(category.parent_id),
    );
    if (!ready.length) throw new Error("Category hierarchy contains a cycle");
    for (const category of ready) {
      ordered.push(category);
      remaining.delete(category.id);
    }
  }
  return ordered;
}

export function validatePublicMediaName(name) {
  if (typeof name !== "string") return false;
  return /^[a-f0-9]{32}\.(png|jpg|jpeg|webp)$/.test(name);
}

export async function copyPublicMedia(manifest, sourceDirectory, outputDirectory) {
  if (!Array.isArray(manifest)) throw new Error("Public media manifest must be an array");

  const sourceRoot = resolve(sourceDirectory);
  const outputRoot = resolve(outputDirectory);
  if (outputRoot === sourceRoot || outputRoot.startsWith(`${sourceRoot}/`) || outputRoot.startsWith(`${sourceRoot}\\`)) {
    throw new Error("Output directory must be outside the uploads directory");
  }
  await stat(sourceRoot);

  const names = new Map();
  for (const item of manifest) {
    if (!item || typeof item !== "object") throw new Error("Invalid public media entry");
    if (!validatePublicMediaName(item.name)) throw new Error("Invalid public media filename");
    const contentType = PUBLIC_MEDIA_TYPES[extname(item.name).toLowerCase()];
    if (item.content_type !== contentType) {
      throw new Error("Public media type does not match its filename");
    }
    names.set(item.name, contentType);
  }

  await mkdir(outputRoot, { recursive: true });
  let copied = 0;
  for (const name of names.keys()) {
    const source = resolve(sourceRoot, name);
    const target = resolve(outputRoot, basename(name));
    if (basename(source) !== name) throw new Error("Invalid public media path");
    const sourceStats = await lstat(source);
    if (sourceStats.isSymbolicLink()) throw new Error("Symbolic links are not allowed in public media");
    await copyFile(source, target, constants.COPYFILE_EXCL).catch((error) => {
      if (error && error.code === "EEXIST") {
        throw new Error(`Refusing to overwrite existing public media: ${name}`);
      }
      throw error;
    });
    copied++;
  }
  return copied;
}
