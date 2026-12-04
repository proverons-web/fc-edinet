import Link from "next/link";
import { unstable_cache } from "next/cache";
import { requireAdmin } from "@/lib/editorial";

export const metadata = { title: "Статистика сайта — Админ" };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ period?: string | string[] }> };
type Summary = {
  unique_24h: number; unique_7d: number; unique_30d: number; unique_total: number;
  period_unique: number; period_new: number; period_returning: number;
};
type Comparison = { current_unique: number; previous_unique: number; current_new: number; previous_new: number };
type DailyRow = { date: string; unique: number };
type TrafficRow = { start: string; end: string; unique: number };
type TrafficPayload = { granularity: "day" | "week" | "month"; rows: TrafficRow[] };
type ReferrerRow = { source: string; unique_visitors: number };
type CountryRow = { country_code: string; unique_visitors: number };
type DeviceRow = { device: string; unique_visitors: number };
type LocaleRow = { locale: string; unique_visitors: number };
type AnalyticsPayload = {
  period_days: number; summary: Summary; comparison: Comparison; daily: DailyRow[]; referrers: ReferrerRow[];
  countries: CountryRow[]; devices: DeviceRow[]; locales: LocaleRow[];
};

const allowedPeriods = [7, 30, 90, 365];
const regionNames = new Intl.DisplayNames(["ru"], { type: "region" });

function single(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
function number(value: unknown) { const parsed = Number(value ?? 0); return Number.isFinite(parsed) ? parsed : 0; }
function list<T>(raw: Record<string, unknown>, key: string) { return Array.isArray(raw[key]) ? raw[key] as T[] : []; }

function normalizePayload(value: unknown, fallbackDays: number): AnalyticsPayload | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const s = (raw.summary && typeof raw.summary === "object" ? raw.summary : {}) as Record<string, unknown>;
  const c = (raw.comparison && typeof raw.comparison === "object" ? raw.comparison : {}) as Record<string, unknown>;
  return {
    period_days: number(raw.period_days) || fallbackDays,
    summary: {
      unique_24h: number(s.unique_24h), unique_7d: number(s.unique_7d), unique_30d: number(s.unique_30d), unique_total: number(s.unique_total),
      period_unique: number(s.period_unique), period_new: number(s.period_new), period_returning: number(s.period_returning),
    },
    comparison: {
      current_unique: number(c.current_unique), previous_unique: number(c.previous_unique),
      current_new: number(c.current_new), previous_new: number(c.previous_new),
    },
    daily: list<DailyRow>(raw, "daily"), referrers: list<ReferrerRow>(raw, "referrers"),
    countries: list<CountryRow>(raw, "countries"), devices: list<DeviceRow>(raw, "devices"), locales: list<LocaleRow>(raw, "locales"),
  };
}

function fmt(value: number) { return new Intl.NumberFormat("ru-RU").format(value); }
function delta(current: number, previous: number) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}
function deltaText(current: number, previous: number) {
  const d = delta(current, previous);
  if (d === null) return current ? "Новые данные · в прошлом периоде 0" : "Без изменений · в прошлом периоде 0";
  if (d === 0) return `Без изменений · было ${fmt(previous)}`;
  return `${d > 0 ? "+" : ""}${d}% · было ${fmt(previous)}`;
}
function normalizeTraffic(value: unknown, fallback: DailyRow[]): TrafficPayload {
  if (value && typeof value === "object") {
    const raw = value as Record<string, unknown>;
    const granularity = raw.granularity === "week" || raw.granularity === "month" ? raw.granularity : "day";
    const rows = Array.isArray(raw.rows) ? raw.rows as TrafficRow[] : [];
    if (rows.length) return { granularity, rows };
  }
  return { granularity: "day", rows: fallback.map((row) => ({ start: row.date, end: row.date, unique: row.unique })) };
}
function chartLabel(row: TrafficRow, granularity: TrafficPayload["granularity"]) {
  const start = new Date(`${row.start}T12:00:00`);
  const end = new Date(`${row.end}T12:00:00`);
  if (granularity === "month") return new Intl.DateTimeFormat("ru-RU", { month: "short", year: "2-digit" }).format(start);
  if (granularity === "week") {
    const a = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(start);
    const b = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(end);
    return `${a}–${b}`;
  }
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(start);
}
function share(value: number, total: number) { return total > 0 ? Math.round((value / total) * 100) : 0; }
function countryName(code: string | null | undefined) {
  if (!code || code === "XX") return "Не определено";
  try { return regionNames.of(code) || code; } catch { return code; }
}
function deviceLabel(value: string | null | undefined) {
  if (value === "mobile") return "Телефон";
  if (value === "tablet") return "Планшет";
  if (value === "desktop") return "Компьютер";
  return "Не определено";
}
function localeLabel(value: string | null | undefined) {
  if (value === "ru") return "Русский";
  if (value === "ro") return "Română";
  if (value === "other") return "Другой";
  return "Не определено";
}

export default async function SiteAnalyticsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const requested = Number(single(params.period));
  const days = allowedPeriods.includes(requested) ? requested : 30;
  const { supabase } = await requireAdmin();
  // Authorize every request before reading shared aggregate data. The client is
  // created outside the cache so no request cookies are accessed in its scope.
  const loadHourly = unstable_cache(async () => {
    const results = await Promise.all([
    supabase.rpc("admin_site_analytics", { p_days: days }),
    supabase.rpc("admin_site_traffic_chart", { p_days: days }),
    ]);
    if (results.some((result) => result.error)) throw new Error("Статистика временно недоступна");
    return results;
  }, ["fce-admin-analytics-hourly-v1", String(days)], { revalidate: 3600 });
  const [{ data, error }, { data: trafficData }] = await loadHourly().catch(() => [
    { data: null, error: { message: "Статистика временно недоступна" } },
    { data: null, error: null },
  ]);
  const analytics = normalizePayload(data, days);

  if (error || !analytics) {
    return <main className="adminPage siteAnalyticsPage">
      <section className="adminDashboardIntro"><div><p className="eyebrow blue">АНАЛИТИКА САЙТА</p><h1>Статистика посещений</h1><p>Аналитика временно недоступна.</p></div><Link href="/admin" className="secondaryAdminButton">← Админка</Link></section>
      <section className="analyticsSetupNotice"><strong>Проверь migration 064_ip_unique_analytics.sql</strong><p>Он включает IP-уникальность, production-only сбор и корректные доли аудитории.</p><code>{error?.message || "RPC admin_site_analytics недоступен"}</code></section>
    </main>;
  }

  const summary = analytics.summary;
  const comparison = analytics.comparison;
  const traffic = normalizeTraffic(trafficData, analytics.daily);
  const maxDaily = Math.max(1, ...traffic.rows.map((row) => number(row.unique)));
  const returnRate = summary.period_unique ? Math.round((summary.period_returning / summary.period_unique) * 100) : 0;
  const unknownDetails = analytics.countries.some((row) => row.country_code === "XX") || analytics.devices.some((row) => row.device === "unknown") || analytics.locales.some((row) => row.locale === "unknown");
  const chartTitle = traffic.granularity === "month" ? "Посещения по месяцам" : traffic.granularity === "week" ? "Посещения по неделям" : "Посещения по дням";

  return <main className="adminPage siteAnalyticsPage">
    <section className="adminDashboardIntro siteAnalyticsIntro">
      <div><p className="eyebrow blue">АНАЛИТИКА САЙТА · IP 1.0</p><h1>Статистика посещений</h1><p>Один публичный IP = один уникальный посетитель. Сырые IP не сохраняются: используется только серверный HMAC-хэш. Preview-трафик Vercel не учитывается. Показатели обновляются раз в час.</p></div>
      <div className="analyticsPeriodTabs" aria-label="Период статистики">{allowedPeriods.map((period) => <Link key={period} className={days === period ? "active" : ""} href={`/admin/site-analytics?period=${period}`}>{period === 365 ? "1 год" : `${period} дней`}</Link>)}</div>
    </section>

    <div className="analyticsLegacyNote"><strong>Методика с v2.28.18</strong><span>Уникальность считается по HMAC-хэшу публичного IP. Старые browser-ID записи сохранены как legacy, но больше не влияют на KPI, географию и проценты.</span></div>

    <section className="analyticsKpiGrid">
      <AnalyticsKpi label="Уникальные IP · 24 часа" value={summary.unique_24h} hint="активных IP" accent="blue" />
      <AnalyticsKpi label="Уникальные IP · 7 дней" value={summary.unique_7d} hint="за последнюю неделю" />
      <AnalyticsKpi label="Уникальные IP · 30 дней" value={summary.unique_30d} hint="за последние 30 дней" />
      <AnalyticsKpi label="Уникальные IP · всего" value={summary.unique_total} hint="по новой методике" />
      <AnalyticsKpi label="Новые" value={summary.period_new} hint={`за ${days} дней`} />
      <AnalyticsKpi label="Вернувшиеся" value={summary.period_returning} hint={`${returnRate}% от аудитории периода`} />
    </section>

    <section className="analyticsPanel">
      <header><div><p className="eyebrow blue">СРАВНЕНИЕ</p><h2>Текущий период против предыдущего</h2></div><span className="analyticsPrivacy">по {days} дней</span></header>
      <div className="analyticsKpiGrid">
        <AnalyticsKpi label="Уникальные IP" value={comparison.current_unique} hint={deltaText(comparison.current_unique, comparison.previous_unique)} accent="blue" />
        <AnalyticsKpi label="Новые посетители" value={comparison.current_new} hint={deltaText(comparison.current_new, comparison.previous_new)} />
      </div>
    </section>

    <section className="analyticsPanel analyticsTrafficPanel">
      <header><div><p className="eyebrow blue">ДИНАМИКА</p><h2>{chartTitle}</h2><small className="analyticsSubtle">Автоматическая детализация: 7/30 дней — день, 90 дней — неделя, 1 год — месяц.</small></div><div className="analyticsLegend"><span><i className="unique" />Уникальные IP</span></div></header>
      <div className={`analyticsChart analyticsChart-${traffic.granularity}`} style={{ "--chart-days": String(Math.max(traffic.rows.length, 7)) } as React.CSSProperties}>{traffic.rows.map((row) => <div className="analyticsChartDay" key={`${row.start}-${row.end}`} title={`${chartLabel(row, traffic.granularity)} · уникальные ${fmt(number(row.unique))}`}><div className="analyticsBars"><i className="unique" style={{ height: number(row.unique) ? `${Math.max(4, (number(row.unique) / maxDaily) * 100)}%` : "0%" }} /></div><span>{chartLabel(row, traffic.granularity)}</span></div>)}</div>
    </section>

    <section className="analyticsTwoColumns">
      <AnalyticsRank title="Страны посетителей" eyebrow="ГЕОГРАФИЯ" rows={analytics.countries.map((row) => ({ key: row.country_code, label: countryName(row.country_code), badge: row.country_code === "XX" ? "—" : row.country_code, hint: `${fmt(number(row.unique_visitors))} уникальных`, value: `${share(number(row.unique_visitors), summary.period_unique)}%`, share: share(number(row.unique_visitors), summary.period_unique), muted: row.country_code === "XX" }))} valueTitle="доля уникальных IP" />
      <AnalyticsRank title="Устройства" eyebrow="УСТРОЙСТВА" rows={analytics.devices.map((row) => ({ key: row.device, label: deviceLabel(row.device), hint: `${fmt(number(row.unique_visitors))} уникальных`, value: `${share(number(row.unique_visitors), summary.period_unique)}%`, share: share(number(row.unique_visitors), summary.period_unique), muted: row.device === "unknown" }))} valueTitle="доля уникальных IP" />
    </section>

    <section className="analyticsTwoColumns">
      <AnalyticsRank title="Язык сайта" eyebrow="RU / RO" rows={analytics.locales.map((row) => ({ key: row.locale, label: localeLabel(row.locale), hint: `${fmt(number(row.unique_visitors))} уникальных`, value: `${share(number(row.unique_visitors), summary.period_unique)}%`, share: share(number(row.unique_visitors), summary.period_unique), muted: row.locale === "unknown" }))} valueTitle="доля уникальных IP" />
    </section>

    {unknownDetails ? <div className="analyticsLegacyNote"><strong>Почему есть «Не определено»?</strong><span>Vercel не смог определить часть параметров для этих IP. Они остаются в общей аудитории, но показываются отдельно.</span></div> : null}

    <section className="analyticsTwoColumns">
      <AnalyticsRank title="Откуда приходят" eyebrow="ИСТОЧНИКИ" rows={analytics.referrers.map((row, index) => ({ key: `${row.source}-${index}`, label: row.source, hint: `${fmt(number(row.unique_visitors))} уникальных`, value: fmt(number(row.unique_visitors)) }))} valueTitle="уникальных IP" />
    </section>

  </main>;
}

function AnalyticsKpi({ label, value, hint, accent }: { label: string; value: number; hint: string; accent?: "blue" | "yellow" }) {
  return <article className={`analyticsKpi${accent ? ` is-${accent}` : ""}`}><span>{label}</span><strong>{fmt(value)}</strong><small>{hint}</small></article>;
}

function AnalyticsRank({ title, eyebrow, rows, valueTitle }: { title: string; eyebrow: string; rows: { key: string; label: string; hint: string; value: string; share?: number; badge?: string; muted?: boolean }[]; valueTitle: string }) {
  return <div className="analyticsPanel"><header><div><p className="eyebrow blue">{eyebrow}</p><h2>{title}</h2></div><span className="analyticsPrivacy">{valueTitle}</span></header><div className="analyticsRankList">{rows.length ? rows.map((row, index) => <div key={row.key} className={row.muted ? "is-muted" : ""}><b>{index + 1}</b><span><strong>{row.badge ? <i className="analyticsCountryBadge">{row.badge}</i> : null}{row.label}</strong><small>{row.hint}</small>{typeof row.share === "number" ? <i className="analyticsShareBar"><u style={{ width: `${Math.max(2, Math.min(100, row.share))}%` }} /></i> : null}</span><em>{row.value}</em></div>) : <p className="analyticsEmpty">Данных пока нет.</p>}</div></div>;
}
