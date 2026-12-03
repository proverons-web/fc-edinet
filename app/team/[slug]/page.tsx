import { publicAsset } from "@/lib/public-asset";
import PublicImage from "@/app/components/PublicImage";
import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import PageHeroShell from "@/app/components/PageHeroShell";
import PublicBreadcrumbs from "@/app/components/PublicBreadcrumbs";
import PublicBackLink from "@/app/components/PublicBackLink";
import JsonLd from "@/app/components/JsonLd";
import { notFound } from "next/navigation";
import { toggleFavoritePlayer } from "@/app/account/actions";
import { createClient } from "@/lib/supabase/server";
import type {
  ClubMatch,
  Competition,
  Player,
  PlayerMatchStat,
  PlayerCareerTotal,
  PlayerSeasonStatistics,
  PlayerSeasonTotal,
  Season,
} from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { matchWinner, cupResultDetail } from "@/lib/cup-results";
import { accountText } from "@/lib/account-i18n";
import { dateLocale, footLabelsI18n, localized, positionLabelsI18n, publicText } from "@/lib/i18n";
import { getPublishedSitePageDesign } from "@/lib/page-design";
import { heroLayerStyle, heroLayerVisible } from "@/lib/hero-builder";
import { playerPersonJsonLd, publicMetadata } from "@/lib/seo";
import { PLAYER_ANCHORS, matchReturnHref, playerProfileHref, validLineupId, validMatchId } from "@/lib/player-navigation";
import "./player-navigation-v22910.css";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ season?: string | string[]; fromMatch?: string | string[]; fromLineup?: string | string[] }>;
};

type CompetitionSummary = PlayerSeasonStatistics & {
  competition: Competition | null;
};

type RecentPlayerMatch = {
  stat: PlayerMatchStat;
  match: ClubMatch;
};

type PlayerSeasonHistory = PlayerSeasonTotal & {
  season: Season | null;
};

const getPlayer = cache(async (slug: string): Promise<Player | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("players")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  return data as Player | null;
});

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function numberValue(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await getLocale();
  const { slug } = await params;
  const player = await getPlayer(slug);
  if (!player) return { title: publicText[locale].team.notFound };
  const fullName = `${player.first_name} ${player.last_name}`.trim();
  return publicMetadata({
    title: fullName,
    description: `${fullName} — ${positionLabelsI18n[locale][player.position] ?? player.position}, FC Edineț.`,
    path: `/team/${encodeURIComponent(slug)}`,
    locale,
    image: player.photo_url,
  });
}

export default async function PlayerPage({ params, searchParams }: PageProps) {
  const locale = await getLocale();
  const text = publicText[locale].team;
  const account = accountText[locale];
  const { slug } = await params;
  const query = await searchParams;
  const fromMatchId = validMatchId(one(query.fromMatch));
  const fromLineupId = fromMatchId ? validLineupId(one(query.fromLineup)) : null;
  const returnToMatchHref = matchReturnHref(fromMatchId, fromLineupId);
  const player = await getPlayer(slug);
  if (!player) notFound();

  const supabase = await createClient();
  const [claimsResult, design, seasonsResult] = await Promise.all([
    supabase.auth.getClaims(),
    getPublishedSitePageDesign(supabase, "template_player"),
    supabase
      .from("seasons")
      .select("id,name,slug,starts_on,ends_on,is_current,is_active")
      .eq("is_active", true)
      .order("starts_on", { ascending: false, nullsFirst: false })
      .order("name", { ascending: false }),
  ]);

  const { data: claimsData } = claimsResult;
  const userId = claimsData?.claims?.sub;
  let isFavorite = false;
  if (userId) {
    const { data } = await supabase
      .from("favorite_players")
      .select("player_id")
      .eq("user_id", userId)
      .eq("player_id", player.id)
      .maybeSingle();
    isFavorite = Boolean(data);
  }

  const seasons = (seasonsResult.data ?? []) as Season[];
  const requestedSeason = one(query.season);
  const selectedSeason =
    (requestedSeason
      ? seasons.find((season) => String(season.id) === requestedSeason)
      : null) ??
    seasons.find((season) => season.is_current) ??
    seasons[0] ??
    null;

  const [careerResult, careerSeasonsResult] = await Promise.all([
    supabase
      .from("player_career_totals")
      .select("*")
      .eq("player_id", player.id)
      .maybeSingle(),
    supabase
      .from("player_season_totals")
      .select("*")
      .eq("player_id", player.id),
  ]);

  const careerTotal = (careerResult.data as PlayerCareerTotal | null) ?? null;
  const seasonById = new Map(seasons.map((season) => [String(season.id), season]));
  const careerSeasons = ((careerSeasonsResult.data ?? []) as PlayerSeasonTotal[])
    .filter((row) => numberValue(row.appearances) > 0)
    .map((row) => ({
      ...row,
      season: row.season_id !== null && row.season_id !== undefined
        ? seasonById.get(String(row.season_id)) ?? null
        : null,
    }))
    .sort((a, b) => {
      const aDate = a.season?.starts_on ? new Date(`${a.season.starts_on}T00:00:00`).getTime() : 0;
      const bDate = b.season?.starts_on ? new Date(`${b.season.starts_on}T00:00:00`).getTime() : 0;
      if (bDate !== aDate) return bDate - aDate;
      return String(b.season?.name ?? "").localeCompare(String(a.season?.name ?? ""), "ru");
    });
  const careerError = careerResult.error?.message || careerSeasonsResult.error?.message || null;

  let seasonTotal: PlayerSeasonTotal | null = null;
  let competitionSummaries: CompetitionSummary[] = [];
  let recentMatches: RecentPlayerMatch[] = [];
  let statisticsError = seasonsResult.error?.message ?? null;

  if (selectedSeason && !statisticsError) {
    const [totalResult, competitionStatsResult, playerRowsResult] = await Promise.all([
      supabase
        .from("player_season_totals")
        .select("*")
        .eq("player_id", player.id)
        .eq("season_id", selectedSeason.id)
        .maybeSingle(),
      supabase
        .from("player_season_statistics")
        .select("*")
        .eq("player_id", player.id)
        .eq("season_id", selectedSeason.id),
      supabase
        .from("player_match_stats")
        .select("*")
        .eq("player_id", player.id)
        .eq("season_id", selectedSeason.id)
        .order("match_id", { ascending: false }),
    ]);

    statisticsError =
      totalResult.error?.message ||
      competitionStatsResult.error?.message ||
      playerRowsResult.error?.message ||
      null;

    if (!statisticsError) {
      seasonTotal = (totalResult.data as PlayerSeasonTotal | null) ?? null;
      const competitionRows = (competitionStatsResult.data ?? []) as PlayerSeasonStatistics[];
      const competitionIds = competitionRows
        .map((row) => row.competition_id)
        .filter((id): id is string | number => id !== null && id !== undefined);

      let competitionById = new Map<string, Competition>();
      if (competitionIds.length > 0) {
        const { data: competitionsData } = await supabase
          .from("competitions")
          .select("id,name,slug,season,season_id,is_active")
          .in("id", competitionIds.map(String));
        competitionById = new Map(
          ((competitionsData ?? []) as Competition[]).map((competition) => [
            String(competition.id),
            competition,
          ])
        );
      }

      competitionSummaries = competitionRows
        .map((row) => ({
          ...row,
          competition: row.competition_id
            ? competitionById.get(String(row.competition_id)) ?? null
            : null,
        }))
        .sort((a, b) => {
          if (numberValue(b.appearances) !== numberValue(a.appearances)) {
            return numberValue(b.appearances) - numberValue(a.appearances);
          }
          return numberValue(b.minutes_played) - numberValue(a.minutes_played);
        });

      const playerRows = (playerRowsResult.data ?? []) as PlayerMatchStat[];
      const matchIds = [...new Set(playerRows.map((row) => String(row.match_id)))];

      if (matchIds.length > 0) {
        const statusResult = await supabase
          .from("match_statistics_status")
          .select("match_id,status")
          .eq("status", "complete")
          .in("match_id", matchIds);

        if (!statusResult.error) {
          const completedIds = new Set(
            (statusResult.data ?? []).map((row) => String(row.match_id))
          );
          const visibleRows = playerRows.filter((row) => completedIds.has(String(row.match_id)));
          const visibleMatchIds = visibleRows.map((row) => String(row.match_id));

          if (visibleMatchIds.length > 0) {
            const { data: matchesData } = await supabase
              .from("matches")
              .select(`
                id,competition_id,home_team_id,away_team_id,kickoff,stadium,round,status,
                home_score,away_score,extra_time_played,home_penalties,away_penalties,notes,created_at,updated_at,
                home:teams!matches_home_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
                away:teams!matches_away_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active),
                competition:competitions!matches_competition_id_fkey(id,name,slug,season,season_id,is_active)
              `)
              .eq("status", "finished")
              .in("id", visibleMatchIds);

            const matchById = new Map(
              ((matchesData ?? []) as unknown as ClubMatch[]).map((match) => [
                String(match.id),
                match,
              ])
            );

            recentMatches = visibleRows
              .map((stat) => ({ stat, match: matchById.get(String(stat.match_id)) }))
              .filter((item): item is RecentPlayerMatch => Boolean(item.match))
              .sort(
                (a, b) =>
                  new Date(b.match.kickoff).getTime() - new Date(a.match.kickoff).getTime()
              );
          }
        }
      }
    }
  }

  const fullName = `${player.first_name} ${player.last_name}`.trim();
  const pos = positionLabelsI18n[locale][player.position] ?? player.position;
  const foot = player.preferred_foot
    ? footLabelsI18n[locale][player.preferred_foot]
    : null;
  const currentPath = playerProfileHref(slug, {
    seasonId: selectedSeason?.id, fromMatchId, fromLineupId,
  });
  const playerBio = localized(player.bio, player.bio_ro, locale) || null;
  const personJsonLd = playerPersonJsonLd({
    slug: player.slug,
    fullName,
    position: pos,
    image: player.photo_url,
    birthDate: player.birth_date,
    nationality: player.nationality,
    hometown: player.hometown,
    bio: playerBio,
    locale,
  });

  return (
    <>
      <JsonLd data={personJsonLd} />
      <main>
      <PageHeroShell
        design={design}
        className="playerProfileHero"
        contentClassName="container playerProfileGrid"
        contentImageUrl={player.photo_url}
        showBackgroundMedia
      >
        <>
          <div className="playerProfileNavigation">
            <PublicBackLink fallbackHref="/team" locale={locale} className="publicBackOnDark" />
            <PublicBreadcrumbs
              locale={locale}
              items={[{ label: text.title, href: "/team" }, { label: `${player.first_name} ${player.last_name}`.trim() }]}
              className="breadcrumbsOnDark"
            />
          </div>
          {heroLayerVisible(design.layer_config, "photo") && (
            <div
              className="profilePhotoWrap"
              style={heroLayerStyle(design.layer_config, "photo")}
            >
              {player.photo_url ? (
                <PublicImage className="profilePhoto" src={player.photo_url} alt={fullName} width={750} height={920} sizes="(max-width: 780px) 90vw, (max-width: 1200px) 40vw, 500px" eager />
              ) : (
                <div className="profilePhoto profilePhotoPlaceholder">{text.photo}</div>
              )}
              <span className="profileNumber">{player.shirt_number ?? "—"}</span>
            </div>
          )}
          {heroLayerVisible(design.layer_config, "intro") && (
            <div
              className="profileIntro"
              style={heroLayerStyle(design.layer_config, "intro")}
            >
              {design.show_eyebrow && <p className="eyebrow">{pos}</p>}
              <h1>
                {player.first_name}
                <span>{player.last_name}</span>
              </h1>
              {design.show_description && (
                <div className="profileFacts">
                  <Fact label={text.number} value={player.shirt_number?.toString()} />
                  <Fact label={text.nationality} value={player.nationality} />
                  <Fact
                    label={text.height}
                    value={player.height_cm ? `${player.height_cm} cm` : null}
                  />
                  <Fact label={text.foot} value={foot} />
                </div>
              )}
              {seasonTotal && numberValue(seasonTotal.appearances) > 0 && (
                <div className="playerHeroSeasonPanel">
                  <div className="playerHeroSeasonLabel">
                    <small>{locale === "ro" ? "SEZON CURENT" : "ТЕКУЩИЙ СЕЗОН"}</small>
                    <strong>{selectedSeason?.name ?? "FC Edineț"}</strong>
                  </div>
                  <div className="playerHeroSeasonKpis">
                    {player.position === "goalkeeper" ? (
                      <>
                        <HeroSeasonKpi label={text.statsMatches} value={seasonTotal.appearances} />
                        <HeroSeasonKpi label={text.statsCleanSheets} value={seasonTotal.clean_sheets} />
                        <HeroSeasonKpi label={text.statsSaves} value={seasonTotal.saves} />
                        <HeroSeasonKpi label={text.statsGoalsConceded} value={seasonTotal.goals_conceded} />
                      </>
                    ) : (
                      <>
                        <HeroSeasonKpi label={text.statsMatches} value={seasonTotal.appearances} />
                        <HeroSeasonKpi label={text.statsGoals} value={seasonTotal.goals} />
                        <HeroSeasonKpi label={text.statsAssists} value={seasonTotal.assists} />
                        <HeroSeasonKpi label={text.statsGoalContributions} value={numberValue(seasonTotal.goals) + numberValue(seasonTotal.assists)} />
                      </>
                    )}
                  </div>
                </div>
              )}
              <div className="playerFavoriteAction">
                {userId ? (
                  <form action={toggleFavoritePlayer.bind(null, String(player.id), currentPath)}>
                    <button
                      className={isFavorite ? "favoriteActiveButton" : "favoriteButton"}
                      type="submit"
                    >
                      {isFavorite ? account.removePlayer : account.addPlayer}
                    </button>
                  </form>
                ) : (
                  <Link className="favoriteButton" href="/login">
                    {account.loginToFavorite}
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      </PageHeroShell>

      <nav className="playerProfileQuickNav" aria-label={locale === "ro" ? "Navigare în profil" : "Навигация по профилю"}>
        <div className="container playerProfileQuickNavInner">
          {returnToMatchHref && (
            <Link className="playerReturnToMatch" href={returnToMatchHref}>
              <span aria-hidden="true">←</span>{locale === "ro" ? "Înapoi la jucător în raport" : "К игроку в протоколе матча"}
            </Link>
          )}
          <div className="playerProfileQuickLinks">
            <a href={`#${PLAYER_ANCHORS.season}`}>{locale === "ro" ? "Sezon" : "Сезон"}</a>
            {recentMatches.length > 0 && <a href={`#${PLAYER_ANCHORS.matches}`}>{locale === "ro" ? "Meciuri" : "Матчи"}</a>}
            <a href={`#${PLAYER_ANCHORS.career}`}>{locale === "ro" ? "Carieră" : "Карьера"}</a>
            <a href={`#${PLAYER_ANCHORS.about}`}>{locale === "ro" ? "Despre jucător" : "Об игроке"}</a>
          </div>
        </div>
      </nav>

      <PlayerStatisticsSection
        player={player}
        seasons={seasons}
        selectedSeason={selectedSeason}
        total={seasonTotal}
        competitions={competitionSummaries}
        recentMatches={recentMatches}
        error={statisticsError}
        locale={locale}
        slug={slug}
        fromMatchId={fromMatchId}
        fromLineupId={fromLineupId}
      />

      <PlayerCareerSection
        player={player}
        career={careerTotal}
        seasons={careerSeasons}
        error={careerError}
        locale={locale}
        slug={slug}
        fromMatchId={fromMatchId}
        fromLineupId={fromLineupId}
      />

      <section id={PLAYER_ANCHORS.about} className="section profileSection">
        <div className="container profileContentGrid">
          <article className="bioCard">
            <p className="eyebrow blue">{text.aboutEyebrow}</p>
            <h2>{text.profile}</h2>
            <p className="bioText">
              {playerBio || text.bioEmpty}
            </p>
          </article>
          <aside className="detailsCard">
            <Detail label={text.fullName} value={fullName} />
            <Detail label={text.position} value={pos} />
            <Detail label={text.birthDate} value={formatDate(player.birth_date, locale)} />
            <Detail label={text.nationality} value={player.nationality} />
            <Detail label={text.hometown} value={player.hometown} />
            <Detail
              label={text.height}
              value={player.height_cm ? `${player.height_cm} cm` : null}
            />
            <Detail label={text.foot} value={foot} />
            <Detail label={text.previousClub} value={player.previous_club} />
            <Detail label={text.joinedAt} value={formatDate(player.joined_at, locale)} />
          </aside>
        </div>
      </section>
      </main>
    </>
  );
}

const careerTextByLocale = {
  ru: {
    eyebrow: "КАРЬЕРА В FC EDINEȚ",
    title: "За всё время в клубе",
    description: "Итоговые показатели складываются только из завершённой матчевой статистики всех сезонов.",
    seasons: "Сезоны",
    matches: "Матчи",
    starts: "В старте",
    minutes: "Минуты",
    goals: "Голы",
    assists: "Ассисты",
    contribution: "Гол + пас",
    cleanSheets: "Сухие матчи",
    saves: "Сейвы",
    yellow: "Жёлтые",
    red: "Красные",
    history: "По сезонам",
    season: "Сезон",
    noData: "История статистики пока не накоплена.",
    noDataHint: "Она появится после завершения статистики хотя бы одного матча.",
    unavailable: "История карьеры временно недоступна.",
    openSeason: "Открыть сезон",
  },
  ro: {
    eyebrow: "CARIERĂ LA FC EDINEȚ",
    title: "Total pentru club",
    description: "Indicatorii sunt calculați numai din statisticile finalizate ale meciurilor din toate sezoanele.",
    seasons: "Sezoane",
    matches: "Meciuri",
    starts: "Titular",
    minutes: "Minute",
    goals: "Goluri",
    assists: "Pase decisive",
    contribution: "Gol + pasă",
    cleanSheets: "Meciuri fără gol",
    saves: "Intervenții",
    yellow: "Galbene",
    red: "Roșii",
    history: "Pe sezoane",
    season: "Sezon",
    noData: "Istoricul statistic nu este încă disponibil.",
    noDataHint: "Va apărea după finalizarea statisticii pentru cel puțin un meci.",
    unavailable: "Istoricul carierei este temporar indisponibil.",
    openSeason: "Deschide sezonul",
  },
} as const;

function PlayerCareerSection({
  player,
  career,
  seasons,
  error,
  locale,
  slug,
  fromMatchId,
  fromLineupId,
}: {
  player: Player;
  career: PlayerCareerTotal | null;
  seasons: PlayerSeasonHistory[];
  error: string | null;
  locale: "ru" | "ro";
  slug: string;
  fromMatchId: string | null;
  fromLineupId: string | null;
}) {
  const text = careerTextByLocale[locale];
  const hasCareer = Boolean(career && numberValue(career.appearances) > 0);
  const contribution = career ? numberValue(career.goals) + numberValue(career.assists) : 0;

  return (
    <section id={PLAYER_ANCHORS.career} className="section playerCareerSection">
      <div className="container playerCareerContainer">
        <header className="playerCareerHeader">
          <div>
            <p className="eyebrow blue">{text.eyebrow}</p>
            <h2>{text.title}</h2>
          </div>
          <p>{text.description}</p>
        </header>

        {error ? (
          <div className="playerStatsEmpty playerStatsError">
            <strong>{text.unavailable}</strong>
            <span>{error}</span>
          </div>
        ) : !hasCareer || !career ? (
          <div className="playerStatsEmpty">
            <strong>{text.noData}</strong>
            <span>{text.noDataHint}</span>
          </div>
        ) : (
          <>
            <div className="playerCareerKpis">
              <StatMini label={text.seasons} value={career.seasons_played} />
              <StatMini label={text.matches} value={career.appearances} />
              <StatMini label={text.starts} value={career.starts} />
              <StatMini label={text.minutes} value={career.minutes_played} />
              <StatMini label={text.goals} value={career.goals} />
              <StatMini label={text.assists} value={career.assists} />
              <StatMini label={text.contribution} value={contribution} />
              {player.position === "goalkeeper" ? (
                <>
                  <StatMini label={text.cleanSheets} value={career.clean_sheets} />
                  <StatMini label={text.saves} value={career.saves} />
                </>
              ) : (
                <>
                  <StatMini label={text.yellow} value={career.yellow_cards} />
                  <StatMini label={text.red} value={career.red_cards} />
                </>
              )}
            </div>

            {seasons.length > 0 && (
              <section className="playerStatsBlock playerCareerHistoryBlock">
                <div className="playerStatsBlockHead">
                  <h3>{text.history}</h3>
                  <span>{seasons.length}</span>
                </div>
                <div className="playerCompetitionStatsWrap" role="region" aria-label={locale === "ro" ? "Statistici pe sezoane" : "Статистика по сезонам"} tabIndex={0}>
                  <table className="playerCompetitionStats playerCareerHistoryTable">
                    <thead>
                      <tr>
                        <th>{text.season}</th>
                        <th>{text.matches}</th>
                        <th>{text.starts}</th>
                        <th>{text.minutes}</th>
                        <th>{text.goals}</th>
                        <th>{text.assists}</th>
                        <th>{text.contribution}</th>
                        {player.position === "goalkeeper" ? <th>{text.cleanSheets}</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {seasons.map((row) => (
                        <tr key={String(row.season_id ?? row.season?.id ?? row.season?.name ?? "season")}>
                          <td>
                            {row.season ? (
                              <Link className="playerCareerSeasonLink" href={playerProfileHref(slug, { seasonId: row.season.id, fromMatchId, fromLineupId, section: "season" })}>
                                <strong>{row.season.name}</strong>
                                <small>{text.openSeason} →</small>
                              </Link>
                            ) : (
                              <strong>—</strong>
                            )}
                          </td>
                          <td>{row.appearances}</td>
                          <td>{row.starts}</td>
                          <td>{row.minutes_played}</td>
                          <td className="accent">{row.goals}</td>
                          <td className="accent">{row.assists}</td>
                          <td>{numberValue(row.goals) + numberValue(row.assists)}</td>
                          {player.position === "goalkeeper" ? <td>{row.clean_sheets}</td> : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function PlayerStatisticsSection({
  player,
  seasons,
  selectedSeason,
  total,
  competitions,
  recentMatches,
  error,
  locale,
  slug,
  fromMatchId,
  fromLineupId,
}: {
  player: Player;
  seasons: Season[];
  selectedSeason: Season | null;
  total: PlayerSeasonTotal | null;
  competitions: CompetitionSummary[];
  recentMatches: RecentPlayerMatch[];
  error: string | null;
  locale: "ru" | "ro";
  slug: string;
  fromMatchId: string | null;
  fromLineupId: string | null;
}) {
  const text = publicText[locale].team;
  const isGoalkeeper = player.position === "goalkeeper";
  const hasStats = Boolean(total && numberValue(total.appearances) > 0);

  const mainStats = total
    ? [
        { label: text.statsMatches, value: total.appearances },
        { label: text.statsStarts, value: total.starts },
        { label: text.statsMinutes, value: total.minutes_played },
        { label: text.statsGoals, value: total.goals, accent: true },
        { label: text.statsAssists, value: total.assists, accent: true },
        {
          label: text.statsGoalContributions,
          value: numberValue(total.goals) + numberValue(total.assists),
          accent: true,
        },
      ]
    : [];

  const passAccuracy = total && numberValue(total.passes_attempted) > 0
    ? `${Math.round((numberValue(total.passes_completed) / numberValue(total.passes_attempted)) * 100)}%`
    : "—";

  const advancedStats: { label: string; value: string | number }[] = !total
    ? []
    : player.position === "goalkeeper"
      ? [
          { label: text.statsSaves, value: total.saves },
          { label: text.statsGoalsConceded, value: total.goals_conceded },
          { label: text.statsCleanSheets, value: total.clean_sheets },
          { label: text.statsPenaltiesSaved, value: total.penalties_saved },
          { label: text.statsPassAccuracy, value: passAccuracy },
          { label: text.statsPasses, value: `${total.passes_completed}/${total.passes_attempted}` },
        ]
      : player.position === "defender"
        ? [
            { label: text.statsPassAccuracy, value: passAccuracy },
            { label: text.statsTackles, value: total.tackles_won },
            { label: text.statsInterceptions, value: total.interceptions },
            { label: text.statsClearances, value: total.clearances },
            { label: text.statsBlocks, value: total.blocks },
            { label: text.statsShots, value: total.shots },
          ]
        : player.position === "midfielder"
          ? [
              { label: text.statsPassAccuracy, value: passAccuracy },
              { label: text.statsKeyPasses, value: total.key_passes },
              { label: text.statsTackles, value: total.tackles_won },
              { label: text.statsInterceptions, value: total.interceptions },
              { label: text.statsShots, value: total.shots },
              { label: text.statsShotsOnTarget, value: total.shots_on_target },
            ]
          : [
              { label: text.statsShots, value: total.shots },
              { label: text.statsShotsOnTarget, value: total.shots_on_target },
              { label: text.statsKeyPasses, value: total.key_passes },
              { label: text.statsPassAccuracy, value: passAccuracy },
              { label: text.statsFoulsWon, value: total.fouls_won },
              { label: text.statsPasses, value: `${total.passes_completed}/${total.passes_attempted}` },
            ];

  const hasAdvancedStats = Boolean(total && [
    total.saves, total.goals_conceded, total.clean_sheets, total.penalties_saved,
    total.shots, total.shots_on_target, total.passes_attempted, total.passes_completed,
    total.key_passes, total.tackles_won, total.interceptions, total.clearances,
    total.blocks, total.fouls_committed, total.fouls_won,
  ].some((value) => numberValue(value) > 0));
  const initialRecentMatches = recentMatches.slice(0, 5);
  const additionalRecentMatches = recentMatches.slice(5);
  const showAllLabel = locale === "ro" ? `Arată toate meciurile sezonului (${recentMatches.length})` : `Показать все матчи сезона (${recentMatches.length})`;
  const hideAllLabel = locale === "ro" ? "Restrânge lista" : "Свернуть список";

  return (
    <section id={PLAYER_ANCHORS.season} className="section playerStatsSection">
      <div className="container playerStatsContainer">
        <header className="playerStatsHeader">
          <div>
            <p className="eyebrow blue">{text.statsEyebrow}</p>
            <h2>
              {text.statsTitle}
              {selectedSeason ? <span>{selectedSeason.name}</span> : null}
            </h2>
          </div>
          {seasons.length > 0 && (
            <nav className="playerSeasonNav" aria-label={text.statsSeason}>
              {seasons.map((season) => (
                <Link
                  key={String(season.id)}
                  href={playerProfileHref(slug, { seasonId: season.id, fromMatchId, fromLineupId, section: "season" })}
                  className={String(selectedSeason?.id ?? "") === String(season.id) ? "active" : ""}
                >
                  {season.name}
                </Link>
              ))}
            </nav>
          )}
        </header>

        {error ? (
          <div className="playerStatsEmpty playerStatsError">
            <strong>{text.statsAvailabilityError}</strong>
            <span>{error}</span>
          </div>
        ) : !selectedSeason || !hasStats || !total ? (
          <div className="playerStatsEmpty">
            <strong>{text.statsNoData}</strong>
            <span>{text.statsNoDataHint}</span>
          </div>
        ) : (
          <>
            <div className="playerStatsKpiGrid">
              {mainStats.map((item) => (
                <article
                  className={`playerStatsKpi${item.accent ? " accent" : ""}`}
                  key={item.label}
                >
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </article>
              ))}
            </div>

            <div className="playerStatsSecondaryGrid">
              <StatMini label={text.statsSubstitutes} value={total.substitute_appearances} />
              <StatMini label={text.statsYellowCards} value={total.yellow_cards} />
              <StatMini label={text.statsRedCards} value={total.red_cards} />
              <StatMini label={text.statsCaptain} value={total.captain_appearances} />
            </div>

            {hasAdvancedStats && <section className="playerStatsBlock playerStatsAdvancedBlock">
              <div className="playerStatsBlockHead">
                <h3>{text.statsExtended}</h3>
                <span>{advancedStats.length}</span>
              </div>
              <div className="playerStatsAdvancedGrid">
                {advancedStats.map((item) => (
                  <StatMini label={item.label} value={item.value} key={item.label} />
                ))}
              </div>
            </section>}

            {competitions.length > 0 && (
              <section className="playerStatsBlock">
                <div className="playerStatsBlockHead">
                  <h3>{text.statsCompetitions}</h3>
                  <span>{competitions.length}</span>
                </div>
                <div className="playerCompetitionStatsWrap" role="region" aria-label={locale === "ro" ? "Statistici în competiții" : "Статистика по соревнованиям"} tabIndex={0}>
                  <table className="playerCompetitionStats">
                    <thead>
                      <tr>
                        <th>{text.statsCompetition}</th>
                        <th>{text.statsMatches}</th>
                        <th>{text.statsStarts}</th>
                        <th>{text.statsMinutes}</th>
                        <th>{text.statsGoals}</th>
                        <th>{text.statsAssists}</th>
                        <th>{text.statsYellowCards}</th>
                        <th>{text.statsRedCards}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {competitions.map((row, index) => (
                        <tr key={`${row.competition_id ?? "none"}-${index}`}>
                          <td>
                            <strong>{row.competition?.name ?? text.statsTournamentEmpty}</strong>
                          </td>
                          <td>{row.appearances}</td>
                          <td>{row.starts}</td>
                          <td>{row.minutes_played}</td>
                          <td className="accent">{row.goals}</td>
                          <td className="accent">{row.assists}</td>
                          <td>{row.yellow_cards}</td>
                          <td>{row.red_cards}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {recentMatches.length > 0 && (
              <section id={PLAYER_ANCHORS.matches} className="playerStatsBlock playerSeasonMatchesBlock">
                <div className="playerStatsBlockHead">
                  <h3>{text.statsRecent}</h3>
                  <span>{recentMatches.length}</span>
                </div>
                <div className="playerRecentMatches">
                  {initialRecentMatches.map((item) => (
                    <PlayerRecentMatchRow key={String(item.match.id)} item={item} locale={locale} text={text} />
                  ))}
                </div>
                {additionalRecentMatches.length > 0 && (
                  <details className="playerSeasonMatchesMore">
                    <summary>
                      <span className="playerSeasonMatchesOpen">{showAllLabel}</span>
                      <span className="playerSeasonMatchesClose">{hideAllLabel}</span>
                    </summary>
                    <div className="playerRecentMatches playerRecentMatchesExpanded">
                      {additionalRecentMatches.map((item) => (
                        <PlayerRecentMatchRow key={String(item.match.id)} item={item} locale={locale} text={text} />
                      ))}
                    </div>
                  </details>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function PlayerRecentMatchRow({ item, locale, text }: { item: RecentPlayerMatch; locale: "ru" | "ro"; text: (typeof publicText)["ru"]["team"] | (typeof publicText)["ro"]["team"] }) {
  const { stat, match } = item;
  const opponent = getOpponent(match);
  const result = getClubResult(match);
  const resultLabel = locale === "ro" ? (result.className === "w" ? "V" : result.className === "d" ? "E" : "Î") : (result.className === "w" ? "В" : result.className === "d" ? "Н" : "П");
  const clubIsHome = Boolean(match.home?.is_club);
  return (
    <Link className="playerRecentMatch" href={`/matches/${match.id}#lineups`}>
      <div className="playerRecentDate">
        <strong>{formatShortDate(match.kickoff, locale)}</strong>
        <span>{match.competition?.name ?? text.statsTournamentEmpty}</span>
      </div>
      <div className="playerRecentOpponent">
        <span className={`playerMatchResult ${result.className}`} title={locale === "ro" ? (result.className === "w" ? "Victorie" : result.className === "d" ? "Egal" : "Înfrângere") : (result.className === "w" ? "Победа" : result.className === "d" ? "Ничья" : "Поражение")}>{resultLabel}</span>
        {opponent?.logo_url ? <img src={publicAsset(opponent.logo_url)} alt="" /> : <span className="playerRecentOpponentLogo">FC</span>}
        <div>
          <strong>{opponent?.name ?? "—"}</strong>
          <span>{formatScore(match)}{cupResultDetail(match,locale) ? ` (${cupResultDetail(match,locale)})` : ""} · {clubIsHome ? (locale === "ro" ? "acasă" : "дома") : (locale === "ro" ? "deplasare" : "в гостях")}</span>
        </div>
      </div>
      <div className="playerRecentRole">
        <strong>{stat.appearance === "starter" ? text.statsStarter : text.statsSubstitute}</strong>
        <span>{stat.minutes_played} {text.statsMinutesShort}{stat.is_captain ? ` • ${text.statsCaptain}` : ""}</span>
      </div>
      <div className="playerRecentNumbers">
        <span><b>{stat.goals}</b>{text.statsGoals}</span>
        <span><b>{stat.assists}</b>{text.statsAssists}</span>
      </div>
    </Link>
  );
}

function StatMini({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="playerStatsMini">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function getOpponent(match: ClubMatch) {
  if (match.home?.is_club) return match.away;
  if (match.away?.is_club) return match.home;
  return match.away ?? match.home;
}

function getClubResult(match: ClubMatch) {
  const winner = matchWinner(match);
  const clubHome = Boolean(match.home?.is_club);
  if (winner === "draw" || winner === null) return { className: "d" as const };
  return { className: winner === (clubHome ? "home" : "away") ? "w" as const : "l" as const };
}

function formatScore(match: ClubMatch) {
  const home = match.home_score ?? "—";
  const away = match.away_score ?? "—";
  return `${home} : ${away}`;
}

function HeroSeasonKpi({ label, value }: { label: string; value: string | number }) {
  return <span className="playerHeroSeasonKpi"><small>{label}</small><strong>{value}</strong></span>;
}

function Fact({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <small>{label}</small>
      <strong>{value || "—"}</strong>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="detailRow">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}

function formatDate(value: string | null, locale: "ru" | "ro") {
  if (!value) return null;
  return new Intl.DateTimeFormat(dateLocale(locale), {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatShortDate(value: string, locale: "ru" | "ro") {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Chisinau",
  }).format(new Date(value));
}
