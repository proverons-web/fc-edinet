import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import PublicImage from "@/app/components/PublicImage";
import { notFound } from "next/navigation";
import NewsCard, { formatNewsDate } from "@/app/components/NewsCard";
import NewsComments from "@/app/components/NewsComments";
import NewsLinkedText from "@/app/components/NewsLinkedText";
import PageHeroShell from "@/app/components/PageHeroShell";
import PublicBreadcrumbs from "@/app/components/PublicBreadcrumbs";
import PublicBackLink from "@/app/components/PublicBackLink";
import JsonLd from "@/app/components/JsonLd";
import ArticleShareButton from "@/app/components/ArticleShareButton";
import { createClient } from "@/lib/supabase/server";
import type { CommentBlock, NewsArticle, NewsComment, NewsListArticle } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { localized, publicText } from "@/lib/i18n";
import { getPublishedSitePageDesign } from "@/lib/page-design";
import { heroLayerStyle, heroLayerVisible } from "@/lib/hero-builder";
import { newsCoverStyle } from "@/lib/news-cover";
import { newsArticleJsonLd, publicMetadata } from "@/lib/seo";
import { SOCIAL_CARD_LAYOUT_VERSION } from "@/lib/social-preview";

export const dynamic = "force-dynamic";
type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const getArticle = cache(async (slug: string): Promise<NewsArticle | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("news").select(`
      id,title,title_ro,slug,excerpt,excerpt_ro,content,content_ro,cover_image_url,cover_position_x,cover_position_y,cover_zoom,author_name,status,
      published_at,created_at,updated_at,views,is_featured,category_id,category:news_categories(id,name,name_ro,slug)
    `).eq("slug", slug).eq("status", "published").lte("published_at", new Date().toISOString()).maybeSingle();
  if (error) return null;
  return data as unknown as NewsArticle | null;
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await getLocale();
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: publicText[locale].news.notFound };
  const title = localized(article.title, article.title_ro, locale);
  const excerpt = localized(article.excerpt, article.excerpt_ro, locale);
  const description = excerpt || `${title} — FC Edineț`;
  const category = localized(article.category?.name, article.category?.name_ro, locale) || undefined;
  return publicMetadata({
    title,
    description,
    path: `/news/${encodeURIComponent(slug)}`,
    locale,
    image: `/news/${encodeURIComponent(slug)}/opengraph-image?v=${encodeURIComponent(article.updated_at || article.published_at || "1")}&layout=${SOCIAL_CARD_LAYOUT_VERSION}`,
    imageWidth: 1200,
    imageHeight: 630,
    type: "article",
    article: {
      publishedTime: article.published_at,
      modifiedTime: article.updated_at || article.published_at,
      authors: [article.author_name || "FC Edineț"],
      section: category,
    },
  });
}

export default async function NewsArticlePage({ params, searchParams }: PageProps) {
  const locale = await getLocale();
  const text = publicText[locale].news;
  const { slug } = await params;
  const query = searchParams ? await searchParams : {};
  const commentNotice = firstParam(query.comment);
  const article = await getArticle(slug);
  if (!article) {
    notFound();
    throw new Error("News article not found");
  }

  const supabase = await createClient();
  const [claimsResult, design] = await Promise.all([supabase.auth.getClaims(), getPublishedSitePageDesign(supabase, "template_news")]);
  const { data: claimsData } = claimsResult;
  const currentUserId = claimsData?.claims?.sub ?? null;

  const commentFields = currentUserId
    ? "id,news_id,user_id,body,status,author_display_name,author_avatar_url,created_at,updated_at"
    : "id,news_id,body,status,author_display_name,author_avatar_url,created_at,updated_at";

  const relatedPromise = article.category_id
    ? supabase.from("news").select(`
        id,title,title_ro,slug,excerpt,excerpt_ro,cover_image_url,cover_position_x,cover_position_y,cover_zoom,author_name,status,
        published_at,created_at,updated_at,views,is_featured,category_id,category:news_categories(id,name,name_ro,slug)
      `).eq("category_id", article.category_id).eq("status", "published").neq("id", article.id)
      .lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(3)
    : Promise.resolve({ data: [] as unknown[] });

  const commentsPromise = supabase
    .from("comments")
    .select(commentFields, { count: "exact" })
    .eq("news_id", article.id)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .limit(100);

  const blockPromise = currentUserId
    ? supabase.from("comment_blocks").select("user_id,reason,blocked_until,blocked_by,created_at,updated_at").eq("user_id", currentUserId).maybeSingle()
    : Promise.resolve({ data: null });

  const [relatedResult, commentsResult, blockResult] = await Promise.all([
    relatedPromise,
    commentsPromise,
    blockPromise,
  ]);

  const related = (relatedResult.data ?? []) as unknown as NewsListArticle[];
  const comments = (commentsResult.data ?? []) as unknown as NewsComment[];
  const activeBlock = (blockResult.data ?? null) as CommentBlock | null;
  const title = localized(article.title, article.title_ro, locale);
  const excerpt = localized(article.excerpt, article.excerpt_ro, locale);
  const content = localized(article.content, article.content_ro, locale);
  const category = localized(article.category?.name, article.category?.name_ro, locale) || text.defaultCategory;
  const paragraphs = content.split(/\n\s*\n/g).map((p) => p.trim()).filter(Boolean);

  const articleInfoLabel = locale === "ro" ? "DETALII" : "ДЕТАЛИ";
  const readingMinutes = Math.max(1, Math.ceil(content.split(/\s+/).filter(Boolean).length / 200));
  const readingLabel = locale === "ro" ? "LECTURĂ" : "ЧТЕНИЕ";
  const readingValue = locale === "ro" ? `${readingMinutes} min` : `${readingMinutes} мин`;
  const updatedLabel = locale === "ro" ? "ACTUALIZAT" : "ОБНОВЛЕНО";
  const showUpdated = Boolean(article.updated_at && article.published_at && Math.abs(new Date(article.updated_at).getTime() - new Date(article.published_at).getTime()) > 60000);
  const articleJsonLd = newsArticleJsonLd({
    slug: article.slug,
    title,
    description: excerpt || `${title} — FC Edineț`,
    image: article.cover_image_url,
    publishedAt: article.published_at,
    updatedAt: article.updated_at || article.published_at,
    authorName: article.author_name,
    section: category,
    locale,
  });

  return <><JsonLd data={articleJsonLd} /><main className="newsArticlePage"><article>
    <PageHeroShell design={design} className="articleHeader" contentClassName="container articleHeaderInner" contentImageUrl={article.cover_image_url} showBackgroundMedia>
      <>
        {heroLayerVisible(design.layer_config,"navigation") && <div className="articleHeroNavigation" style={heroLayerStyle(design.layer_config,"navigation")}><PublicBackLink fallbackHref="/news" locale={locale} className="publicBackOnDark" /><PublicBreadcrumbs locale={locale} items={[{ label: text.title, href: "/news" }, { label: title }]} className="breadcrumbsOnDark" />{design.show_eyebrow && <div className="articleMeta"><span>{category}</span><time>{formatNewsDate(article.published_at, locale)}</time></div>}</div>}
        {heroLayerVisible(design.layer_config,"title") && <h1 style={heroLayerStyle(design.layer_config,"title")}>{title}</h1>}{heroLayerVisible(design.layer_config,"description") && design.show_description && excerpt && <p className="articleLead" style={heroLayerStyle(design.layer_config,"description")}>{excerpt}</p>}
        {heroLayerVisible(design.layer_config,"author") && <div className="articleAuthor" style={heroLayerStyle(design.layer_config,"author")}>{text.author}: <strong>{article.author_name || "FC Edineț"}</strong></div>}
      </>
    </PageHeroShell>
    <div className="container articleLayout articleEditorialLayout"><div className="articleMain">
      {article.cover_image_url ? <div className="articleCoverFrame"><PublicImage className="articleCover newsCoverManaged" src={article.cover_image_url} alt={title} style={newsCoverStyle(article)} width={1280} height={850} sizes="(max-width: 767px) 100vw, (max-width: 1200px) 75vw, 920px" eager /><span>{category}</span></div> : <div className="articleCoverFallback">FC EDINEȚ</div>}
      <div className="articleContent">{paragraphs.length ? paragraphs.map((p, i) => <p key={i}><NewsLinkedText text={p}/></p>) : <p>{text.emptyText}</p>}</div>
    </div><aside className="articleAside"><div className="articleInfoBox articleEditorialInfo"><b>{articleInfoLabel}</b>
      <small>{text.category}</small><strong>{category}</strong><small>{text.published}</small><strong>{formatNewsDate(article.published_at, locale)}</strong>{showUpdated && <><small>{updatedLabel}</small><strong>{formatNewsDate(article.updated_at || article.published_at, locale)}</strong></>}<small>{readingLabel}</small><strong>{readingValue}</strong><small>{text.author.toUpperCase()}</small><strong>{article.author_name || "FC Edineț"}</strong>
    </div><ArticleShareButton slug={article.slug} title={title} locale={locale} /></aside></div>
  </article>

  <NewsComments
    articleId={article.id}
    slug={article.slug}
    locale={locale}
    comments={comments}
    totalCount={commentsResult.count ?? comments.length}
    currentUserId={currentUserId}
    activeBlock={activeBlock}
    notice={commentNotice}
  />

  {related.length > 0 && <section className="section relatedNewsSection"><div className="container"><div className="sectionHeading"><div><p className="eyebrow blue">{text.relatedEyebrow}</p><h2>{text.related}</h2></div><Link href="/news">{text.back.replace("← ", "")} →</Link></div><div className="newsDbGrid relatedGrid">{related.map((item) => <NewsCard key={item.id} article={item} locale={locale} />)}</div></div></section>}
  </main></>;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
