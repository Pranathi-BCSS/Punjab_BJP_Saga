#!/usr/bin/env node
/**
 * Builds the three map layers in frontend/public:
 *   state_ac.geojson        117 assembly constituencies (2008 delimitation, ECI numbering 1-117)
 *   state_districts.geojson 23 districts (Malerkotla, carved out of Sangrur in 2021, included)
 *   state_outline.geojson   state outline
 *
 * Source: public/punjab_ac.geojson — the Punjab assembly-constituency layer the
 * original Punjab app shipped with; the Punjab layers were built from it. It has
 * 118 features: the 117 Punjab ACs (AC_NO 1-117, ST_NAME "PUNJAB") plus
 * Chandigarh (UT), which is not part of the state and is dropped. Its DIST_NAME
 * is the older 17-district frame and is not used: every AC takes its current
 * district from AC_DISTRICT below, and its spelling, Lok Sabha seat and
 * reservation from backend/src/data/state_voter_profiles.json when that file
 * holds the 117 Punjab seats, else from the cleaned source attributes (the
 * source truncates some names, e.g. "Sri Hargobindpur (S").
 *
 * Districts are the ACs dissolved by current district, so AC and district
 * edges always nest. Each AC is drawn wholly in the district the ECI lists it
 * under; where a seat straddles a district line the edge is approximate.
 *
 * Requires d3-geo and mapshaper (npx, or MAPSHAPER_BIN):
 *   node frontend/scripts/build_state_geojson.js
 * AC_SRC_FILE=<path to another Punjab AC layer> overrides the source file.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { geoArea } = require('d3-geo');

const STATE = 'Punjab';
const N_AC = 117;
const N_DISTRICTS = 23;
const N_SC = 34; // Punjab has 34 SC-reserved seats and no ST seats
const SRC_FILE = process.env.AC_SRC_FILE || path.join(__dirname, '..', 'public', 'punjab_ac.geojson');
const PUBLIC = path.join(__dirname, '..', 'public');
const PROFILES = (() => {
  try {
    const p = require('../../backend/src/data/state_voter_profiles.json');
    return Array.isArray(p) && p.length === N_AC ? p : [];
  } catch { return []; }
})();

/** Current district of each AC (23 districts; the voter-profile roster wins when present). */
const RANGES = [
  [1, 3, 'Pathankot'], [4, 10, 'Gurdaspur'], [11, 20, 'Amritsar'], [21, 24, 'Tarn Taran'], [25, 25, 'Amritsar'],
  [26, 29, 'Kapurthala'], [30, 38, 'Jalandhar'], [39, 45, 'Hoshiarpur'], [46, 48, 'Shaheed Bhagat Singh Nagar'],
  [49, 51, 'Rupnagar'], [52, 53, 'SAS Nagar'], [54, 56, 'Fatehgarh Sahib'], [57, 70, 'Ludhiana'], [71, 74, 'Moga'],
  [75, 78, 'Ferozepur'], [79, 82, 'Fazilka'], [83, 86, 'Sri Muktsar Sahib'], [87, 89, 'Faridkot'], [90, 95, 'Bathinda'],
  [96, 98, 'Mansa'], [99, 101, 'Sangrur'], [102, 104, 'Barnala'], [105, 106, 'Malerkotla'], [107, 108, 'Sangrur'],
  [109, 111, 'Patiala'], [112, 112, 'SAS Nagar'], [113, 117, 'Patiala'],
];
const AC_DISTRICT = {};
for (const [a, b, d] of RANGES) for (let n = a; n <= b; n++) AC_DISTRICT[n] = d;

/** Source spellings that differ from the ECI roll (truncated or abbreviated in the source). */
const AC_NAME_FIX = { 8: 'Sri Hargobindpur', 53: 'SAS Nagar', 71: 'Nihal Singhwala' };
/** Lok Sabha seat names as the ECI writes them (the source truncates some). */
const PC_NAME_FIX = {};
/** Reservations the source name omits or truncates (Punjab has 34 SC seats, no ST). */
const RESERVED_FIX = { 8: 'SC', 71: 'SC' };

const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-.(])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const RESERVED_RX = /\s*\((SC|ST)\)?\s*$/i;
const splitReserved = (s) => {
  const m = String(s || '').trim().match(RESERVED_RX);
  return { name: String(s || '').replace(RESERVED_RX, '').trim(), reserved: m ? m[1].toUpperCase() : null };
};

const toMultiPolygon = (geom) => {
  if (geom.type !== 'GeometryCollection') return geom;
  const polys = [];
  for (const g of geom.geometries) {
    if (g.type === 'Polygon') polys.push(g.coordinates);
    else if (g.type === 'MultiPolygon') polys.push(...g.coordinates);
  }
  return { type: 'MultiPolygon', coordinates: polys };
};

/** d3-geo reads rings with the opposite winding as "the globe minus the shape". */
const fixWinding = (fc) => {
  const reverse = (poly) => poly.map((ring) => ring.slice().reverse());
  for (const f of fc.features) {
    if (geoArea(f) <= 2 * Math.PI) continue;
    if (f.geometry.type === 'Polygon') f.geometry.coordinates = reverse(f.geometry.coordinates);
    else if (f.geometry.type === 'MultiPolygon') f.geometry.coordinates = f.geometry.coordinates.map(reverse);
  }
  return fc;
};

(async () => {
  const src = JSON.parse(fs.readFileSync(SRC_FILE, 'utf8'));
  const byNo = new Map(PROFILES.map((p) => [p.ac_number, p]));

  const features = src.features
    // Drop Chandigarh (UT) and any unnumbered sliver: only the state's own ACs.
    .filter((f) => Number(f.properties.AC_NO) > 0 && String(f.properties.ST_NAME || '').toUpperCase() === STATE.toUpperCase())
    .map((f) => {
      const no = Math.round(Number(f.properties.AC_NO));
      const p = byNo.get(no);
      const ac = splitReserved(f.properties.AC_NAME);
      const pc = titleCase(splitReserved(f.properties.PC_NAME).name);
      if (!AC_DISTRICT[no]) throw new Error(`No district for AC ${no}`);
      return {
        type: 'Feature',
        properties: {
          AC_NO: no,
          AC_NAME: p ? titleCase(splitReserved(p.constituency).name) : (AC_NAME_FIX[no] || ac.name),
          DIST_NAME: (p && p.district) || AC_DISTRICT[no],
          PC_NAME: (p && p.lok_sabha) || PC_NAME_FIX[pc] || pc,
          ST_NAME: STATE,
          RESERVED: p ? (p.reserved_category || null) : (RESERVED_FIX[no] || ac.reserved),
        },
        geometry: toMultiPolygon(f.geometry),
      };
    })
    .sort((a, b) => a.properties.AC_NO - b.properties.AC_NO);
  if (features.length !== N_AC) throw new Error(`Expected ${N_AC} ACs, got ${features.length}`);
  const nRes = (r) => features.filter((f) => f.properties.RESERVED === r).length;
  if (nRes('SC') !== N_SC || nRes('ST') !== 0) throw new Error(`Expected ${N_SC} SC + 0 ST seats, got ${nRes('SC')} + ${nRes('ST')}`);

  const acPath = path.join(PUBLIC, 'state_ac.geojson');
  fs.writeFileSync(acPath, JSON.stringify(fixWinding({ type: 'FeatureCollection', features })));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stategeo-'));
  const bin = process.env.MAPSHAPER_BIN || (process.platform === 'win32' ? 'npx.cmd' : 'npx');
  const pre = process.env.MAPSHAPER_BIN ? [] : ['-y', 'mapshaper@0.6'];
  // Windows needs a shell for .cmd shims, and the shell splits unquoted paths
  // on spaces (the repo folder contains one), so quote them there.
  const q = (a) => (process.platform === 'win32' && /\s/.test(a) ? `"${a}"` : a);
  const run = (args) => execFileSync(q(bin), [...pre, ...args.map(q)], { stdio: 'inherit', shell: process.platform === 'win32' });
  run([acPath, '-dissolve', 'DIST_NAME', 'copy-fields=ST_NAME', '-o', path.join(tmp, 'd.geojson'), 'format=geojson']);
  run([acPath, '-dissolve', 'copy-fields=ST_NAME', '-o', path.join(tmp, 's.geojson'), 'format=geojson']);

  for (const [from, to] of [['d.geojson', 'state_districts.geojson'], ['s.geojson', 'state_outline.geojson']]) {
    const fc = fixWinding(JSON.parse(fs.readFileSync(path.join(tmp, from), 'utf8')));
    fc.features.forEach((f) => { f.properties = { ST_NAME: STATE, ...(f.properties.DIST_NAME ? { DIST_NAME: f.properties.DIST_NAME } : {}) }; });
    fs.writeFileSync(path.join(PUBLIC, to), JSON.stringify(fc));
  }
  const R = 6371.0088;
  const d = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'state_districts.geojson'), 'utf8'));
  if (d.features.length !== N_DISTRICTS) throw new Error(`Expected ${N_DISTRICTS} districts, got ${d.features.length}`);
  console.log(`${d.features.length} districts:`, d.features.map((f) => `${f.properties.DIST_NAME} ${Math.round(geoArea(f) * R * R)} km²`).join(', '));
})().catch((err) => { console.error(err); process.exit(1); });
