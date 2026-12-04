"use client";

import { useState } from "react";
import map from "./world-map.json";

export default function VisitorMap({ countries, total }: { countries: {country_code: string; unique_visitors: number}[]; total: number }) {
  const [active, setActive] = useState<string | null>(null);
  const names = new Intl.DisplayNames(["ru"], { type: "region" });
  const counts = new Map(countries.map(row => [row.country_code, row.unique_visitors]));
  const located = new Set(map.map(country => country.code));
  const extra = [{code: "SG", point: [788.5, 259.7]}, {code: "MT", point: [540.3, 155.4]}];
  extra.forEach(country => located.add(country.code));
  const description = (code: string) => {
    const count = counts.get(code) || 0;
    const name = /^[A-Z]{2}$/.test(code) && code !== "XX" ? names.of(code) : "Не определено";
    return `${name}: ${count.toLocaleString("ru-RU")} уникальных IP · ${total ? (count / total * 100).toLocaleString("ru-RU", {maximumFractionDigits: 1}) : 0}%`;
  };
  return <section className="analyticsPanel analyticsGeoPanel">
    <header><div><p className="eyebrow blue">ГЕОГРАФИЯ</p><h2>Страны посетителей</h2></div><span className="analyticsPrivacy">Наведите на страну или точку</span></header>
    <div className="analyticsWorldMap">
      <svg viewBox="0 0 1000 450" aria-label="Карта мира с границами стран и уникальными IP">
        {map.map((country, index) => <path key={country.code + index} d={country.path} fillRule="evenodd" className={counts.has(country.code) ? "visited" : ""} onMouseEnter={() => setActive(country.code)} onMouseLeave={() => setActive(null)}><title>{description(country.code)}</title></path>)}
        {[...map, ...extra].filter(country => (counts.get(country.code) || 0) > 0).map((country, index) => <circle key={country.code + index} cx={country.point[0]} cy={country.point[1]} r={country.code === "MD" ? 5 : 3.5} tabIndex={0} aria-label={description(country.code)} onFocus={() => setActive(country.code)} onBlur={() => setActive(null)} onMouseEnter={() => setActive(country.code)} onMouseLeave={() => setActive(null)}><title>{description(country.code)}</title></circle>)}
      </svg>
      <div className="analyticsMapTooltip" role="status">{active ? description(active) : "Границы стран · уникальные IP и доля аудитории при наведении"}</div>
    </div>
    {countries.filter(row => !located.has(row.country_code)).map(row => <p className="analyticsUnlocated" key={row.country_code}>{description(row.country_code)} · без отметки на карте</p>)}
    <small className="analyticsMapCredit">Картографическая основа: Natural Earth, public domain. Точки обозначают страны, а не точное местоположение посетителя.</small>
  </section>;
}
