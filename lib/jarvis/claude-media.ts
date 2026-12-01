import sharp from "sharp";
import type { ClaudeBlock } from "./claude";

// Keep visual inputs comfortably below provider limits while preserving the originals for publication.
export async function claudeImage(bytes: Buffer, maxHeight = 1800): Promise<ClaudeBlock> {
  const preview = await sharp(bytes).rotate().resize({ width: 1800, height: maxHeight, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
  return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: preview.toString("base64") } };
}
