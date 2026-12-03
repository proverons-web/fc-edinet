import assets from "./public-asset-map.json";

const origin = "https://xdfzxulxvfjagxyezqtz.supabase.co";
const prefix = "/storage/v1/object/public/";
const manifest: Record<string,string> = assets;

/** Presentation only: keep canonical CMS URLs intact for edits, exports and deletes. */
export function publicAsset<T extends string | null | undefined>(src: T): T {
  if (!src || !src.startsWith(origin + prefix)) return src;
  try {
    const url = new URL(src);
    if (url.origin !== origin || url.search || url.hash || !url.pathname.startsWith(prefix)) return src;
    const key = decodeURIComponent(url.pathname.slice(prefix.length));
    return (Object.hasOwn(manifest, key) ? manifest[key] : src) as T;
  } catch { return src; }
}
