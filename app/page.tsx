import { publicAsset } from "@/lib/public-asset";
import type { CSSProperties } from "react";
import Link from "next/link";
import PublicImage from "@/app/components/PublicImage";
import OnSiteEditorAction from "@/app/components/OnSiteEditorAction";
import { canCurrentUserEdit } from "@/lib/public-editor-role";
import ResponsiveHeroImage from "@/app/components/ResponsiveHeroImage";
import StandingsTable from "@/app/components/StandingsTable";
import RecentMatchesCarousel from "@/app/components/RecentMatchesCarousel";
import YouTubePlayer from "@/app/components/YouTubePlayer";
import FormMatchDots from "@/app/components/FormMatchDots";
import { createPublicClient } from "@/lib/supabase/public";
import { getLocale } from "@/lib/locale";
import { publicSectionMetadata } from "@/lib/seo";
import {competitionName} from "@/lib/competition";
import { matchWinner, cupResultDetail } from "@/lib/cup-results";
import { dateLocale, localized, publicText, type Locale } from "@/lib/i18n";
import { newsCoverStyle } from "@/lib/news-cover";
import { publicFixture, appearsInDatedCalendar } from "@/lib/match-schedule";
import { defaultHomepageCanvas, normalizeHomepageCanvas } from "@/lib/homepage-canvas";
import { repairHomepageCanvas } from "@/lib/homepage-safe-zone";
import { defaultHeroLayerConfig, heroLayerState, heroLayerStyle, heroLayerVisible, homeHeroLayerDefinitions, normalizeHeroLayerConfig } from "@/lib/hero-builder";
import type {
  ClubMatch,
  Competition,
  HomepageHero,
  HomepageSection,
  HomepageSettings,
  MediaAlbum,
  MediaVideo,
  NewsListArticle,
  Partner,
  Player,
  StandingEntry,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const locale = await getLocale();
  return publicSectionMetadata("home", locale, "/");
}


const CLUB_LOGO = "/brand/fc-edinet-crest.png";

export default async function Home() {
  const locale = await getLocale();
  const text = publicText[locale].home;
  const editorEnabledPromise = canCurrentUserEdit();
  const supabase = createPublicClient();
  const now = new Date().toISOString();

  // Start independent public feeds immediately. They do not depend on the
  // editorial Hero/section settings; only the optional pinned article does.
  const homepageConfigPromise = Promise.all([
    supabase.from("homepage_hero").select("*").eq("id", 1).maybeSingle(),
    supabase.from("homepage_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("homepage_sections").select("*").order("display_order", { ascending: true }),
  ]);
  // Always resolve to a news row or null. Supabase queries are PromiseLike,
  // not native Promises: mixing a PostgrestBuilder with Promise.resolve() in
  // the same callback caused TypeScript TS2345 / TS2339 during `next build`.
  const pinnedNewsPromise = homepageConfigPromise.then(async ([, settingsResult]) => {
    const cfg = settingsResult.data as HomepageSettings | null;
    if (!(cfg?.show_pinned_news && cfg.pinned_news_id)) return null;

    const { data, error } = await supabase
      .from("news")
      .select(`
        id,title,title_ro,slug,excerpt,excerpt_ro,cover_image_url,cover_position_x,cover_position_y,cover_zoom,author_name,status,
        published_at,views,is_featured,category_id,
        category:news_categories(id,name,name_ro,slug)
      `)
      .eq("id", cfg.pinned_news_id)
      .eq("status", "published")
      .lte("published_at", now)
      .maybeSingle();

    return error ? null : data;
  });

  const [playersResult, newsResult, nextMatchResult, recentMatchesResult, competitionResult, partnersResult, pinnedNewsResult, albumsResult, videosResult] = await Promise.all([
    supabase
      .from("players")
      .select("id,first_name,last_name,slug,shirt_number,position,photo_url")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .limit(4),
    supabase
      .from("news")
      .select(`
        id,title,title_ro,slug,excerpt,excerpt_ro,cover_image_url,cover_position_x,cover_position_y,cover_zoom,author_name,status,
        published_at,views,is_featured,category_id,
        category:news_categories(id,name,name_ro,slug)
      `)
      .eq("status", "published")
      .lte("published_at", now)
      .order("is_featured", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(5),
    supabase
      .from("matches")
      .select(matchSelect())
      .or(`status.eq.live,and(status.in.(scheduled,postponed),kickoff.gte.${now})`)
      .order("kickoff", { ascending: true })
      .limit(150),
    supabase
      .from("matches")
      .select(matchSelect())
      .eq("status", "finished")
      .order("kickoff", { ascending: false })
      .limit(80),
    supabase
      .from("competitions")
      .select("*")
      .eq("is_active", true)
      .eq("competition_type", "league")
      .order("name")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("partners")
      .select("id,name,website_url,logo_url")
      .eq("is_active", true)
      .eq("show_on_homepage", true)
      .order("display_order")
      .order("name")
      .limit(20),
    pinnedNewsPromise,
    supabase
      .from("media_albums")
      .select("id,title,slug,description,event_date,location,cover_image_url")
      .eq("is_published", true)
      .order("event_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("media_videos")
      .select("id,title,description,youtube_id,show_on_homepage,published_at")
      .eq("is_published", true)
      .order("show_on_homepage", { ascending: false })
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(3),
  ]);

  const [heroResult, settingsResult, sectionsResult] = await homepageConfigPromise;
  const hero = heroResult.data as HomepageHero | null;
  const settings = settingsResult.data as HomepageSettings | null;
  const sectionRows = (sectionsResult.data ?? []) as HomepageSection[];
  const sectionEnabled = (key: string) => sectionRows.find((row) => row.section_key === key)?.is_enabled !== false;

  const players = (playersResult.data ?? []) as Pick<Player, "id" | "first_name" | "last_name" | "slug" | "shirt_number" | "position" | "photo_url">[];
  const allNews = (newsResult.data ?? []) as unknown as NewsListArticle[];
  const pinnedNews = pinnedNewsResult as unknown as NewsListArticle | null;
  const nextMatch = ((nextMatchResult.data ?? []) as unknown as ClubMatch[]).map(m => publicFixture(m, new Date(now))).find(m => m.status === "live" || (m.status === "scheduled" && appearsInDatedCalendar(m, new Date(now)))) ?? null;
  // The first row of the finished-match feed is also the last match; avoid a duplicate request.
  const lastMatch = (recentMatchesResult.data?.[0] ?? null) as unknown as ClubMatch | null;
  // Cup or friendly next match cannot determine the Liga 2 standings.
  const competition = competitionResult.data as Competition | null;
  const allFinishedMatches = (recentMatchesResult.data ?? []) as unknown as ClubMatch[];
  const activeSeasonName = String(competition?.season ?? "").trim();
  const recentMatches = activeSeasonName
    ? allFinishedMatches.filter((match) => String(match.competition?.season ?? "").trim() === activeSeasonName)
    : allFinishedMatches;
  const partners = (partnersResult.data ?? []) as Pick<Partner, "id" | "name" | "website_url" | "logo_url">[];
  const mediaAlbums = (albumsResult.data ?? []) as Pick<MediaAlbum, "id" | "title" | "slug" | "description" | "event_date" | "location" | "cover_image_url">[];
  const mediaVideos = (videosResult.data ?? []) as Pick<MediaVideo, "id" | "title" | "description" | "youtube_id" | "show_on_homepage" | "published_at">[];

  const leadNews = pinnedNews || allNews[0] || null;
  const latestNews = allNews.filter((article) => String(article.id) !== String(leadNews?.id ?? "")).slice(0, 4);

  let standings: StandingEntry[] = [];
  if (competition) {
    const { data } = await supabase
      .from("standings")
      .select(`
        id,competition_id,team_id,wins,draws,losses,goals_for,goals_against,
        points_adjustment,played,goal_difference,points,
        team:teams!standings_team_id_fkey(
          id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active
        )
      `)
      .eq("competition_id", competition.id)
      .order("points", { ascending: false })
      .order("goal_difference", { ascending: false })
      .order("goals_for", { ascending: false });
    standings = (data ?? []) as unknown as StandingEntry[];
  }

  const formMatches = recentMatches.slice(0, 5);
  const seasonPulse = recentMatches.reduce((acc, match) => {
    const clubIsHome = Boolean(match.home?.is_club);
    const gf = Number((clubIsHome ? match.home_score : match.away_score) ?? 0);
    const ga = Number((clubIsHome ? match.away_score : match.home_score) ?? 0);
    acc.played += 1;
    acc.goalsFor += gf;
    acc.goalsAgainst += ga;
    const winner = matchWinner(match);
    if (winner === "draw") acc.draws += 1;
    else if (winner === (clubIsHome ? "home" : "away")) acc.wins += 1;
    else if (winner) acc.losses += 1;
    return acc;
  }, { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 });
  const clubStandingIndex = standings.findIndex((row) => Boolean(row.team?.is_club));
  const clubStandingPosition = clubStandingIndex >= 0 ? clubStandingIndex + 1 : null;
  const clubStanding = clubStandingIndex >= 0 ? standings[clubStandingIndex] : null;
  const clubPoints = clubStanding ? Number(clubStanding.points ?? 0) : null;
  const featuredAlbum = mediaAlbums[0] ?? null;
  const featuredVideo = mediaVideos.find((video) => Boolean(video.show_on_homepage)) ?? null;

  const editorEnabled = await editorEnabledPromise;
  const heroTitleMain = localized(hero?.title_main, hero?.title_main_ro, locale) || (locale === "ro" ? "UN ORAȘ. O ECHIPĂ." : "ОДИН ГОРОД. ОДНА КОМАНДА.");
  const heroTitleAccent = localized(hero?.title_accent, hero?.title_accent_ro, locale) || (locale === "ro" ? "ȚINTE MAI MARI" : "БОЛЬШИЕ ЦЕЛИ");
  const heroDescription = localized(hero?.description, hero?.description_ro, locale) || (locale === "ro" ? "FC Edineț — forța Nordului. Împreună spre noi victorii!" : "FC Edineț — сила Севера. Вместе к новым победам!");
  const heroOverlay = Math.max(0, Math.min(95, hero?.overlay_opacity ?? 42)) / 100;
  const legacyHeroPosition = legacyHeroCoordinates(hero?.background_position);
  const canvasFallback = defaultHomepageCanvas({
    desktop_position_x: hero?.desktop_position_x ?? legacyHeroPosition.x,
    desktop_position_y: hero?.desktop_position_y ?? legacyHeroPosition.y,
    desktop_zoom_percent: hero?.desktop_zoom_percent,
    mobile_position_x: hero?.mobile_position_x ?? legacyHeroPosition.x,
    mobile_position_y: hero?.mobile_position_y ?? legacyHeroPosition.y,
    mobile_zoom_percent: hero?.mobile_zoom_percent,
    hero_height_desktop: hero?.hero_height_desktop,
    hero_height_mobile: hero?.hero_height_mobile,
    text_alignment: hero?.text_alignment,
    show_match_card: hero?.show_match_card,
  });
  const heroLayers = normalizeHeroLayerConfig(hero?.hero_layer_config, homeHeroLayerDefinitions, defaultHeroLayerConfig(homeHeroLayerDefinitions));
  const heroCanvas = repairHomepageCanvas(normalizeHomepageCanvas(hero?.canvas_config, canvasFallback), canvasFallback, heroLayers);
  const showHeroIntro = heroLayerVisible(heroLayers, "intro");
  const showHeroBackground = heroLayerVisible(heroLayers, "background");
  const showHeroMatchCard = sectionEnabled("matches") && heroLayerVisible(heroLayers, "match_card") && (heroCanvas.desktop.match_visible || heroCanvas.tablet.match_visible || heroCanvas.mobile.match_visible);
  const heroBaseImage = hero?.background_image_url || hero?.tablet_background_image_url || hero?.mobile_background_image_url || null;
  const heroStyle = {
    "--hero-desktop-x": `${heroCanvas.desktop.background_x}%`,
    "--hero-desktop-y": `${heroCanvas.desktop.background_y}%`,
    "--hero-desktop-zoom": heroCanvas.desktop.background_zoom / 100,
    "--hero-tablet-x": `${heroCanvas.tablet.background_x}%`,
    "--hero-tablet-y": `${heroCanvas.tablet.background_y}%`,
    "--hero-tablet-zoom": heroCanvas.tablet.background_zoom / 100,
    "--hero-mobile-x": `${heroCanvas.mobile.background_x}%`,
    "--hero-mobile-y": `${heroCanvas.mobile.background_y}%`,
    "--hero-mobile-zoom": heroCanvas.mobile.background_zoom / 100,
    "--hero-height-desktop": `${heroCanvas.desktop.hero_height}px`,
    "--hero-height-tablet": `${heroCanvas.tablet.hero_height}px`,
    "--hero-height-mobile": `${heroCanvas.mobile.hero_height}px`,
    "--hero-text-desktop-x": `${heroCanvas.desktop.text_x}%`,
    "--hero-text-desktop-y": `${heroCanvas.desktop.text_y}%`,
    "--hero-text-tablet-x": `${heroCanvas.tablet.text_x}%`,
    "--hero-text-tablet-y": `${heroCanvas.tablet.text_y}%`,
    "--hero-text-mobile-x": `${heroCanvas.mobile.text_x}%`,
    "--hero-text-mobile-y": `${heroCanvas.mobile.text_y}%`,
    "--hero-match-desktop-x": `${heroCanvas.desktop.match_x}%`,
    "--hero-match-desktop-y": `${heroCanvas.desktop.match_y}%`,
    "--hero-match-desktop-width": `${heroCanvas.desktop.match_width}px`,
    "--hero-match-tablet-x": `${heroCanvas.tablet.match_x}%`,
    "--hero-match-tablet-y": `${heroCanvas.tablet.match_y}%`,
    "--hero-match-tablet-width": `${heroCanvas.tablet.match_width}px`,
    "--hero-match-mobile-x": `${heroCanvas.mobile.match_x}%`,
    "--hero-match-mobile-y": `${heroCanvas.mobile.match_y}%`,
    "--hero-match-mobile-width": `${heroCanvas.mobile.match_width}px`,
    "--hero-overlay": heroOverlay,
  } as CSSProperties;

  return (
    <main className="fcRefHome">
      <section className="fcRefHero" style={heroStyle}>
        <div className="fcRefHeroMedia" aria-hidden="true" style={{ display: showHeroBackground ? undefined : "none" }}>
          {heroBaseImage ? (
            <ResponsiveHeroImage
              desktop={heroBaseImage}
              tablet={hero?.tablet_background_image_url}
              mobile={hero?.mobile_background_image_url}
            />
          ) : (
            <div className="fcRefHeroFallback"><img src={publicAsset(CLUB_LOGO)} alt="" decoding="async" fetchPriority="high" /></div>
          )}
          <span className="fcRefHeroOverlay" />
        </div>

        <div className="container fcRefHeroGrid">
          <div className="fcRefHeroCopy" data-hero-layer="intro" style={{ zIndex: heroLayerState(heroLayers, "intro").order, display: showHeroIntro ? undefined : "none" }}>
            <div className="fcRefHeroKicker" style={heroLayerStyle(heroLayers, "intro")}>FC EDINEȚ • MOLDOVA</div>
            <h1 style={heroLayerStyle(heroLayers, "intro")}>{heroTitleMain}<span>{heroTitleAccent}</span></h1>
            <p style={heroLayerStyle(heroLayers, "intro")}>{heroDescription}</p>
            <div className="fcRefHeroActions">
              <Link className="fcYellowButton" href={hero?.primary_button_href || "/club/about"}>
                {localized(hero?.primary_button_text, hero?.primary_button_text_ro, locale) || (locale === "ro" ? "DRUMUL NOSTRU" : "НАШ ПУТЬ")} <span>→</span>
              </Link>
              {(hero?.show_secondary_button ?? false) && <Link className="fcGhostButton" href={hero?.secondary_button_href || "/news"}>{localized(hero?.secondary_button_text, hero?.secondary_button_text_ro, locale) || text.allNews}</Link>}
            </div>
          </div>
        </div>

        <div className="container fcRefHeroBottom">
          <span>{locale === "ro" ? "TRADIȚIE" : "ТРАДИЦИЯ"}</span><i>•</i><span>{locale === "ro" ? "UNITATE" : "ЕДИНСТВО"}</span><i>•</i><span>{locale === "ro" ? "VICTORIE" : "ПОБЕДА"}</span>
          <strong>EDINEȚ<br/>{locale === "ro" ? "DOAR ÎNAINTE" : "ТОЛЬКО ВПЕРЁД"}</strong>
        </div>
      </section>

      {settings?.banner_enabled && <section className="fcRefAnnouncement"><div className="container fcRefAnnouncementInner"><div><small>{localized(settings.banner_eyebrow, settings.banner_eyebrow_ro, locale)}</small><strong>{localized(settings.banner_title, settings.banner_title_ro, locale)}</strong></div><Link href={settings.banner_button_href || "/club/about"}>{localized(settings.banner_button_text, settings.banner_button_text_ro, locale) || text.more} →</Link></div></section>}

      {sectionEnabled("matches") && (lastMatch || nextMatch || formMatches.length > 0) && <section className="fcV215PulseSection fcV215MatchDashboardSection">
        <div className="container fcV215MatchDashboard">
          <div className="fcV215DashboardLeft">
            {lastMatch && <Link href={`/matches/${lastMatch.id}`} className="fcV215LastMatch fcV215LastMatchHero fcV215DashboardLastMatch">
              <div className="fcV215LastMatchHead">
                <span>{competitionName(lastMatch.competition,locale) || competitionName(competition,locale) || "Liga 2"}{lastMatch.round ? ` · ${lastMatch.round}` : ""}</span>
              </div>
              <div className="fcV215LastMatchTeams">
                <ReferenceTeam team={lastMatch.home} locale={locale} />
                <div className="fcV215LastScore"><small>{formatMatchShortDate(lastMatch.kickoff, locale)}</small><strong>{lastMatch.home_score}:{lastMatch.away_score}</strong><em>{locale === "ro" ? "SCOR FINAL" : "ФИНАЛЬНЫЙ СЧЁТ"}</em></div>
                <ReferenceTeam team={lastMatch.away} locale={locale} />
              </div>
              <div className="fcV215LastMatchFooter"><span>{locale === "ro" ? "VEZI DETALIILE MECIULUI" : "СМОТРЕТЬ ДЕТАЛИ МАТЧА"}</span><b>{locale === "ro" ? "PROTOCOL" : "ПРОТОКОЛ"} →</b></div>
            </Link>}

            <div className="fcV215FormStats fcV215DashboardForm">
              <div className="fcV215FormHead">
                <div><strong>{locale === "ro" ? "ULTIMELE 5 MECIURI" : "ПОСЛЕДНИЕ 5 МАТЧЕЙ"}</strong></div>
              </div>
              <div className="fcV215FormDots">
                <FormMatchDots matches={formMatches} locale={locale} />
              </div>
              <div className="fcV215DashboardKpis fcV215DashboardKpisFull">
                <span><small>{locale === "ro" ? "POZIȚIE" : "МЕСТО"}</small><strong>{clubStandingPosition ? `#${clubStandingPosition}` : "—"}</strong></span>
                <span><small><span className="dashboardGamesDesktopLabel">{locale === "ro" ? "MECIURI" : "МАТЧИ"}</span><span className="dashboardGamesMobileLabel">{locale === "ro" ? "JOCURI" : "ИГРЫ"}</span></small><strong>{seasonPulse.played}</strong></span>
                <span><small>{locale === "ro" ? "VICTORII" : "ПОБЕДЫ"}</small><strong>{seasonPulse.wins}</strong></span>
                <span><small>{locale === "ro" ? "EGALURI" : "НИЧЬИ"}</small><strong>{seasonPulse.draws}</strong></span>
                <span><small>{locale === "ro" ? "ÎNFRÂNGERI" : "ПОРАЖЕНИЯ"}</small><strong>{seasonPulse.losses}</strong></span>
                <span><small>{locale === "ro" ? "GOLURI" : "МЯЧИ"}</small><strong>{seasonPulse.goalsFor}-{seasonPulse.goalsAgainst}</strong></span>
                <span><small>{locale === "ro" ? "PUNCTE" : "ОЧКИ"}</small><strong>{clubPoints ?? "—"}</strong></span>
              </div>
            </div>
          </div>

          <aside className="fcRefNextMatch fcV215NextMatchDashboard">
            {nextMatch ? <>
              <div className="fcRefCompetition">
                <span className="fcRefMatchChip">{competitionName(nextMatch.competition,locale) || competitionName(competition,locale) || "Liga 2"}</span>
                {nextMatch.round ? <span className="fcRefMatchChip">{nextMatch.round}</span> : null}
                <span className="fcRefMatchChip fcRefMatchChipAccent">{locale === "ro" ? "MECI VIITOR" : "БЛИЖАЙШИЙ МАТЧ"}</span>
              </div>
              <div className="fcRefMatchBody">
                <div className="fcRefMatchTeams">
                  <ReferenceTeam team={nextMatch.home} locale={locale} />
                  <div className="fcRefVs">VS</div>
                  <ReferenceTeam team={nextMatch.away} locale={locale} />
                </div>
                <div className="fcRefMatchFacts">
                  <span><small>{locale === "ro" ? "DATA" : "ДАТА"}</small><strong>{formatMatchDay(nextMatch.kickoff, locale)}</strong></span>
                  <span><small>{locale === "ro" ? "ORA" : "ЧАС"}</small><strong>{formatMatchTime(nextMatch.kickoff, locale)}</strong></span>
                  <span><small>{locale === "ro" ? "STADION" : "СТАДИОН"}</small><strong>{nextMatch.home?.home_stadium || nextMatch.stadium || text.stadiumUnknown}</strong></span>
                </div>
              </div>
              <Link href={`/matches/${nextMatch.id}`} className="fcYellowButton fcRefMatchButton">{locale === "ro" ? "DETALII MECI" : "ПОДРОБНЕЕ О МАТЧЕ"} <span>→</span></Link>
            </> : <div className="fcRefNoMatch">{locale === "ro" ? "Următorul meci nu a fost încă programat." : "Следующий матч пока не назначен."}</div>}
          </aside>

          {featuredVideo ? <article className="fcV215DashboardVideo">
            <div className="fcV215DashboardVideoHead"><span>{locale === "ro" ? "VIDEO" : "ВИДЕО"}</span><b>FC EDINEȚ TV</b></div>
            <YouTubePlayer videoId={featuredVideo.youtube_id} title={featuredVideo.title} className="fcV215DashboardVideoThumb" />
            <div className="fcV215DashboardVideoBody">
              <small>{featuredVideo.published_at ? formatMediaDate(featuredVideo.published_at, locale) : "YOUTUBE"}</small>
              <strong>{featuredVideo.title}</strong>
              <span>{locale === "ro" ? "REDĂ PE SITE • FULLSCREEN DISPONIBIL" : "СМОТРЕТЬ НА САЙТЕ • ДОСТУПЕН FULLSCREEN"}</span>
            </div>
          </article> : <div className="fcV215DashboardVideo fcV215DashboardVideoEmpty"><span>FC EDINEȚ</span><strong>{locale === "ro" ? "Video nou în curând" : "Новое видео скоро"}</strong></div>}
        </div>
      </section>}

      {sectionEnabled("matches") && recentMatches.length > 0 && <section className="fcV215ResultsSection">
        <div className="container">
          <div className="fcV215MatchRail fcV215MatchRailWide">
            <div className="fcV215MatchRailHead">
              <div><span className="fcV215CardLabel">{locale === "ro" ? "REZULTATE" : "РЕЗУЛЬТАТЫ"}</span><strong>{locale === "ro" ? "ULTIMELE MECIURI" : "ПОСЛЕДНИЕ МАТЧИ"}</strong></div>
              <Link href="/matches">{locale === "ro" ? "TOATE MECIURILE" : "ВСЕ МАТЧИ"} →</Link>{editorEnabled && <OnSiteEditorAction href="/admin/matches/new" locale={locale} kind="add" label={locale === "ro" ? "Meci nou" : "Добавить матч"} />}
            </div>
            <RecentMatchesCarousel
              previousLabel={locale === "ro" ? "Meciul precedent" : "Предыдущий матч"}
              nextLabel={locale === "ro" ? "Meciul următor" : "Следующий матч"}
            >
              {recentMatches.map((match) => {
                const clubIsHome = Boolean(match.home?.is_club);
                const decision = matchWinner(match);
                const clubWin = decision === (clubIsHome ? "home" : "away");
                const draw = decision === "draw";
                return (
                  <Link key={match.id} href={`/matches/${match.id}`} prefetch={false} className={`fcRefRecentMatchCard${clubWin ? " is-win" : draw ? " is-draw" : " is-loss"}`}>
                    <div className="fcRefRecentMatchMeta">
                      <span>{competitionName(match.competition,locale) || competitionName(competition,locale) || "Liga 2"}</span>
                      {match.round ? <b>{match.round}</b> : null}
                    </div>
                    <div className="fcRefRecentMatchBody">
                      <RecentMatchTeam team={match.home} locale={locale} />
                      <div className="fcRefRecentMatchScore">
                        <em>{formatMatchShortDate(match.kickoff, locale)}</em>
                        <strong>{match.home_score}:{match.away_score}</strong>
                        {cupResultDetail(match,locale) && <small className="cupResultDetail">{cupResultDetail(match,locale)}</small>}
                        <span>{draw ? (locale === "ro" ? "Egal" : "Ничья") : clubWin ? (locale === "ro" ? "Victorie" : "Победа") : (locale === "ro" ? "Înfrângere" : "Поражение")}</span>
                      </div>
                      <RecentMatchTeam team={match.away} locale={locale} />
                    </div>
                    <div className="fcRefRecentMatchFooter"><b>{locale === "ro" ? "PROTOCOL" : "ПРОТОКОЛ"} →</b></div>
                  </Link>
                );
              })}
            </RecentMatchesCarousel>
          </div>
        </div>
      </section>}

      {(sectionEnabled("news") || sectionEnabled("standings")) && <section className="fcRefDashboardSection">
        <div className="container fcRefDashboard">
          {sectionEnabled("news") && <>
            <div className="fcRefLeadColumn">
              {leadNews ? <Link href={`/news/${leadNews.slug}`} className="fcRefLeadNews">
                <div className="fcRefLeadNewsMedia">{leadNews.cover_image_url ? <PublicImage className="newsCoverManaged" src={leadNews.cover_image_url} alt="" style={newsCoverStyle(leadNews)} width={900} height={620} sizes="(max-width: 767px) 100vw, (max-width: 1200px) 45vw, 600px" /> : <div className="fcRefNewsFallback">FC EDINEȚ</div>}<span>{locale === "ro" ? "ȘTIREA PRINCIPALĂ" : "ГЛАВНАЯ НОВОСТЬ"}</span></div>
                <div className="fcRefLeadNewsBody"><time>{formatNewsDate(leadNews.published_at, locale)}</time><h2>{localized(leadNews.title, leadNews.title_ro, locale)}</h2>{localized(leadNews.excerpt, leadNews.excerpt_ro, locale) && <p>{localized(leadNews.excerpt, leadNews.excerpt_ro, locale)}</p>}<b>{locale === "ro" ? "CITEȘTE" : "ЧИТАТЬ ДАЛЬШЕ"} →</b></div>
              </Link> : <div className="fcRefEmptyCard">{locale === "ro" ? "Publică prima știre." : "Опубликуй первую новость."}</div>}
            </div>

            <div className="fcRefLatestColumn">
              <div className="fcRefPanelTitle"><h2>{locale === "ro" ? "ULTIMELE ȘTIRI" : "ПОСЛЕДНИЕ НОВОСТИ"}</h2><Link href="/news">{locale === "ro" ? "TOATE ȘTIRILE" : "ВСЕ НОВОСТИ"} →</Link>{editorEnabled && <OnSiteEditorAction href="/admin/news/new" locale={locale} kind="add" label={locale === "ro" ? "Știre nouă" : "Добавить новость"} />}</div>
              <div className="fcRefNewsList">{latestNews.length ? latestNews.map((article) => <Link key={article.id} href={`/news/${article.slug}`} prefetch={false} className="fcRefNewsRow"><div>{article.cover_image_url ? <PublicImage className="newsCoverManaged" src={article.cover_image_url} alt="" style={newsCoverStyle(article)} width={300} height={200} sizes="(max-width: 767px) 35vw, 140px" /> : <span>FCE</span>}</div><section><time>{formatNewsDate(article.published_at, locale)}</time><h3>{localized(article.title, article.title_ro, locale)}</h3></section></Link>) : <div className="fcRefEmptyCard compact">{locale === "ro" ? "Nu sunt alte știri." : "Других новостей пока нет."}</div>}</div>
            </div>
          </>}

          {sectionEnabled("standings") && <div className="fcRefTableColumn">
            <div className="fcRefPanelTitle"><h2>{locale === "ro" ? "CLASAMENT" : "ТУРНИРНАЯ ТАБЛИЦА"}</h2><Link href="/standings">{locale === "ro" ? "TOT CLASAMENTUL" : "ВСЯ ТАБЛИЦА"} →</Link></div>
            {standings.length ? <StandingsTable entries={standings} compact limit={8} locale={locale} /> : <div className="fcRefEmptyCard compact">{text.standingsEmpty}</div>}
          </div>}
        </div>
      </section>}

      {sectionEnabled("players") && <section className="fcRefTeamSection">
        <div className="container">
          <div className="fcRefTeamHead"><div><h2>{locale === "ro" ? "ECHIPA NOASTRĂ" : "НАША КОМАНДА"}</h2><p>{locale === "ro" ? "TALENT. CARACTER. UNITATE." : "ТАЛАНТ. ХАРАКТЕР. ЕДИНСТВО."}</p></div><Link href="/team" className="fcOutlineButton">{locale === "ro" ? "TOT LOTUL" : "ВЕСЬ СОСТАВ"} →</Link>{editorEnabled && <OnSiteEditorAction href="/admin/players/new" locale={locale} kind="add" label={locale === "ro" ? "Jucător nou" : "Добавить игрока"} />}</div>
          <div className="fcRefPlayers">{players.slice(0,4).map((player) => <ReferencePlayer key={player.id} player={player} locale={locale} />)}</div>
          <div className="fcRefSignature">Edineț<br/><span>{locale === "ro" ? "în inima noastră!" : "в нашем сердце!"}</span></div>
        </div>
      </section>}

      {sectionEnabled("media") && (featuredAlbum || featuredVideo) && <section className="fcV215MediaSection">
        <div className="container">
          <div className="fcV215SectionHead">
            <div><small>FC EDINEȚ • MEDIA</small><h2>{locale === "ro" ? "Mai aproape de echipă" : "Ближе к команде"}</h2></div>
            <Link href="/media">{locale === "ro" ? "TOT MEDIA" : "ВСЕ МЕДИА"} →</Link>{editorEnabled && <OnSiteEditorAction href="/admin/media" locale={locale} label={locale === "ro" ? "Editează media" : "Редактировать медиа"} />}
          </div>
          <div className="fcV215MediaGrid">
            {featuredAlbum && <Link href={`/media/${featuredAlbum.slug}`} prefetch={false} className="fcV215AlbumCard">
              <div className="fcV215MediaImage">{featuredAlbum.cover_image_url ? <PublicImage src={featuredAlbum.cover_image_url} alt={featuredAlbum.title} width={900} height={600} sizes="(max-width: 767px) 100vw, 50vw" /> : <span>FC EDINEȚ</span>}<i>{locale === "ro" ? "FOTO" : "ФОТО"}</i></div>
              <div><small>{featuredAlbum.event_date ? formatMediaDate(featuredAlbum.event_date, locale) : (locale === "ro" ? "GALERIE" : "ГАЛЕРЕЯ")}</small><h3>{featuredAlbum.title}</h3>{featuredAlbum.location && <p>{featuredAlbum.location}</p>}<b>{locale === "ro" ? "DESCHIDE GALERIA" : "ОТКРЫТЬ АЛЬБОМ"} →</b></div>
            </Link>}
            {featuredVideo && <article className="fcV215VideoCard">
              <YouTubePlayer videoId={featuredVideo.youtube_id} title={featuredVideo.title} className="fcV215MediaImage" />
              <div><small>{featuredVideo.published_at ? formatMediaDate(featuredVideo.published_at, locale) : "YOUTUBE"}</small><h3>{featuredVideo.title}</h3>{featuredVideo.description && <p>{featuredVideo.description}</p>}<b>{locale === "ro" ? "REDĂ VIDEO" : "СМОТРЕТЬ ВИДЕО"} →</b></div>
            </article>}
          </div>
        </div>
      </section>}

      {sectionEnabled("partners") && <section className="fcRefPartnersStrip"><div className="container fcRefPartnersInner"><strong>{locale === "ro" ? "PARTENERII NOȘTRI" : "НАШИ ПАРТНЁРЫ"}</strong><div className="fcRefPartnerLogos">{partners.map((partner) => partner.website_url ? <a key={partner.id} href={partner.website_url} target="_blank" rel="noreferrer"><img src={publicAsset(partner.logo_url)} alt={partner.name} loading="lazy" decoding="async"/></a> : <span key={partner.id}><img src={publicAsset(partner.logo_url)} alt={partner.name} loading="lazy" decoding="async"/></span>)}</div><Link href="/partners">{locale === "ro" ? "ÎMPREUNĂ CONSTRUIM MAI MULT" : "ВМЕСТЕ СТРОИМ БОЛЬШЕ"}</Link></div></section>}
    </main>
  );
}

function RecentMatchTeam({ team, locale }: { team: ClubMatch["home"]; locale: Locale }) {
  const logo = team?.logo_url || (team?.is_club ? CLUB_LOGO : null);
  const fallback = (team?.short_name || team?.name || "FC").slice(0,3).toUpperCase();
  return (
    <div className={`fcRefRecentMatchTeam${team?.is_club ? " is-club" : " is-rival"}`}>
      <div className="fcRefRecentMatchLogoBox" aria-hidden="true">
        <div className="fcRefRecentMatchCrest">
          {logo ? <img src={publicAsset(logo)} alt="" /> : <span>{fallback}</span>}
        </div>
      </div>
      <strong>{team?.short_name || team?.name || (locale === "ro" ? "Echipă" : "Команда")}</strong>
    </div>
  );
}

function ReferenceTeam({ team, locale, label }: { team: ClubMatch["home"]; locale: Locale; label?: string }) {
  const logo = team?.logo_url || (team?.is_club ? CLUB_LOGO : null);
  return <div className="fcRefTeamBadge">{label ? <small>{label}</small> : null}{logo ? <img src={publicAsset(logo)} alt="" /> : <span>{(team?.short_name || team?.name || "FC").slice(0,3).toUpperCase()}</span>}<strong>{team?.short_name || team?.name || (locale === "ro" ? "Echipă" : "Команда")}</strong></div>;
}

function ReferencePlayer({ player, locale }: { player: Pick<Player, "id" | "first_name" | "last_name" | "slug" | "shirt_number" | "position" | "photo_url">; locale: Locale }) {
  const fullName = `${player.first_name} ${player.last_name}`.trim();
  const positionMap = locale === "ro"
    ? { goalkeeper: "PORTAR", defender: "FUNDAȘ", midfielder: "MIJLOCAȘ", forward: "ATACANT" }
    : { goalkeeper: "ВРАТАРЬ", defender: "ЗАЩИТНИК", midfielder: "ПОЛУЗАЩИТНИК", forward: "НАПАДАЮЩИЙ" };
  return <Link href={`/team/${player.slug}`} prefetch={false} className="fcRefPlayerCard">
    <div className="fcRefPlayerPhoto">{player.photo_url ? <PublicImage src={player.photo_url} alt={fullName} width={600} height={760} sizes="(max-width: 767px) 90vw, (max-width: 1200px) 38vw, 300px" /> : <span>FC EDINEȚ</span>}</div>
    <div className="fcRefPlayerShade"/>
    <div className="fcRefPlayerNumber">{player.shirt_number ?? "—"}</div>
    <div className="fcRefPlayerMeta"><strong>{fullName}</strong><span>{positionMap[player.position as keyof typeof positionMap] ?? player.position}</span></div>
  </Link>;
}

function formatNewsDate(value: string | null, locale: Locale) {
  if (!value) return "";
  return new Intl.DateTimeFormat(dateLocale(locale), { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value));
}

function formatMatchDay(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale(locale), { weekday: "long", day: "2-digit", month: "long", timeZone: "Europe/Chisinau" }).format(new Date(value));
}

function formatMatchTime(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale(locale), { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Chisinau" }).format(new Date(value));
}

function formatMatchShortDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale(locale), { day: "2-digit", month: "short", timeZone: "Europe/Chisinau" }).format(new Date(value));
}

function formatMediaDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale(locale), { day: "2-digit", month: "long", year: "numeric", timeZone: "Europe/Chisinau" }).format(new Date(value));
}

function legacyHeroCoordinates(position?: HomepageHero["background_position"] | null) {
  if (position === "top") return { x: 50, y: 0 };
  if (position === "bottom") return { x: 50, y: 100 };
  if (position === "left") return { x: 0, y: 50 };
  if (position === "right") return { x: 100, y: 50 };
  return { x: 50, y: 50 };
}

function matchSelect() {
  return `
    id,competition_id,home_team_id,away_team_id,kickoff,stadium,round,status,
    home_score,away_score,extra_time_played,home_penalties,away_penalties,notes,original_kickoff,
    home:teams!matches_home_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
    away:teams!matches_away_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
    competition:competitions!matches_competition_id_fkey(id,name,name_ro,slug,season,competition_type,is_active)
  `;
}
