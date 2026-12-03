import { publicAsset } from "@/lib/public-asset";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import StandingsTable from "@/app/components/StandingsTable";
import StandingsNotes from "@/app/components/StandingsNotes";
import {STANDINGS_NOTE_FIELDS,type StandingNote} from "@/lib/standings-notes";
import PageHeroShell from "@/app/components/PageHeroShell";
import { createPublicClient } from "@/lib/supabase/public";
import type { Competition, StandingEntry } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { publicSectionMetadata } from "@/lib/seo";
import { publicText } from "@/lib/i18n";
import { getPublishedSitePageDesign, resolvePageHeroText } from "@/lib/page-design";
import { heroLayerStyle, heroLayerVisible } from "@/lib/hero-builder";
import { sortStandings } from "@/lib/standings";

// Root layout remains request-specific; only public standings data is cached.
export const dynamic = "auto";

// Competition ID is selected from the published competition list before caching.
async function readPublicStandings(competitionId: Competition["id"]) {
  const supabase = createPublicClient();
  return supabase.from("standings").select(`id,competition_id,team_id,wins,draws,losses,goals_for,goals_against,points_adjustment,played,goal_difference,points,created_at,updated_at,team:teams!standings_team_id_fkey(id,name,short_name,slug,city,home_stadium,logo_url,is_club,is_active)`).eq("competition_id", competitionId).order("points", { ascending: false }).order("goal_difference", { ascending: false }).order("goals_for", { ascending: false });
}
const cachedPublicStandings = unstable_cache(async (competitionId: Competition["id"]) => {
  const result = await readPublicStandings(competitionId);
  if (result.error) throw new Error("Public standings unavailable");
  return result;
}, ["fce-public-standings-cost-v1"], { revalidate: 120, tags: ["fce-public-standings"] });
const cachedPublicNotes=unstable_cache(async(competitionId:Competition['id'])=>{
 const {data,error}=await createPublicClient().from('standings_notes').select(STANDINGS_NOTE_FIELDS).eq('competition_id',competitionId).order('sort_order').order('id');
 if(error)throw new Error('Standings notes unavailable');return (data??[]) as StandingNote[];
},['fce-public-standings-notes-v1'],{revalidate:120,tags:['fce-public-standings-notes']});

export async function generateMetadata() {
  const locale = await getLocale();
  return publicSectionMetadata("standings", locale, "/standings");
}

type PageProps = { searchParams: Promise<{ competition?: string | string[] }> };

export default async function StandingsPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  const text = publicText[locale].standings;
  const supabase = createPublicClient();
  const params = await searchParams;
  const [{ data: competitionsData }, design] = await Promise.all([
    supabase.from("competitions").select("*").eq("is_active", true).eq("competition_type","league").order("name"),
    getPublishedSitePageDesign(supabase, "standings"),
  ]);
  const competitions = (competitionsData ?? []) as Competition[];
  const requested = Array.isArray(params.competition) ? params.competition[0] : params.competition;
  const competition = competitions.find((item) => String(item.id) === String(requested ?? "")) ?? competitions[0];
  let standings: StandingEntry[] = [];
  let notes: StandingNote[]=[];
  if (competition) {
    const [{data},noteRows]=await Promise.all([cachedPublicStandings(competition.id).catch(() => readPublicStandings(competition.id)),cachedPublicNotes(competition.id).catch(()=>[] as StandingNote[])]);
    standings = (data ?? []) as unknown as StandingEntry[];
    notes=noteRows;
  }
  const sortedStandings = sortStandings(standings);
  const clubStanding = sortedStandings.find((entry) => entry.team?.is_club) ?? null;
  const clubRank = clubStanding ? sortedStandings.findIndex((entry) => String(entry.id) === String(clubStanding.id)) + 1 : 0;
  const leader = sortedStandings[0] ?? null;
  const pointsGap = clubStanding && leader ? Math.max(0, leader.points - clubStanding.points) : 0;
  const spotlightText = locale === "ro" ? {
    position: "Poziția FC Edineț",
    points: "Puncte",
    record: "Bilanț",
    goalDifference: "Golaveraj",
    toLeader: "Până la lider",
    leaders: "Primele poziții",
    ptsShort: "pct",
  } : {
    position: "Позиция FC Edineț",
    points: "Очки",
    record: "Баланс",
    goalDifference: "Разница",
    toLeader: "До лидера",
    leaders: "Верх таблицы",
    ptsShort: "очк.",
  };
  const hero = resolvePageHeroText(design, locale, { eyebrow: "FC EDINEȚ", title: text.title, description: text.description });
  return <main>
    <PageHeroShell design={design} className="pageHero"><>{design.show_eyebrow && heroLayerVisible(design.layer_config,"eyebrow") && <p className="eyebrow" style={heroLayerStyle(design.layer_config,"eyebrow")}>{hero.eyebrow}</p>}{heroLayerVisible(design.layer_config,"title") && <h1 style={heroLayerStyle(design.layer_config,"title")}>{hero.title}</h1>}{design.show_description && heroLayerVisible(design.layer_config,"description") && <p style={heroLayerStyle(design.layer_config,"description")}>{hero.description}</p>}</></PageHeroShell>
    <section className="section standingsPublicSection"><div className="container standingsPageContainer"><div className="sectionHeading standingsPageHeading"><div><p className="eyebrow blue">{text.championship}</p><h2>{competition?.name ?? text.tournament}{competition?.season ? ` · ${competition.season}` : ""}</h2></div><Link href="/matches">{text.matches} →</Link></div>{competitions.length > 1 && <nav className="standingsTabs">{competitions.map((item) => <Link key={item.id} className={String(item.id) === String(competition?.id) ? "active" : ""} href={`/standings?competition=${item.id}`}>{item.name}{item.season ? ` ${item.season}` : ""}</Link>)}</nav>}
    {clubStanding && <section className="standingsSpotlight">
      <div className="standingsClubFocus">
        <div className="standingsClubFocusIdentity"><img src="/brand/fc-edinet-crest.png" alt="FC Edineț"/><div><span>{spotlightText.position}</span><strong>#{clubRank}</strong></div></div>
        <div className="standingsClubMetrics">
          <div><strong>{clubStanding.points}</strong><span>{spotlightText.points}</span></div>
          <div><strong>{clubStanding.wins}-{clubStanding.draws}-{clubStanding.losses}</strong><span>{spotlightText.record}</span></div>
          <div><strong>{clubStanding.goal_difference > 0 ? `+${clubStanding.goal_difference}` : clubStanding.goal_difference}</strong><span>{spotlightText.goalDifference}</span></div>
          <div><strong>{pointsGap ? `-${pointsGap}` : "0"}</strong><span>{spotlightText.toLeader}</span></div>
        </div>
      </div>
      <div className="standingsTopThree"><span>{spotlightText.leaders}</span><div>{sortedStandings.slice(0,3).map((entry,index)=><article key={entry.id} className={entry.team?.is_club ? "is-club" : ""}><b>{index+1}</b>{entry.team?.logo_url ? <img src={publicAsset(entry.team.logo_url)} alt=""/> : entry.team?.is_club ? <img src="/brand/fc-edinet-crest.png" alt=""/> : <i>{(entry.team?.short_name || entry.team?.name || "FC").slice(0,3).toUpperCase()}</i>}<strong>{entry.team?.short_name || entry.team?.name}</strong><em>{entry.points} {spotlightText.ptsShort}</em></article>)}</div></div>
    </section>}
    {standings.length ? <StandingsTable entries={standings} locale={locale}/> : <div className="adminEmpty">{text.empty}</div>}<StandingsNotes notes={notes} locale={locale}/></div></section>
  </main>;
}
