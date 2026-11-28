/** Shared, side-effect-free formatting rules for the public social cards. */
export const SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const SOCIAL_CARD_LAYOUT_VERSION = "2";
export const SOCIAL_PHOTO_FRAME = { width: 568, height: 510 } as const;

export async function prepareSocialPhoto(bytes: Buffer): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  return sharp(bytes, {limitInputPixels:24_000_000})
    .rotate().resize({...SOCIAL_PHOTO_FRAME,fit:"contain",background:"#092745"})
    .flatten({background:"#092745"}).jpeg({quality:82}).toBuffer();
}

export function socialText(value: string | null | undefined, maxLength = 125): string {
  const text = (value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, Math.max(0, maxLength - 1));
  const space = cut.lastIndexOf(" ");
  return `${space >= maxLength * .65 ? cut.slice(0, space) : cut.trimEnd()}…`;
}

export function socialFontSize(title: string): number {
  const length = title.length;
  return length > 105 ? 43 : length > 74 ? 51 : length > 42 ? 60 : 69;
}

export function socialDate(value: string | null | undefined): string {
  if (!value) return "FC EDINEȚ";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "FC EDINEȚ";
  return new Intl.DateTimeFormat("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Chisinau" }).format(parsed);
}

/** Only our public storage may be fetched by the server-side social renderer. */
export function publicSocialImageUrl(candidate: string | null | undefined, supabaseBase: string | undefined): string | null {
  if (!candidate || !supabaseBase) return null;
  try {
    const url = new URL(candidate);
    const base = new URL(supabaseBase);
    if (url.protocol !== "https:" || base.protocol !== "https:" || url.host !== base.host) return null;
    if (!url.pathname.startsWith("/storage/v1/object/public/")) return null;
    if (url.username || url.password || url.port || url.hash) return null;
    return url.href;
  } catch { return null; }
}

/** Fetch failures should never turn a public OG request into a 500. */
export async function socialPhotoDataUrl(candidate: string | null | undefined): Promise<string | null> {
  const url = publicSocialImageUrl(candidate, process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4500), cache: "no-store", redirect: "error" });
    if (!response.ok) return null;
    const type = response.headers.get("content-type")?.split(";")[0]?.toLowerCase();
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
    if (Number(response.headers.get("content-length") || 0) > 6_000_000) return null;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 6_000_000 || bytes.byteLength === 0) return null;
    // Normalize every format to the exact safe frame before rendering; no crop.
    const jpeg = await prepareSocialPhoto(Buffer.from(bytes));
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch { return null; }
}

/**
 * Stable, transparent team badges for match social cards.
 * Supabase stores team logos as PNG/JPEG/WebP; normalize all of them into a
 * small PNG before passing to Satori, which is more reliable than decoding a
 * remote object or a large original inside ImageResponse.
 */
export async function socialTeamLogoDataUrl(candidate: string | null | undefined): Promise<string | null> {
  const url = publicSocialImageUrl(candidate, process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url) return null;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return null;
    if (Number(response.headers.get("content-length") || 0) > 6_000_000) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 6_000_000) return null;
    const sharp = (await import("sharp")).default;
    const png = await sharp(bytes, { limitInputPixels: 24_000_000 })
      .rotate()
      .resize({ width: 200, height: 200, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Readable club names without oversized type on long opponent names. */
export function socialTeamNameFont(name: string): number {
  return name.length > 29 ? 24 : name.length > 20 ? 27 : name.length > 14 ? 30 : 34;
}
