// Natural Earth 1:110m, public domain. Source is supplied explicitly as argv[2].
import fs from 'node:fs';
const geo = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const point = ([lon, lat]) => [+( (lon + 180) / 360 * 1000).toFixed(2), +((85 - lat) / 145 * 450).toFixed(2)];
const countries = geo.features.filter(f => f.properties.ISO_A2 !== 'AQ').map(f => {
  const p = f.properties;
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const path = polygons.flatMap(poly => poly.map(ring => ring.map((coord, i) => (i ? 'L' : 'M') + point(coord).join(',')).join('') + 'Z')).join('');
  return { code: p.ISO_A2_EH || p.ISO_A2, name: p.NAME_RU || p.ADMIN, path, point: point([p.LABEL_X, p.LABEL_Y]) };
});
fs.writeFileSync('app/admin/site-analytics/world-map.json', JSON.stringify(countries));
