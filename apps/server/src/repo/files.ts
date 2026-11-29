// Photos and generated assets: bytes on disk under DATA_DIR, metadata rows append-only.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { db, sqlite } from "../db/client";
import { assets, photos } from "../db/schema";
import { dataPath } from "../env";
import { newId, nowIso } from "./actor";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/gif": "gif" };
export const ALLOWED_IMAGE_TYPES = Object.keys(EXT);

interface FileRow {
  id: string;
  path: string;
  mime: string;
  created_at: string;
}
const qPhoto = sqlite.query<FileRow, [string]>(`SELECT id, path, mime, created_at FROM photos WHERE id = ?`);
const qLatestPhoto = sqlite.query<FileRow, []>(`SELECT id, path, mime, created_at FROM photos ORDER BY created_at DESC LIMIT 1`);
const qRecentPhotos = sqlite.query<FileRow, [number]>(`SELECT id, path, mime, created_at FROM photos ORDER BY created_at DESC LIMIT ?`);
const qAsset = sqlite.query<FileRow, [string]>(`SELECT id, path, mime, created_at FROM assets WHERE id = ?`);

async function store(dir: string, id: string, mime: string, bytes: Uint8Array): Promise<string> {
  const rel = `${dir}/${id}.${EXT[mime] ?? "bin"}`;
  const abs = dataPath(rel);
  mkdirSync(dirname(abs), { recursive: true });
  await Bun.write(abs, bytes);
  return rel;
}

export interface StoredFile {
  id: string;
  mime: string;
  createdAt: string;
  file: ReturnType<typeof Bun.file>;
  /** synchronous read (codemode host functions are sync) */
  readSync: () => Buffer;
}
const open = (r: FileRow | null): StoredFile | null =>
  r ? { id: r.id, mime: r.mime, createdAt: r.created_at, file: Bun.file(dataPath(r.path)), readSync: () => readFileSync(dataPath(r.path)) } : null;

export const photoStore = {
  async add(mime: string, bytes: Uint8Array): Promise<string> {
    const id = newId("ph");
    const path = await store("photos", id, mime, bytes);
    db.insert(photos).values({ id, path, mime, bytes: bytes.byteLength, createdAt: nowIso() }).run();
    return id;
  },
  get: (id: string): StoredFile | null => open(qPhoto.get(id)),
  latest: (): StoredFile | null => open(qLatestPhoto.get()),
  recent: (n: number): StoredFile[] => qRecentPhotos.all(n).map((r) => open(r)).filter((f): f is StoredFile => f !== null),
};

export const assetStore = {
  async add(mime: string, bytes: Uint8Array, recipeId: string | null, note: string | null): Promise<string> {
    const id = newId("as");
    const path = await store("assets", id, mime, bytes);
    db.insert(assets).values({ id, path, mime, recipeId, note, createdAt: nowIso() }).run();
    return id;
  },
  get: (id: string): StoredFile | null => open(qAsset.get(id)),
};
