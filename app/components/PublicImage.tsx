import { publicAsset } from "@/lib/public-asset";
import Image from "next/image";
import type { CSSProperties } from "react";
import NewsCoverImage from "./NewsCoverImage";

/**
 * Responsive images for media served from the club's public Supabase Storage.
 *
 * Only our public bucket URLs go through Next's image optimizer. Editorial
 * embeds hosted elsewhere retain a native img to avoid untrusted remote hosts,
 * and to preserve existing CMS URLs without adding wildcard remotePatterns.
 */
type Props = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  className?: string;
  style?: CSSProperties;
  eager?: boolean;
};

export function isOptimizablePublicImage(src: string): boolean {
  if (src.startsWith("/brand/")) return true;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return false;
  try {
    const actual = new URL(src);
    const trusted = new URL(base);
    return actual.protocol === "https:"
      && actual.host === trusted.host
      && actual.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

/** Already resized by AlbumPhotoUploader; do not create more Vercel derivatives. */
export function isPreparedAlbumThumbnail(src: string): boolean {
  if (!isOptimizablePublicImage(src) || src.startsWith("/brand/")) return false;
  try {
    const url = new URL(src);
    return url.pathname.startsWith("/storage/v1/object/public/media/")
      && /\/albums\/[^/]+\/\d+-\d+-[a-z0-9]+-thumb\.webp$/.test(url.pathname);
  } catch { return false; }
}

export default function PublicImage({
  src, alt, width, height, sizes, className, style, eager = false,
}: Props) {
  if (className?.includes("newsCoverManaged")) {
    return <NewsCoverImage src={src} alt={alt} width={width} height={height} className={className} style={style} eager={eager} />;
  }
  if (isOptimizablePublicImage(src) && !isPreparedAlbumThumbnail(src)) {
    return <Image
      src={publicAsset(src)}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      className={className}
      style={style}
      loading={eager ? "eager" : "lazy"}
      {...(eager ? { fetchPriority: "high" as const } : {})}
    />;
  }

  // Native fallback for externally hosted pictures (newsrooms sometimes embed
  // image URLs outside the club's Supabase project).
  return <img
    src={publicAsset(src)}
    alt={alt}
    width={width}
    height={height}
    className={className}
    style={style}
    loading={eager ? "eager" : "lazy"}
    decoding="async"
    {...(eager ? { fetchPriority: "high" as const } : {})}
  />;
}
