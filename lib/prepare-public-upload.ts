import "server-only";
import sharp from "sharp";

/** Normalize raster uploads without cropping or enlarging. Keep valid SVG logos as-is. */
export async function preparePublicUpload(file: File, maxDimension: number): Promise<File> {
  if (file.type === "image/svg+xml") return file;
  const input = Buffer.from(await file.arrayBuffer());
  const image = sharp(input, { limitInputPixels: 40_000_000 });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) > 1) return file; // do not remove animation
  const result = await image.rotate().resize({
    width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true,
  }).webp({ quality: 85 }).toBuffer();
  if (result.length >= input.length && Math.max(metadata.width ?? 0, metadata.height ?? 0) <= maxDimension) return file;
  return new File([new Uint8Array(result)], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
}
