import { publicAsset } from "@/lib/public-asset";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PhotoShareButton from "@/app/components/PhotoShareButton";
import PublicBackLink from "@/app/components/PublicBackLink";
import { createPublicClient } from "@/lib/supabase/public";
import type { MediaPhoto } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { publicText } from "@/lib/i18n";
import { publicMetadata } from "@/lib/seo";
export const dynamic="force-dynamic";
type PageProps={params:Promise<{id:string}>};
const getPhoto=cache(async(id:string)=>{const supabase=createPublicClient();const {data}=await supabase.from("media_photos").select(`*,album:media_albums!media_photos_album_id_fkey(id,title,slug,description,event_date,location,cover_image_url,is_published,display_order,created_at,updated_at)`).eq("id",id).eq("is_published",true).maybeSingle();if(!data)return null;const album=data.album as unknown as {is_published?:boolean}|null;if(!album?.is_published)return null;return data as unknown as MediaPhoto});
export async function generateMetadata({params}:PageProps):Promise<Metadata>{const locale=await getLocale();const {id}=await params;const photo=await getPhoto(id);if(!photo)return{title:publicText[locale].media.photoTitle};const albumTitle=photo.album?.title||"FC Edineț";const title=photo.caption||albumTitle;return publicMetadata({title,description:`${title} — FC Edineț`,path:`/media/photo/${encodeURIComponent(id)}`,locale,image:photo.image_url,type:"article"})}
export default async function MediaPhotoPage({params}:PageProps){const locale=await getLocale();const text=publicText[locale].media;const {id}=await params;const photo=await getPhoto(id);if(!photo)return notFound();const album=photo.album;const title=photo.caption||album?.title||"FC Edineț";return <main className="singlePhotoPage"><section className="singlePhotoStage"><div className="container"><div className="singlePhotoTopbar"><PublicBackLink fallbackHref={album?`/media/${album.slug}`:"/media"} locale={locale} label={text.backAlbum.replace(/^←\s*/, "")} /><PhotoShareButton photoId={photo.id} title={title} text={{ share:text.share, copied:text.copied, copyLink:text.copyLink, close:text.close }}/></div><div className="singlePhotoImage"><img src={publicAsset(photo.image_url)} alt={title}/></div><div className="singlePhotoInfo"><div><p className="eyebrow blue">{album?.title||"FC EDINEȚ MEDIA"}</p><h1>{title}</h1>{photo.photographer&&<p>{text.photoBy}: {photo.photographer}</p>}</div><PhotoShareButton photoId={photo.id} title={title} compact text={{ share:text.share, copied:text.copied, copyLink:text.copyLink, close:text.close }}/></div></div></section></main>}
