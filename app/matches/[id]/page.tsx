import { publicAsset } from "@/lib/public-asset";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { cache } from "react";
import PublicBreadcrumbs from "@/app/components/PublicBreadcrumbs";
import PublicBackLink from "@/app/components/PublicBackLink";
import LineupSubstitutionBadge from "./LineupSubstitutionBadge";
import MobileTimelineFilter from "./MobileTimelineFilter";
import MatchShareButton from "../MatchShareButton";
import YouTubePlayer from "@/app/components/YouTubePlayer";
import { videoKindLabel } from "@/lib/media-video";
import type { MediaVideo } from "@/lib/types";
import CalendarIcon from "../CalendarIcon";
import "../fan-actions.css";
import "./match-report-v2298.css";
import "./match-player-navigation-v22910.css";
import "./match-lineup-mobile-v22912.css";
import "./match-media-v2302.css";
import "./match-schedule-v2317.css";
import "./match-cup-two-leg-v2320.css";
import MatchScheduleNotice from "./MatchScheduleNotice";
import { scheduleHistorySelect, scheduleDateLabel, publicFixture, type ScheduleHistoryItem } from "@/lib/match-schedule";
import JsonLd from "@/app/components/JsonLd";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import { getLocale } from "@/lib/locale";
import { secondYellowEventIds } from "@/lib/match-discipline";
import { compareMatchStat } from "@/lib/match-stat-visualization";
import { lineupEventParticipant, lineupEventsForPlayer } from "@/lib/public-match-player-stats";
import { publicText } from "@/lib/i18n";
import { publicMetadata, sportsEventJsonLd } from "@/lib/seo";
import {competitionName} from "@/lib/competition";
import { RELEASE_VERSION } from "@/lib/release";
import { lineupAnchor, playerProfileHref } from "@/lib/player-navigation";
import type { ClubMatch, MatchEvent, MatchLineupEntry, MatchLineupSetting, MatchReport, MatchTeamStatistic } from "@/lib/types";
import { hasRecordedScore, matchScoreText, matchVenue } from "@/lib/public-match-integrity";
import { cupResultDetail } from "@/lib/cup-results";
import { evaluateCupTie, type BracketMatch } from "@/lib/cup-bracket";

export const dynamic = "force-dynamic";

type Locale = "ru" | "ro";

const CLUB_CREST = "/brand/fc-edinet-crest.png";

type Copy = {
  back: string;
  protocol: string;
  notPublished: string;
  notPublishedHint: string;
  timeline: string;
  lineups: string;
  statistics: string;
  starters: string;
  substitutes: string;
  coach: string;
  report: string;
  referee: string;
  attendance: string;
  weather: string;
  pitch: string;
  mvp: string;
  minute: string;
  noEvents: string;
  noLineup: string;
  captain: string;
  formation: string;
  match: string;
  storyEyebrow: string;
  reportEyebrow: string;
  infoEyebrow: string;
  lineupEyebrow: string;
  status: string;
  stadium: string;
};

const copy: Record<Locale, Copy> = {
  ru: {
    back: "← Все матчи",
    protocol: "Протокол матча",
    notPublished: "Подробный протокол ещё не опубликован",
    notPublishedHint: "Счёт и основная информация уже доступны. Составы, события и отчёт появятся после публикации редактором клуба.",
    timeline: "Ход матча",
    lineups: "Составы",
    statistics: "Статистика",
    starters: "Стартовый состав",
    substitutes: "Запасные",
    coach: "Тренер",
    report: "О матче",
    referee: "Судья",
    attendance: "Зрители",
    weather: "Погода",
    pitch: "Поле",
    mvp: "Лучший игрок",
    minute: "мин",
    noEvents: "События не добавлены.",
    noLineup: "Состав пока не опубликован.",
    captain: "капитан",
    formation: "Схема",
    match: "Матч",
    storyEyebrow: "ХРОНОЛОГИЯ",
    reportEyebrow: "ОТЧЁТ",
    infoEyebrow: "ИНФОРМАЦИЯ",
    lineupEyebrow: "СОСТАВЫ",
    status: "Статус",
    stadium: "Стадион",
  },
  ro: {
    back: "← Toate meciurile",
    protocol: "Raportul meciului",
    notPublished: "Raportul detaliat nu este publicat încă",
    notPublishedHint: "Scorul și informația de bază sunt disponibile. Echipele, evenimentele și raportul vor apărea după publicare.",
    timeline: "Desfășurarea meciului",
    lineups: "Loturi",
    statistics: "Statistici",
    starters: "Primul 11",
    substitutes: "Rezerve",
    coach: "Antrenor",
    report: "Despre meci",
    referee: "Arbitru",
    attendance: "Spectatori",
    weather: "Vreme",
    pitch: "Teren",
    mvp: "Jucătorul meciului",
    minute: "min",
    noEvents: "Nu au fost adăugate evenimente.",
    noLineup: "Lotul nu a fost publicat încă.",
    captain: "căpitan",
    formation: "Sistem",
    match: "Meci",
    storyEyebrow: "CRONOLOGIE",
    reportEyebrow: "RAPORT",
    infoEyebrow: "INFORMAȚII",
    lineupEyebrow: "ECHIPE",
    status: "Statut",
    stadium: "Stadion",
  },
};

const eventLabels: Record<Locale, Record<string, string>> = {
  ru: {
    goal: "Гол",
    own_goal: "Автогол",
    penalty_goal: "Гол с пенальти",
    penalty_miss: "Пенальти не реализован",
    yellow_card: "Жёлтая карточка",
    red_card: "Красная карточка",
    substitution: "Замена",
    var: "VAR",
    injury: "Травма",
    other: "Событие",
  },
  ro: {
    goal: "Gol",
    own_goal: "Autogol",
    penalty_goal: "Gol din penalty",
    penalty_miss: "Penalty ratat",
    yellow_card: "Cartonaș galben",
    red_card: "Cartonaș roșu",
    substitution: "Schimbare",
    var: "VAR",
    injury: "Accidentare",
    other: "Eveniment",
  },
};

const positionLabels: Record<Locale, Record<string, string>> = {
  ru: {
    goalkeeper: "Вратарь",
    defender: "Защитник",
    midfielder: "Полузащитник",
    forward: "Нападающий",
  },
  ro: {
    goalkeeper: "Portar",
    defender: "Fundaș",
    midfielder: "Mijlocaș",
    forward: "Atacant",
  },
};

function eventCountsAsGoal(event: MatchEvent) {
  return event.event_type === "goal" || event.event_type === "penalty_goal" || event.event_type === "own_goal";
}

function eventScoringTeamId(event: MatchEvent, match: ClubMatch) {
  const eventTeamId = String(event.team_id);
  if (event.event_type !== "own_goal") return eventTeamId;
  return eventTeamId === String(match.home_team_id) ? String(match.away_team_id) : String(match.home_team_id);
}

function publicRunningScoreByEvent(events: MatchEvent[], match: ClubMatch) {
  let home = 0;
  let away = 0;
  const scores = new Map<string, { home: number; away: number }>();
  for (const event of events) {
    if (!eventCountsAsGoal(event)) continue;
    const scoringTeam = eventScoringTeamId(event, match);
    if (scoringTeam === String(match.home_team_id)) home += 1;
    if (scoringTeam === String(match.away_team_id)) away += 1;
    scores.set(String(event.id), { home, away });
  }
  return scores;
}

function matchSelect() {
  return `id,competition_id,home_team_id,away_team_id,kickoff,stadium,round,status,home_score,away_score,extra_time_played,home_penalties,away_penalties,notes,original_kickoff,schedule_reason_ru,schedule_reason_ro,created_at,updated_at,
  home:teams!matches_home_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
  away:teams!matches_away_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
  competition:competitions!matches_competition_id_fkey(id,name,name_ro,slug,season,season_id,competition_type,is_active)`;
}

const getMatch = cache(async (id: string): Promise<ClubMatch | null> => {
  if (!/^\d+$/.test(id)) return null;
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("matches")
    .select(matchSelect())
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return publicFixture(data as unknown as ClubMatch);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  const { id } = await params;
  const match = await getMatch(id);
  if (!match) return { title: locale === "ro" ? "Meci — FC Edineț" : "Матч — FC Edineț" };
  const home = match.home?.name ?? "—";
  const away = match.away?.name ?? "—";
  const title = `${home} — ${away}`;
  const score = hasRecordedScore(match)
    ? `${match.home_score}:${match.away_score}${cupResultDetail(match,locale) ? ` (${cupResultDetail(match,locale)})` : ""}`
    : null;
  const description = locale === "ro"
    ? `${title}.${score ? ` Scor ${score}.` : ""} Calendar și raportul meciului FC Edineț.`
    : `${title}.${score ? ` Счёт ${score}.` : ""} Дата и протокол матча FC Edineț.`;
  return publicMetadata({
    title,
    description,
    path: `/matches/${encodeURIComponent(id)}`,
    locale,
    image: `/matches/${encodeURIComponent(id)}/opengraph-image?v=${encodeURIComponent(match.updated_at || "1")}&r=${RELEASE_VERSION}`,
    imageWidth: 1200,
    imageHeight: 630,
  });
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Chisinau",
  }).format(new Date(value));
}

function eventMinute(event: MatchEvent) {
  return `${event.minute}${event.stoppage_minute > 0 ? `+${event.stoppage_minute}` : ""}′`;
}

function eventPerson(event: MatchEvent) {
  if (event.event_type === "substitution") {
    return `${event.player_name || "—"} → ${event.related_player_name || "—"}`;
  }
  return event.player_name || event.description || "—";
}

export default async function PublicMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const locale = (await getLocale()) as Locale;
  const t = copy[locale] ?? copy.ru;
  const match = await getMatch(id);
  if (!match) notFound();
  const supabase = createPublicClient();
  // A two-leg shootout is a tie result, not an individual match goal or score.
  let twoLegSummary:{leg:number,total:string|null,penalties:string|null,otherId:string|null}|null=null;
  if(match.competition?.competition_type==="cup"){
    const {data:tie}=await supabase.from("cup_bracket_ties")
      .select("match_id,return_match_id,leg_mode,shootout_home,shootout_away")
      .eq("leg_mode","two_leg")
      .or(`match_id.eq.${id},return_match_id.eq.${id}`).maybeSingle();
    if(tie){
      const otherId=String(tie.match_id)===id?tie.return_match_id:tie.match_id;
      const other=otherId!=null?await getMatch(String(otherId)):null;
      const first=String(tie.match_id)===id?match:other;
      const second=String(tie.return_match_id)===id?match:other;
      const decision=evaluateCupTie({id:0,competition_id:match.competition_id!,stage_order:0,
        stage_name_ru:"Кубок",sort_order:0,leg_mode:"two_leg",
        shootout_home:tie.shootout_home,shootout_away:tie.shootout_away,
        match:first as unknown as BracketMatch|null,return_match:second as unknown as BracketMatch|null});
      twoLegSummary={leg:String(tie.match_id)===id?1:2,
        total:decision.aggregate_home!=null?`${decision.aggregate_home}:${decision.aggregate_away}`:null,
        penalties:decision.shootout?`${tie.shootout_home}:${tie.shootout_away}`:null,
        otherId:otherId==null?null:String(otherId)};
    }
  }
  const {data:scheduleHistoryRows} = await supabase.from("match_schedule_history")
    .select(scheduleHistorySelect).eq("match_id",id)
    .order("changed_at",{ascending:false}).order("id",{ascending:false}).limit(12);
  const scheduleHistory=(scheduleHistoryRows??[]) as ScheduleHistoryItem[];
  // Older installations without migration 074 simply show no photo albums.
  const { data: matchAlbumsData } = await supabase.from("media_albums")
    .select("id,title,slug,cover_image_url,event_date")
    .eq("match_id", id).eq("is_published", true)
    .order("display_order").order("event_date", { ascending: false }).limit(8);
  const matchAlbums = matchAlbumsData ?? [];
  // Before migration 075 an unavailable match_id column yields no video cards.
  const { data: matchVideosData } = await supabase.from("media_videos")
    .select("id,title,youtube_id,video_kind,description,published_at,match_id")
    .eq("match_id", id).eq("is_published", true)
    .order("display_order").order("published_at", { ascending: false, nullsFirst: false }).order("id");
  const matchVideos = (matchVideosData ?? []) as MediaVideo[];

  const { data: reportData } = await supabase
    .from("match_reports")
    .select("*")
    .eq("match_id", id)
    .maybeSingle();
  const report = (reportData as MatchReport | null) ?? null;
  const published = Boolean(report?.is_published);

  let events: MatchEvent[] = [];
  let lineupSettings: MatchLineupSetting[] = [];
  let lineupEntries: MatchLineupEntry[] = [];
  let teamStatistics: MatchTeamStatistic[] = [];
  let playerPhotos = new Map<string, string>();
  let playerSlugs = new Map<string, string>();
  let mvpName: string | null = null;

  if (published) {
    const [eventsResult, settingsResult, entriesResult, teamStatsResult] = await Promise.all([
      supabase.from("match_events").select("*").eq("match_id", id).order("minute").order("stoppage_minute").order("sort_order").order("id"),
      supabase.from("match_lineup_settings").select("*").eq("match_id", id).order("side"),
      supabase.from("match_lineup_entries").select("*").eq("match_id", id).order("side").order("lineup_role").order("slot_number"),
      supabase.from("match_team_statistics").select("*").eq("match_id", id).order("side"),
    ]);
    events = (eventsResult.data ?? []) as MatchEvent[];
    lineupSettings = (settingsResult.data ?? []) as MatchLineupSetting[];
    lineupEntries = (entriesResult.data ?? []) as MatchLineupEntry[];
    teamStatistics = (teamStatsResult.data ?? []) as MatchTeamStatistic[];

    const playerIds = [...new Set(lineupEntries.map((row) => row.player_id).filter(Boolean).map(String))];
    if (playerIds.length > 0) {
      const { data: lineupPlayers } = await supabase.from("players").select("id,photo_url,slug").in("id", playerIds);
      playerPhotos = new Map((lineupPlayers ?? []).filter((row) => row.photo_url).map((row) => [String(row.id), String(row.photo_url)]));
      playerSlugs = new Map((lineupPlayers ?? []).filter((row) => row.slug).map((row) => [String(row.id), String(row.slug)]));
    }

    if (report?.man_of_match_player_id) {
      const { data: player } = await supabase
        .from("players")
        .select("first_name,last_name")
        .eq("id", report.man_of_match_player_id)
        .maybeSingle();
      if (player) mvpName = `${player.first_name} ${player.last_name}`.trim();
    }
  }

  const statusHasScore = match.status === "finished" || match.status === "live";
  const scoreAfterEvent = publicRunningScoreByEvent(events, match);
  const secondYellowIds = secondYellowEventIds(events);
  const eventJsonLd = sportsEventJsonLd(match, locale);
  const firstHalfEvents = events.filter((event) => Number(event.minute) <= 45);
  const secondHalfEvents = events.filter((event) => Number(event.minute) > 45);
  const halfTimeScore = scoreAtEnd(firstHalfEvents, match);
  const homeGoalSummary = goalSummary(events, match, String(match.home_team_id), locale);
  const awayGoalSummary = goalSummary(events, match, String(match.away_team_id), locale);
  const homeYellow = events.filter((event) => event.event_type === "yellow_card" && String(event.team_id) === String(match.home_team_id)).length;
  const awayYellow = events.filter((event) => event.event_type === "yellow_card" && String(event.team_id) === String(match.away_team_id)).length;
  const homeRed = events.filter((event) => (event.event_type === "red_card" || secondYellowIds.has(String(event.id))) && String(event.team_id) === String(match.home_team_id)).length;
  const awayRed = events.filter((event) => (event.event_type === "red_card" || secondYellowIds.has(String(event.id))) && String(event.team_id) === String(match.away_team_id)).length;
  const homeSubs = events.filter((event) => event.event_type === "substitution" && String(event.team_id) === String(match.home_team_id)).length;
  const awaySubs = events.filter((event) => event.event_type === "substitution" && String(event.team_id) === String(match.away_team_id)).length;
  const matchStadium = matchVenue(match);
  const hasInfo = Boolean(matchStadium || report?.referee || report?.attendance != null || report?.weather || report?.pitch_condition || mvpName);
  const homeTeamStats = teamStatistics.find((row) => row.side === "home") ?? null;
  const awayTeamStats = teamStatistics.find((row) => row.side === "away") ?? null;
  const hasTeamStatistics = hasAnyTeamStatistics(homeTeamStats) || hasAnyTeamStatistics(awayTeamStats);
  const mobileEventCounts = {
    goals: events.filter(eventCountsAsGoal).length,
    cards: events.filter((event) => event.event_type === "yellow_card" || event.event_type === "red_card").length,
    substitutions: events.filter((event) => event.event_type === "substitution").length,
  };

  return (
    <>
      <JsonLd data={eventJsonLd} />
      <main className="publicMatchDetailPage premiumMatchReport">
        <section className="publicMatchDetailHero premiumMatchHero">
          <div className="container premiumMatchHeroInner">
            <PublicBackLink fallbackHref="/matches" locale={locale} className="publicBackOnDark" />
            <PublicBreadcrumbs locale={locale} items={[{ label: publicText[locale].matches.title, href: "/matches" }, { label: `${match.home?.name ?? "—"} — ${match.away?.name ?? "—"}` }]} className="breadcrumbsOnDark publicMatchBreadcrumbs" />
            <div className="premiumMatchMetaRow">
              <span className="premiumMatchCompetition">{competitionName(match.competition,locale) || t.match}</span>
              {match.competition?.competition_type==="cup"&&match.competition.slug?<Link href={`/matches/cups/${encodeURIComponent(match.competition.slug)}`} className="premiumMatchCompetition">{locale==="ro"?"Tablou eliminatoriu ↗":"Кубковая сетка ↗"}</Link>:null}
              {match.round ? <span>{match.round}</span> : null}
              <span className={`publicMatchStatusChip status-${match.status}`}>{match.status === "finished" ? (locale === "ro" ? "Final" : "Завершён") : match.status === "live" ? (locale === "ro" ? "ÎN JOC" : "В ИГРЕ") : match.status === "postponed" ? (locale === "ro" ? "Amânat" : "Перенесён") : match.status === "cancelled" ? (locale === "ro" ? "Anulat" : "Отменён") : (locale === "ro" ? "Programat" : "Запланирован")}</span>
              <strong>{match.status === "postponed" || match.status === "cancelled" ? scheduleDateLabel(match,locale) : formatDate(match.kickoff, locale)}</strong>
            </div>
            <div className="publicMatchScoreBoard premiumScoreBoard">
              <PublicTeam team={match.home} />
              <div className="publicMatchBigScore premiumBigScore">
                <b>{statusHasScore ? matchScoreText(match) : "VS"}</b>
                {cupResultDetail(match,locale) && <small className="cupResultDetail cupResultDetailHero">{cupResultDetail(match,locale)}</small>}
                <span>{match.status === "finished" ? (locale === "ro" ? "MECI ÎNCHEIAT" : "МАТЧ ЗАВЕРШЁН") : t.protocol}</span>
              </div>
              <PublicTeam team={match.away} />
            </div>
            <div className="fanMatchHeroActions">
              <MatchShareButton matchId={match.id} homeName={match.home?.name ?? "FC Edineț"} awayName={match.away?.name ?? "—"} locale={locale} />
              {match.status === "scheduled" && new Date(match.kickoff).getTime() > Date.now() ? (
                <a className="fanMatchAction fanMatchCalendar" href={`/api/calendar/${match.id}?lang=${locale}`} download={`fc-edinet-match-${match.id}.ics`}>
                  <CalendarIcon /> {locale === "ro" ? "Adaugă în calendar" : "Добавить в календарь"}
                </a>
              ) : null}
            </div>
            {published && events.length > 0 ? (
              <div className="premiumGoalStrip">
                <div className="goalStripSide is-home"><strong>{match.home?.short_name || match.home?.name || "—"}</strong><span>{homeGoalSummary || "—"}</span></div>
                <i aria-hidden="true" />
                <div className="goalStripSide is-away"><strong>{match.away?.short_name || match.away?.name || "—"}</strong><span>{awayGoalSummary || "—"}</span></div>
              </div>
            ) : null}
          </div>
        </section>

        {twoLegSummary?<section className="cupTwoLegMatchNotice" aria-label={locale==="ro"?"Duel în două manșe":"Двухматчевое противостояние"}>
          <div className="container cupTwoLegMatchNoticeInner">
            <strong>{locale==="ro"?`Cupa · ${twoLegSummary.leg===1?"Turul":"Returul"}`:`Кубок · ${twoLegSummary.leg===1?"Первый матч":"Ответный матч"}`}</strong>
            {twoLegSummary.total?<span>{locale==="ro"?"Scor general":"Сумма двух матчей"}: {twoLegSummary.total}</span>:null}
            {twoLegSummary.penalties?<span>{locale==="ro"?"Lovituri de departajare":"Пенальти"}: {twoLegSummary.penalties}</span>:null}
            {twoLegSummary.otherId?<Link href={`/matches/${twoLegSummary.otherId}`}>{locale==="ro"?"Cealaltă manșă ↗":"Другая встреча ↗"}</Link>:null}
          </div>
        </section>:null}
        <MatchScheduleNotice match={match} history={scheduleHistory} locale={locale} />

        {published ? (
          <nav className="premiumMatchNav" aria-label={locale === "ro" ? "Navigarea raportului" : "Навигация по протоколу"}>
            <div className="container">
              <a href="#overview">{locale === "ro" ? "Rezumat" : "Обзор"}</a>
              {hasTeamStatistics ? <a href="#statistics">{t.statistics}</a> : null}
              <a href="#timeline">{t.timeline}</a>
              <a href="#lineups">{t.lineups}</a>
              {matchAlbums.length ? <a href="#match-gallery">{locale === "ro" ? "Fotografii" : "Фотографии"}</a> : null}
              {matchVideos.length ? <a href="#match-videos">{locale === "ro" ? "Video" : "Видео"}</a> : null}
              {hasInfo ? <a href="#info">{locale === "ro" ? "Informații" : "Информация"}</a> : null}
            </div>
          </nav>
        ) : null}

        <section className="section publicMatchProtocolSection premiumProtocolSection">
          <div className="container premiumProtocolContainer">
            {!published ? (
              <div className="publicMatchProtocolEmpty">
                <strong>{t.notPublished}</strong>
                <span>{t.notPublishedHint}</span>
              </div>
            ) : (
              <div className="premiumMatchContent">
                <section className="premiumOverview" id="overview">
                  <div className="premiumOverviewHead">
                    <div><p className="eyebrow blue">{locale === "ro" ? "REZUMAT" : "ИТОГ МАТЧА"}</p><h2 className="premiumOverviewResultTitle"><span className="premiumOverviewTeam is-home">{match.home?.name ?? "—"}</span> <span className="premiumOverviewScore">{matchScoreText(match, ":")}</span> <span className="premiumOverviewTeam is-away">{match.away?.name ?? "—"}</span></h2>{cupResultDetail(match,locale) && <p className="cupResultDetail cupResultDetailOverview">{cupResultDetail(match,locale)}</p>}</div>
                  </div>
                  <div className="premiumOverviewMetrics">
                    <MatchMetric label={locale === "ro" ? "Goluri" : "Голы"} home={match.home_score} away={match.away_score} />
                    <MatchMetric label={locale === "ro" ? "Cartonașe galbene" : "Жёлтые карточки"} home={homeYellow} away={awayYellow} />
                    <MatchMetric label={locale === "ro" ? "Cartonașe roșii" : "Красные карточки"} home={homeRed} away={awayRed} />
                    <MatchMetric label={locale === "ro" ? "Schimbări" : "Замены"} home={homeSubs} away={awaySubs} />
                  </div>
                </section>

                {hasTeamStatistics ? (
                  <section className="publicMatchPanel premiumStatisticsPanel" id="statistics">
                    <div className="publicMatchSectionHead premiumSectionHead">
                      <p className="eyebrow blue">{locale === "ro" ? "CIFRELE MECIULUI" : "ЦИФРЫ МАТЧА"}</p>
                      <h2>{t.statistics}</h2>
                    </div>
                    <MatchStatisticsPanel
                      home={homeTeamStats}
                      away={awayTeamStats}
                      homeName={match.home?.short_name || match.home?.name || "—"}
                      awayName={match.away?.short_name || match.away?.name || "—"}
                      locale={locale}
                    />
                  </section>
                ) : null}

                <section className="publicMatchPanel premiumTimelinePanel" id="timeline">
                  <div className="publicMatchSectionHead premiumSectionHead"><p className="eyebrow blue">{t.storyEyebrow}</p><h2>{t.timeline}</h2></div>
                  {events.length === 0 ? <div className="adminEmpty">{t.noEvents}</div> : (
                    <HorizontalMatchTimeline
                      events={events}
                      match={match}
                      locale={locale}
                      scoreAfterEvent={scoreAfterEvent}
                      secondYellowIds={secondYellowIds}
                      halfTimeScore={halfTimeScore}
                      mobileEventCounts={mobileEventCounts}
                    />
                  )}
                </section>

                {report?.summary ? (
                  <section className="publicMatchPanel publicMatchReportText premiumReportText">
                    <div className="publicMatchSectionHead premiumSectionHead"><p className="eyebrow blue">{t.reportEyebrow}</p><h2>{locale === "ro" ? "Cronica meciului" : "Отчёт о матче"}</h2></div>
                    <p>{report.summary}</p>
                  </section>
                ) : null}

                <section className="publicMatchPanel publicMatchLineupsPanel premiumLineupsPanel" id="lineups">
                  <div className="publicMatchSectionHead premiumSectionHead"><p className="eyebrow blue">{t.lineupEyebrow}</p><h2>{t.lineups}</h2></div>
                  <div className="publicMatchLineupGrid premiumLineupGrid">
                    <PublicLineup side="home" team={match.home} settings={lineupSettings} entries={lineupEntries} events={events} secondYellowIds={secondYellowIds} playerPhotos={playerPhotos} playerSlugs={playerSlugs} t={t} locale={locale} match={match} scoreAfterEvent={scoreAfterEvent} />
                    <PublicLineup side="away" team={match.away} settings={lineupSettings} entries={lineupEntries} events={events} secondYellowIds={secondYellowIds} playerPhotos={playerPhotos} playerSlugs={playerSlugs} t={t} locale={locale} match={match} scoreAfterEvent={scoreAfterEvent} />
                  </div>
                </section>

                {hasInfo ? <section className="publicMatchPanel premiumInfoPanel" id="info">
                  <div className="publicMatchSectionHead premiumSectionHead compact"><p className="eyebrow blue">{t.infoEyebrow}</p><h2>{t.report}</h2></div>
                  <dl className="premiumMatchFacts">
                    {matchStadium ? <div><dt>{t.stadium}</dt><dd>{matchStadium}</dd></div> : null}
                    {report?.referee ? <div><dt>{t.referee}</dt><dd>{report.referee}</dd></div> : null}
                    {report?.attendance != null ? <div><dt>{t.attendance}</dt><dd>{report.attendance.toLocaleString(locale === "ro" ? "ro-RO" : "ru-RU")}</dd></div> : null}
                    {report?.weather ? <div><dt>{t.weather}</dt><dd>{report.weather}</dd></div> : null}
                    {report?.pitch_condition ? <div><dt>{t.pitch}</dt><dd>{report.pitch_condition}</dd></div> : null}
                    {mvpName ? <div className="is-mvp"><dt>{t.mvp}</dt><dd>★ {mvpName}</dd></div> : null}
                  </dl>
                </section> : null}
              </div>
            )}
          </div>
        </section>
        {matchAlbums.length > 0 ? <section id="match-gallery" className="section matchMediaSection">
          <div className="container">
            <div className="publicMatchSectionHead premiumSectionHead"><p className="eyebrow blue">FC EDINEȚ MEDIA</p><h2>{locale === "ro" ? "Fotografii de la meci" : "Фотографии матча"}</h2></div>
            <div className="matchMediaGrid">{matchAlbums.map((album) => <Link href={`/media/${album.slug}`} className="matchMediaAlbum" key={String(album.id)}>
              {album.cover_image_url ? <img src={publicAsset(album.cover_image_url)} alt="" loading="lazy" decoding="async" /> : <span className="matchMediaNoCover">FC EDINEȚ</span>}
              <span className="matchMediaAlbumTitle">{album.title}<small>{locale === "ro" ? "Deschide albumul →" : "Открыть альбом →"}</small></span>
            </Link>)}</div>
          </div>
        </section> : null}
        {matchVideos.length > 0 ? <section id="match-videos" className="section matchVideoSection">
          <div className="container">
            <div className="publicMatchSectionHead premiumSectionHead"><p className="eyebrow blue">FC EDINEȚ TV</p>
              <h2>{locale === "ro" ? "Video de la meci" : "Видео матча"}</h2></div>
            <div className="matchVideoGrid">
              {matchVideos.map(video => <article className="matchVideoCard" key={String(video.id)}>
                <YouTubePlayer videoId={video.youtube_id} title={video.title}/>
                <div className="matchVideoCopy"><span className="matchVideoType">{videoKindLabel(video.video_kind, locale)}</span>
                  <h3>{video.title}</h3>{video.description && <p>{video.description}</p>}
                </div>
              </article>)}
            </div>
          </div>
        </section> : null}
      </main>
    </>
  );
}

function hasAnyTeamStatistics(row: MatchTeamStatistic | null) {
  if (!row) return false;
  return [
    row.possession_percent,
    row.shots,
    row.shots_on_target,
    row.corners,
    row.fouls,
    row.offsides,
    row.yellow_cards,
    row.red_cards,
    row.passes_attempted,
    row.passes_completed,
    row.saves,
    row.expected_goals,
  ].some((value) => value !== null && value !== undefined);
}

type PublicStatRow = {
  key: string;
  label: string;
  home: number | null;
  away: number | null;
  displayHome?: string;
  displayAway?: string;
};

function passAccuracy(row: MatchTeamStatistic | null) {
  if (!row || row.passes_attempted == null || row.passes_completed == null || row.passes_attempted <= 0) return null;
  return Math.round((Number(row.passes_completed) / Number(row.passes_attempted)) * 100);
}

function MatchStatisticsPanel({
  home,
  away,
  homeName,
  awayName,
  locale,
}: {
  home: MatchTeamStatistic | null;
  away: MatchTeamStatistic | null;
  homeName: string;
  awayName: string;
  locale: Locale;
}) {
  const homePassAccuracy = passAccuracy(home);
  const awayPassAccuracy = passAccuracy(away);
  const labels = locale === "ro" ? {
    possession: "Posesie",
    shots: "Șuturi",
    shotsOnTarget: "Șuturi pe poartă",
    xg: "xG",
    corners: "Cornere",
    fouls: "Faulturi",
    offsides: "Ofsaiduri",
    saves: "Intervenții portar",
    passAccuracy: "Precizia paselor",
  } : {
    possession: "Владение",
    shots: "Удары",
    shotsOnTarget: "Удары в створ",
    xg: "xG",
    corners: "Угловые",
    fouls: "Фолы",
    offsides: "Офсайды",
    saves: "Сейвы",
    passAccuracy: "Точность передач",
  };

  const rows: PublicStatRow[] = [
    { key: "possession", label: labels.possession, home: home?.possession_percent == null ? null : Number(home.possession_percent), away: away?.possession_percent == null ? null : Number(away.possession_percent), displayHome: home?.possession_percent == null ? undefined : `${Number(home.possession_percent)}%`, displayAway: away?.possession_percent == null ? undefined : `${Number(away.possession_percent)}%` },
    { key: "shots", label: labels.shots, home: home?.shots ?? null, away: away?.shots ?? null },
    { key: "shotsOnTarget", label: labels.shotsOnTarget, home: home?.shots_on_target ?? null, away: away?.shots_on_target ?? null },
    { key: "xg", label: labels.xg, home: home?.expected_goals == null ? null : Number(home.expected_goals), away: away?.expected_goals == null ? null : Number(away.expected_goals) },
    { key: "corners", label: labels.corners, home: home?.corners ?? null, away: away?.corners ?? null },
    { key: "fouls", label: labels.fouls, home: home?.fouls ?? null, away: away?.fouls ?? null },
    { key: "offsides", label: labels.offsides, home: home?.offsides ?? null, away: away?.offsides ?? null },
    { key: "saves", label: labels.saves, home: home?.saves ?? null, away: away?.saves ?? null },
    { key: "passAccuracy", label: labels.passAccuracy, home: homePassAccuracy, away: awayPassAccuracy, displayHome: homePassAccuracy == null ? undefined : `${homePassAccuracy}%`, displayAway: awayPassAccuracy == null ? undefined : `${awayPassAccuracy}%` },
  ].filter((row) => row.home !== null || row.away !== null);

  if (rows.length === 0) return null;
  const hasIncompleteRows = rows.some((row) => row.home == null || row.away == null);

  return (
    <div className="matchStatsBoard matchStatsBoardV2298">
      <div className="matchStatsTeams" aria-hidden="true">
        <strong>{homeName}</strong><span>{locale === "ro" ? "MECI" : "МАТЧ"}</span><strong>{awayName}</strong>
      </div>
      <div className="matchStatsRows">
        {rows.map((row) => {
          // Presentation-only calculation: missing values are not zeros.
          const { comparable, homePercent: homeShare, awayPercent: awayShare } = compareMatchStat(row.home, row.away);
          const homeText = row.displayHome ?? (row.home ?? "—");
          const awayText = row.displayAway ?? (row.away ?? "—");
          return (
            <div className={`matchStatRow${comparable ? "" : " is-incomplete"}`} key={row.key}
              role="group" aria-label={`${row.label}: ${homeName} ${homeText}; ${awayName} ${awayText}`}>
              <div className="matchStatValues"><b>{homeText}</b><span>{row.label}</span><b>{awayText}</b></div>
              <div className="matchStatBars" aria-hidden="true">
                <i className="is-home"><span className={row.home === 0 || !comparable ? "is-zero" : undefined} style={{ width: `${homeShare}%` }} /></i>
                <i className="is-away"><span className={row.away === 0 || !comparable ? "is-zero" : undefined} style={{ width: `${awayShare}%` }} /></i>
              </div>
            </div>
          );
        })}
      </div>
      {hasIncompleteRows ? <p className="matchStatsIncompleteNote">{locale === "ro"
        ? "— înseamnă date lipsă. Barele apar doar când sunt completate ambele echipe."
        : "— означает отсутствие данных. Полосы сравнения показываются только при наличии показателей обеих команд."}</p> : null}
    </div>
  );
}

function MatchMetric({ label, home, away }: { label: string; home: number | null; away: number | null }) {
  return <article className="premiumMatchMetric"><span>{label}</span><div><strong>{home ?? "—"}</strong><i>—</i><strong>{away ?? "—"}</strong></div></article>;
}

function scoreAtEnd(events: MatchEvent[], match: ClubMatch) {
  let home = 0;
  let away = 0;
  for (const event of events) {
    if (!eventCountsAsGoal(event)) continue;
    const team = eventScoringTeamId(event, match);
    if (team === String(match.home_team_id)) home += 1;
    if (team === String(match.away_team_id)) away += 1;
  }
  return { home, away };
}

function playerSurnameForDisplay(value: string | null | undefined, isClubPlayer: boolean) {
  const text = String(value || "").trim();
  if (!text) return "—";
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];
  // FC Edineț players are stored as First name + Surname.
  // Opponent players entered manually in Match Center are Surname + First name.
  return isClubPlayer ? parts[parts.length - 1] : parts[0];
}

function goalSummary(events: MatchEvent[], match: ClubMatch, teamId: string, locale: Locale) {
  return events
    .filter(eventCountsAsGoal)
    .filter((event) => eventScoringTeamId(event, match) === teamId)
    .map((event) => {
      const actorTeam = String(event.team_id) === String(match.home_team_id) ? match.home : match.away;
      const suffix = event.event_type === "own_goal" ? (locale === "ro" ? " (AG)" : " (АГ)") : "";
      const surname = playerSurnameForDisplay(event.player_name || event.description, Boolean(actorTeam?.is_club));
      return `${eventMinute(event)} ${surname}${suffix}`;
    })
    .join(", ");
}

function horizontalEventPosition(event: MatchEvent, half: "first" | "second") {
  const minute = Number(event.minute) || 0;
  const safeStart = 4;
  const safeEnd = 96;
  const span = safeEnd - safeStart;
  if (half === "first") {
    const normalized = Math.max(0, Math.min(45, minute)) / 45;
    return safeStart + normalized * span;
  }
  const normalized = Math.max(0, Math.min(45, minute - 45)) / 45;
  return safeStart + normalized * span;
}

function eventDisplayTeamId(event: MatchEvent, match: ClubMatch) {
  return event.event_type === "own_goal" ? eventScoringTeamId(event, match) : String(event.team_id);
}

function eventGlyphClass(event: MatchEvent, secondYellow: boolean) {
  if (secondYellow) return "second-yellow";
  if (event.event_type === "yellow_card") return "yellow-card";
  if (event.event_type === "red_card") return "red-card";
  if (event.event_type === "goal" || event.event_type === "penalty_goal" || event.event_type === "own_goal") return "goal";
  if (event.event_type === "substitution") return "substitution";
  if (event.event_type === "penalty_miss") return "penalty-miss";
  if (event.event_type === "var") return "var";
  if (event.event_type === "injury") return "injury";
  return "other";
}

function FootballIcon({ className = "" }: { className?: string }) {
  return <span className={className} aria-hidden="true">⚽</span>;
}

function EventGlyph({ event, secondYellow }: { event: MatchEvent; secondYellow: boolean }) {
  const kind = eventGlyphClass(event, secondYellow);
  if (kind === "goal") return <span className="horizontalEventGlyph is-goal" aria-hidden="true"><FootballIcon className="matchBallIcon" /></span>;
  const content = kind === "substitution" ? "⇄" : kind === "penalty-miss" ? "×" : kind === "var" ? "VAR" : kind === "injury" ? "+" : kind === "other" ? "•" : "";
  return <span className={`horizontalEventGlyph is-${kind}`} aria-hidden="true">{content}</span>;
}

function buildTimelineLanes(events: MatchEvent[], match: ClubMatch, half: "first" | "second") {
  const state: Record<"home" | "away", { lastPosition: number; lane: number }> = {
    home: { lastPosition: -100, lane: 0 },
    away: { lastPosition: -100, lane: 0 },
  };
  return events.map((event) => {
    const displayTeam = eventDisplayTeamId(event, match);
    const side: "home" | "away" = displayTeam === String(match.home_team_id) ? "home" : "away";
    const position = horizontalEventPosition(event, half);
    const current = state[side];
    const closeToPrevious = position - current.lastPosition < 4.3;
    const lane = closeToPrevious ? Math.min(current.lane + 1, 3) : 0;
    state[side] = { lastPosition: position, lane };
    return { event, side, laneOffset: lane * 24, position };
  });
}

function HorizontalMatchTimeline({ events, match, locale, scoreAfterEvent, secondYellowIds, halfTimeScore, mobileEventCounts }: {
  events: MatchEvent[];
  match: ClubMatch;
  locale: Locale;
  scoreAfterEvent: Map<string, { home: number; away: number }>;
  secondYellowIds: Set<string>;
  halfTimeScore: { home: number; away: number };
  mobileEventCounts: { goals: number; cards: number; substitutions: number };
}) {
  const first = buildTimelineLanes(events.filter((event) => Number(event.minute) <= 45), match, "first");
  const second = buildTimelineLanes(events.filter((event) => Number(event.minute) > 45), match, "second");
  const firstMobile = [...first].sort((a,b) => Number(a.event.minute) - Number(b.event.minute));
  const secondMobile = [...second].sort((a,b) => Number(a.event.minute) - Number(b.event.minute));
  return (<>
    <div className="horizontalTimelineViewport" role="region" aria-label={locale === "ro" ? "Cronologia meciului" : "Хронология матча"} tabIndex={0}>
      <div className="horizontalTimelineCanvas">
        <div className="horizontalTimelineTeamLegend" aria-hidden="true">
          <span>{match.home?.short_name || match.home?.name || (locale === "ro" ? "Gazde" : "Хозяева")}</span>
          <span>{match.away?.short_name || match.away?.name || (locale === "ro" ? "Oaspeți" : "Гости")}</span>
        </div>
        <div className="horizontalTimelineGrid">
          <TimelineSegment
            half="first"
            items={first}
            match={match}
            locale={locale}
            scoreAfterEvent={scoreAfterEvent}
            secondYellowIds={secondYellowIds}
          />
          <div className="horizontalHalfTime" aria-label={`${locale === "ro" ? "Pauză" : "Перерыв"} ${halfTimeScore.home}:${halfTimeScore.away}`}>
            <span>{locale === "ro" ? "PAUZĂ" : "ПЕРЕРЫВ"}</span>
            <strong>{halfTimeScore.home}:{halfTimeScore.away}</strong>
          </div>
          <TimelineSegment
            half="second"
            items={second}
            match={match}
            locale={locale}
            scoreAfterEvent={scoreAfterEvent}
            secondYellowIds={secondYellowIds}
          />
        </div>
      </div>
    </div>
    <MobileTimelineFilter locale={locale} counts={mobileEventCounts}>
    <div className="mobileMatchTimeline" aria-label={locale === "ro" ? "Cronologia completă a meciului" : "Полная хронология матча"}>
      <div className="mobileTimelineLegend">
        <span>{match.home?.short_name || match.home?.name || (locale === "ro" ? "Gazde" : "Хозяева")}</span>
        <span>{match.away?.short_name || match.away?.name || (locale === "ro" ? "Oaspeți" : "Гости")}</span>
      </div>
      <div className="mobileTimelineHalfTitle">{locale === "ro" ? "Prima repriză" : "Первый тайм"}</div>
      {firstMobile.map(({event,side}) => (
        <MobileMatchTimelineEvent key={String(event.id)} event={event} side={side} match={match} locale={locale} scoreAfterEvent={scoreAfterEvent} secondYellowIds={secondYellowIds}/>
      ))}
      <div className="mobileTimelineBreak"><span>{locale === "ro" ? "Pauză" : "Перерыв"}</span><strong>{halfTimeScore.home}:{halfTimeScore.away}</strong></div>
      <div className="mobileTimelineHalfTitle">{locale === "ro" ? "Repriza a doua" : "Второй тайм"}</div>
      {secondMobile.map(({event,side}) => (
        <MobileMatchTimelineEvent key={String(event.id)} event={event} side={side} match={match} locale={locale} scoreAfterEvent={scoreAfterEvent} secondYellowIds={secondYellowIds}/>
      ))}
    </div>
    </MobileTimelineFilter>
  </>);
}

function MobileMatchTimelineEvent({ event, side, match, locale, scoreAfterEvent, secondYellowIds }: {
  event: MatchEvent;
  side: string;
  match: ClubMatch;
  locale: Locale;
  scoreAfterEvent: Map<string, { home: number; away: number }>;
  secondYellowIds: Set<string>;
}) {
  const secondYellow = event.event_type === "yellow_card" && secondYellowIds.has(String(event.id));
  const label = secondYellow ? (locale === "ro" ? "Al doilea galben / roșu" : "Вторая жёлтая / красная") : (eventLabels[locale][event.event_type] ?? event.event_type);
  const score = scoreAfterEvent.get(String(event.id));
  const team = String(event.team_id) === String(match.home_team_id) ? match.home : match.away;
  const person = event.event_type === "substitution" ? `${event.player_name || "—"} → ${event.related_player_name || "—"}` : eventPerson(event);
  const category = eventCountsAsGoal(event) ? "goals" :
    event.event_type === "yellow_card" || event.event_type === "red_card" ? "cards" :
    event.event_type === "substitution" ? "substitutions" : "other";
  return (
    <div className={`mobileTimelineEvent is-${side}`} data-event-category={category} role="group" aria-label={`${eventMinute(event)} ${label}`}>
      <span className="mobileTimelineMinute">{eventMinute(event)}</span>
      <EventGlyph event={event} secondYellow={secondYellow} />
      <div className="mobileTimelineEventText">
        <small>{team?.short_name || team?.name || "—"} · {label}{score ? ` · ${score.home}:${score.away}` : ""}</small>
        <strong>{person}</strong>
        {event.description && event.description !== event.player_name ? <em>{event.description}</em> : null}
      </div>
    </div>
  );
}

function TimelineSegment({ half, items, match, locale, scoreAfterEvent, secondYellowIds }: {
  half: "first" | "second";
  items: Array<{ event: MatchEvent; side: string; laneOffset: number; position: number }>;
  match: ClubMatch;
  locale: Locale;
  scoreAfterEvent: Map<string, { home: number; away: number }>;
  secondYellowIds: Set<string>;
}) {
  const ticks = half === "first" ? [15, 30, 45] : [60, 75, 90];
  return (
    <section className={`horizontalTimelineSegment is-${half}`}>
      <div className="horizontalTimelineHalfLabel">{half === "first" ? (locale === "ro" ? "PRIMA REPRIZĂ" : "1 ТАЙМ") : (locale === "ro" ? "REPRIZA A DOUA" : "2 ТАЙМ")}</div>
      <div className="horizontalTimelineAxis" />
      {ticks.map((tick, index) => <div key={tick} className="horizontalTimelineTick" style={{ left: `${4 + ((index + 1) / 3) * 92}%` }}><i/><span>{tick}′</span></div>)}
      {items.map(({ event, side, laneOffset, position }) => {
        const isSecondYellow = event.event_type === "yellow_card" && secondYellowIds.has(String(event.id));
        const label = isSecondYellow ? (locale === "ro" ? "Al doilea galben / roșu" : "Вторая жёлтая / красная") : (eventLabels[locale][event.event_type] ?? event.event_type);
        const goalScore = scoreAfterEvent.get(String(event.id));
        const originalTeam = String(event.team_id) === String(match.home_team_id) ? match.home : match.away;
        const tooltipTeam = originalTeam?.name || "—";
        const substitutionText = event.event_type === "substitution" ? `${event.player_name || "—"} → ${event.related_player_name || "—"}` : null;
        const tooltipAlign = position < 14 ? " tooltip-start" : position > 86 ? " tooltip-end" : "";
        const style = { left: `${position}%`, "--event-lane-offset": `${laneOffset}px` } as CSSProperties;
        return (
          <button
            type="button"
            key={String(event.id)}
            className={`horizontalTimelineEvent is-${side} event-${event.event_type}${isSecondYellow ? " second-yellow" : ""}${tooltipAlign}`}
            style={style}
            aria-label={`${eventMinute(event)} ${label}: ${eventPerson(event)}`}
          >
            <EventGlyph event={event} secondYellow={isSecondYellow} />
            <span className="horizontalEventTooltip" role="tooltip">
              <b>{eventMinute(event)} · {label}{goalScore ? ` · ${goalScore.home}:${goalScore.away}` : ""}</b>
              <strong>{substitutionText || eventPerson(event)}</strong>
              <small>{tooltipTeam}</small>
              {event.description && event.description !== event.player_name ? <em>{event.description}</em> : null}
            </span>
          </button>
        );
      })}
    </section>
  );
}

function teamLogo(team: ClubMatch["home"]) {
  if (team?.is_club) return CLUB_CREST;
  return team?.logo_url || null;
}

function PublicTeam({ team }: { team: ClubMatch["home"] }) {
  const logo = teamLogo(team);
  return (
    <div className="publicMatchDetailTeam">
      {logo ? <img src={publicAsset(logo)} alt="" /> : <span>{(team?.short_name || team?.name || "FC").slice(0, 3).toUpperCase()}</span>}
      <strong>{team?.name ?? "—"}</strong>
    </div>
  );
}

function PublicLineup({ side, team, settings, entries, events, secondYellowIds, playerPhotos, playerSlugs, t, locale, match, scoreAfterEvent }: { side: "home" | "away"; team: ClubMatch["home"]; settings: MatchLineupSetting[]; entries: MatchLineupEntry[]; events: MatchEvent[]; secondYellowIds: Set<string>; playerPhotos: Map<string, string>; playerSlugs: Map<string, string>; t: Copy; locale: Locale; match: ClubMatch; scoreAfterEvent: Map<string, { home: number; away: number }> }) {
  const setting = settings.find((row) => row.side === side);
  const starters = entries.filter((row) => row.side === side && row.lineup_role === "starter");
  const substitutes = entries.filter((row) => row.side === side && row.lineup_role === "substitute");
  const teamName = team?.name ?? (side === "home" ? (locale === "ro" ? "GAZDE" : "ХОЗЯЕВА") : (locale === "ro" ? "OASPEȚI" : "ГОСТИ"));
  return (
    <article className={`publicMatchLineupTeam premiumLineupTeam${team?.is_club ? " is-club" : ""}`}>
      <header>
        <div className="premiumLineupIdentity">{teamLogo(team) ? <img src={publicAsset(teamLogo(team) || "")} alt="" /> : <span>{(team?.short_name || teamName).slice(0,3).toUpperCase()}</span>}<div><h3>{teamName}</h3><small>{side === "home" ? (locale === "ro" ? "GAZDE" : "ХОЗЯЕВА") : (locale === "ro" ? "OASPEȚI" : "ГОСТИ")}</small></div></div>
        <div className="premiumLineupMeta">{setting?.formation ? <span>{t.formation}: <b>{setting.formation}</b></span> : null}{setting?.coach_name ? <span>{t.coach}: <b>{setting.coach_name}</b></span> : null}</div>
      </header>
      {starters.length === 0 && substitutes.length === 0 ? <div className="adminEmpty">{t.noLineup}</div> : (
        <>
          <h4>{t.starters}</h4>
          <div className="publicLineupRows">{starters.map((row) => <LineupRow row={row} t={t} locale={locale} events={events} secondYellowIds={secondYellowIds} photo={row.player_id ? playerPhotos.get(String(row.player_id)) : undefined} profileSlug={row.player_id ? playerSlugs.get(String(row.player_id)) : undefined} isClub={Boolean(team?.is_club)} teamName={teamName} scoreAfterEvent={scoreAfterEvent} matchId={match.id} seasonId={match.competition?.season_id} key={String(row.id)} />)}</div>
          {substitutes.length > 0 ? <><h4>{t.substitutes}</h4><div className="publicLineupRows substitutes">{substitutes.map((row) => <LineupRow row={row} t={t} locale={locale} events={events} secondYellowIds={secondYellowIds} photo={row.player_id ? playerPhotos.get(String(row.player_id)) : undefined} profileSlug={row.player_id ? playerSlugs.get(String(row.player_id)) : undefined} isClub={Boolean(team?.is_club)} teamName={teamName} scoreAfterEvent={scoreAfterEvent} matchId={match.id} seasonId={match.competition?.season_id} key={String(row.id)} />)}</div></> : null}
        </>
      )}
    </article>
  );
}

function LineupRow({ row, t, locale, events, secondYellowIds, photo, profileSlug, isClub, teamName, scoreAfterEvent, matchId, seasonId }: {
  row: MatchLineupEntry;
  t: Copy;
  locale: Locale;
  events: MatchEvent[];
  secondYellowIds: Set<string>;
  photo?: string;
  profileSlug?: string;
  isClub: boolean;
  teamName: string;
  scoreAfterEvent: Map<string, { home: number; away: number }>;
  matchId: string | number;
  seasonId?: string | number | null;
}) {
  const name = (row.player_name || "").trim().toLocaleLowerCase();
  const playerEvents = lineupEventsForPlayer(events, row);
  const isActor = (event: MatchEvent) => lineupEventParticipant(event, row, "actor");
  const goalEvents = playerEvents.filter((event) => (event.event_type === "goal" || event.event_type === "penalty_goal") && isActor(event));
  const ownGoalEvents = playerEvents.filter((event) => event.event_type === "own_goal" && isActor(event));
  const yellowEvents = playerEvents.filter((event) => event.event_type === "yellow_card" && isActor(event));
  const redEvents = playerEvents.filter((event) => (event.event_type === "red_card" || secondYellowIds.has(String(event.id))) && isActor(event));
  const substitutions = playerEvents.filter((event) => event.event_type === "substitution");
  const localizedPosition = positionLabels[locale][String(row.position || "").toLowerCase()] || row.position || "";
  const playerName = <span className="premiumLineupName">{row.player_name || "—"}<small>{localizedPosition}</small></span>;
  const profileHref = isClub && profileSlug ? playerProfileHref(profileSlug, { seasonId, fromMatchId: matchId, fromLineupId: row.id }) : null;

  const goalTooltip = goalEvents.map((event) => {
    const score = scoreAfterEvent.get(String(event.id));
    const eventName = event.event_type === "penalty_goal" ? (locale === "ro" ? "Gol din penalty" : "Гол с пенальти") : (locale === "ro" ? "Gol" : "Гол");
    return `${eventMinute(event)} · ${eventName} · ${event.player_name || "—"} · ${teamName}${score ? ` · ${score.home}:${score.away}` : ""}`;
  }).join("\n");
  const ownGoalTooltip = ownGoalEvents.map((event) => {
    const score = scoreAfterEvent.get(String(event.id));
    return `${eventMinute(event)} · ${locale === "ro" ? "Autogol" : "Автогол"} · ${event.player_name || "—"} · ${teamName}${score ? ` · ${score.home}:${score.away}` : ""}`;
  }).join("\n");
  const yellowTooltip = yellowEvents.map((event) => `${eventMinute(event)} · ${secondYellowIds.has(String(event.id)) ? (locale === "ro" ? "Al doilea galben / roșu" : "Вторая жёлтая / красная") : (locale === "ro" ? "Cartonaș galben" : "Жёлтая карточка")} · ${event.player_name || "—"} · ${teamName}`).join("\n");
  const redTooltip = redEvents.map((event) => `${eventMinute(event)} · ${secondYellowIds.has(String(event.id)) ? (locale === "ro" ? "Al doilea galben / roșu" : "Вторая жёлтая / красная") : (locale === "ro" ? "Cartonaș roșu" : "Красная карточка")} · ${event.player_name || "—"} · ${teamName}`).join("\n");

  return (
    <div className="publicLineupRow premiumLineupRow" id={lineupAnchor(row.id)} data-player-name={name}>
      {profileHref ? (
        <Link prefetch={false} className="premiumLineupPlayerLink" href={profileHref} aria-label={`${row.player_name || "—"} — ${locale === "ro" ? "profil" : "профиль"}`}>
          <div className={`premiumLineupAvatar${photo ? " has-photo" : ""}`}>
            {photo ? <><img className="premiumLineupAvatarThumb" src={publicAsset(photo)} alt="" /><img className="premiumLineupAvatarPreview" src={publicAsset(photo)} alt="" /></> : <span>{row.shirt_number ?? "—"}</span>}
          </div>
          <b>{row.shirt_number ?? "—"}</b>
          {playerName}
        </Link>
      ) : (
        <>
          <div className={`premiumLineupAvatar${photo ? " has-photo" : ""}`}>
            {photo ? <><img className="premiumLineupAvatarThumb" src={publicAsset(photo)} alt="" /><img className="premiumLineupAvatarPreview" src={publicAsset(photo)} alt="" /></> : <span>{row.shirt_number ?? "—"}</span>}
          </div>
          <b>{row.shirt_number ?? "—"}</b>
          {playerName}
        </>
      )}
      <div className="premiumLineupBadges">
        {row.is_captain ? <i className="captain" data-tooltip={t.captain}>C</i> : null}
        {goalEvents.length ? <i className="goal" data-tooltip={goalTooltip}><FootballIcon className="lineupBallIcon" />{goalEvents.length > 1 ? <b className="goalCountBadge">{goalEvents.length}</b> : null}</i> : null}
        {ownGoalEvents.length ? <i className="own-goal" data-tooltip={ownGoalTooltip}>{locale === "ro" ? "AG" : "АГ"}</i> : null}
        {yellowEvents.length ? <i className="yellow-card" data-tooltip={yellowTooltip}>{yellowEvents.length > 1 ? yellowEvents.length : ""}</i> : null}
        {redEvents.length ? <i className="red-card" data-tooltip={redTooltip}>{redEvents.length > 1 ? redEvents.length : ""}</i> : null}
        {substitutions.map((event) => <LineupSubstitutionBadge key={`sub-${String(event.id)}`} outgoing={event.player_name || ""} incoming={event.related_player_name || ""} tooltip={`${eventMinute(event)} · ${locale === "ro" ? "Schimbare" : "Замена"} · ${event.player_name || "—"} → ${event.related_player_name || "—"} · ${teamName}`} />)}
      </div>
    </div>
  );
}
