// Validates every file under content/ against schemas/ and checks cross-references:
//  - every i18n key used by a hazard or level exists in EVERY language file
//  - every language file has exactly the same keys
//  - levels only reference hazards and lanes that exist
// Run: npm run validate
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import Ajv from 'ajv';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const list = (dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).map((f) => `${dir}/${f}`) : []);

const ajv = new Ajv({ allErrors: true });
const validateHazard = ajv.compile(read('schemas/hazard.schema.json'));
const validateLevel = ajv.compile(read('schemas/level.schema.json'));
const validateSprite = ajv.compile(read('schemas/sprite.schema.json'));
const validateMusic = ajv.compile(read('schemas/music.schema.json'));
const validateBoss = ajv.compile(read('schemas/boss.schema.json'));
const validateChunk = ajv.compile(read('schemas/chunk.schema.json'));
const validateLegend = ajv.compile(read('schemas/chunk-legend.schema.json'));
const schemaErrors = (file, v) => v.errors.forEach((e) => err(file, `${e.instancePath || '/'} ${e.message}`));

const errors = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);

// i18n
const langs = {};
for (const f of list('content/i18n')) langs[basename(f, '.json')] = read(f);
const langNames = Object.keys(langs);
if (!langNames.includes('it') || !langNames.includes('en')) err('content/i18n', 'it.json and en.json are both required');
const allKeys = new Set(langNames.flatMap((l) => Object.keys(langs[l])));
for (const l of langNames) {
  for (const k of allKeys) if (!(k in langs[l])) err(`content/i18n/${l}.json`, `missing key "${k}"`);
  for (const [k, v] of Object.entries(langs[l])) if (typeof v !== 'string' || !v.trim()) err(`content/i18n/${l}.json`, `key "${k}" must be a non-empty string`);
}
const needKey = (file, key) => {
  if (!allKeys.has(key)) err(file, `i18n key "${key}" is not defined in content/i18n/*.json`);
};

// sprites
const palette = read('content/palette.json').colors;
const sprites = new Map();
for (const f of list('content/sprites')) {
  const sp = read(f);
  if (!validateSprite(sp)) { schemaErrors(f, validateSprite); continue; }
  if (sprites.has(sp.id)) err(f, `duplicate sprite id "${sp.id}"`);
  sprites.set(sp.id, sp);
  const chars = new Set(['.', ...Object.keys(palette), ...Object.keys(sp.palette ?? {})]);
  for (const [name, rows] of Object.entries(sp.frames)) {
    const w = rows[0].length;
    rows.forEach((row, i) => {
      if (row.length !== w) err(f, `frame "${name}" row ${i} is ${row.length} wide, expected ${w}`);
      for (const ch of row) if (!chars.has(ch)) err(f, `frame "${name}" row ${i}: unknown colour character "${ch}"`);
    });
  }
}

// music
const NOTE = /^[A-G]#?[0-8]$/;
const music = new Set();
for (const f of list('content/music')) {
  const m = read(f);
  if (!validateMusic(m)) { schemaErrors(f, validateMusic); continue; }
  music.add(m.id);
  const lens = m.channels.map((c) => c.notes.trim().split(/\s+/).length);
  if (new Set(lens).size > 1) err(f, `all channels need the same number of steps (got ${lens.join(', ')})`);
  m.channels.forEach((c, i) => {
    for (const tok of c.notes.trim().split(/\s+/)) {
      const ok = c.wave === 'drums' ? /^[xsh.]$/.test(tok) : tok === '.' || tok === '-' || NOTE.test(tok);
      if (!ok) err(f, `channel ${i}: invalid step "${tok}"`);
    }
  });
}

// bosses
const bosses = new Map();
for (const f of list('content/bosses')) {
  const b = read(f);
  if (!validateBoss(b)) { schemaErrors(f, validateBoss); continue; }
  bosses.set(b.id, b);
  needKey(f, b.name);
  for (const arr of Object.values(b.lines)) for (const k of arr) needKey(f, k);
  if (b.music && !music.has(b.music)) err(f, `unknown music "${b.music}"`);
  for (const sp of [b.sprites.boss, b.sprites.minion].filter(Boolean)) if (!sprites.has(sp)) err(f, `unknown sprite "${sp}"`);
  for (const v of b.sprites.minionVariants ?? []) {
    const ms = sprites.get(b.sprites.minion);
    if (v !== 'base' && ms && !(ms.variants ?? {})[v]) err(f, `sprite "${b.sprites.minion}" has no variant "${v}"`);
  }
}

// hazards
const hazards = new Map();
for (const f of list('content/hazards')) {
  const h = read(f);
  if (!validateHazard(h)) {
    for (const e of validateHazard.errors) err(f, `${e.instancePath || '/'} ${e.message}`);
    continue;
  }
  if (hazards.has(h.id)) err(f, `duplicate hazard id "${h.id}"`);
  hazards.set(h.id, h);
  needKey(f, h.name);
  needKey(f, h.label);
  if (h.sprite && !sprites.has(h.sprite)) err(f, `unknown sprite "${h.sprite}"`);
  for (const arr of Object.values(h.lines ?? {})) for (const k of arr) needKey(f, k);
}

// chunks
const legendFile = 'content/chunk-legend.json';
const legend = read(legendFile);
if (!validateLegend(legend)) schemaErrors(legendFile, validateLegend);
for (const [ch, cell] of Object.entries(legend.cells ?? {})) if (!hazards.has(cell.hazard)) err(legendFile, `"${ch}": unknown hazard "${cell.hazard}"`);
const LANES = legend.lanes ?? 4;
const PATH_LANES = new Set(legend.pathLanes ?? [...Array(LANES).keys()]);
const chunks = new Map();
for (const f of list('content/chunks')) {
  const c = read(f);
  if (!validateChunk(c)) { schemaErrors(f, validateChunk); continue; }
  if (chunks.has(c.id)) err(f, `duplicate chunk id "${c.id}"`);
  chunks.set(c.id, c);
  // free[r] = set of lanes in row r a runner can stand in (not covered by something solid)
  const free = [];
  c.rows.forEach((raw, r) => {
    const row = raw.startsWith('=') ? raw.slice(1) : raw;
    if (row.length !== LANES) { err(f, `row ${r} "${raw}" must have ${LANES} cells (one per lane)`); return; }
    const solid = new Set();
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      const cell = legend.cells?.[ch];
      if (!cell) { err(f, `row ${r}: "${ch}" is not in ${legendFile}`); continue; }
      const span = cell.span ?? 1;
      if (cell.lanes && !cell.lanes.includes(i)) err(f, `row ${r}: "${ch}" can only go in lane(s) ${cell.lanes.join(', ')}`);
      if (i + span > LANES) err(f, `row ${r}: "${ch}" spans ${span} lanes and runs off the street`);
      for (let k = 1; k < span; k++) if (row[i + k] && row[i + k] !== '.') err(f, `row ${r}: lane ${i + k} is covered by "${ch}" and must be '.'`);
      if (cell.solid) for (let k = 0; k < span; k++) solid.add(i + k);
    }
    free.push(new Set([...Array(LANES).keys()].filter((l) => PATH_LANES.has(l) && !solid.has(l))));
  });
  // There must be a way through: from the nearest row to the farthest, moving at most one lane per row.
  if (free.length === c.rows.length) {
    let reach = new Set(free[free.length - 1]);
    for (let r = free.length - 2; r >= 0 && reach.size; r--) {
      const next = new Set();
      for (const l of reach) for (const n of [l - 1, l, l + 1]) if (free[r].has(n)) next.add(n);
      reach = next;
    }
    if (!reach.size) err(f, 'there is no way through this chunk on the sidewalk/parking lanes (moving at most one lane per row)');
  }
}

// levels
const orders = new Set();
for (const f of list('content/levels')) {
  const lv = read(f);
  if (!validateLevel(lv)) {
    for (const e of validateLevel.errors) err(f, `${e.instancePath || '/'} ${e.message}`);
    continue;
  }
  if (orders.has(lv.order)) err(f, `duplicate level order ${lv.order}`);
  orders.add(lv.order);
  needKey(f, lv.day);
  needKey(f, lv.zone);
  for (const key of ['start', 'idle', 'bossStart', 'bossWon', 'bossLost']) for (const k of lv.narration?.[key] ?? []) needKey(f, k);
  if (lv.lanes.length !== LANES) err(f, `levels currently need exactly ${LANES} lanes`);
  for (const id of [...(lv.chunks.start ?? []), ...(Array.isArray(lv.chunks.pool) ? lv.chunks.pool : [])]) if (!chunks.has(id)) err(f, `unknown chunk "${id}"`);
  if (lv.chunks.gapRows[1] < lv.chunks.gapRows[0]) err(f, 'chunks.gapRows[1] must be >= gapRows[0]');
  if (lv.speed.max < lv.speed.start) err(f, 'speed.max must be >= speed.start');
  for (const tr of lv.traffic ?? []) {
    if (!hazards.has(tr.hazard)) err(f, `unknown traffic hazard "${tr.hazard}"`);
    for (const l of tr.lanes) if (l >= LANES) err(f, `traffic lane ${l} does not exist`);
    if (tr.every[1] < tr.every[0]) err(f, `traffic ${tr.hazard}: every[1] must be >= every[0]`);
  }
  for (const fl of lv.chunks.fillers ?? []) {
    if (!hazards.has(fl.hazard)) err(f, `unknown filler hazard "${fl.hazard}"`);
    if (fl.lane >= LANES) err(f, `filler lane ${fl.lane} does not exist`);
  }
  if (lv.music && !music.has(lv.music)) err(f, `unknown music "${lv.music}"`);
  if (lv.boss) {
    if (!bosses.has(lv.boss.id)) err(f, `unknown boss "${lv.boss.id}"`);
    if (lv.boss.at >= lv.length) err(f, 'boss.at must be before the end of the level');
  }
  if (lv.deadlineClock <= lv.startClock) err(f, 'deadlineClock must be after startClock');
}

if (errors.length) {
  console.error(`✗ Content validation failed (${errors.length}):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log(`✓ Content OK — ${hazards.size} hazards, ${chunks.size} chunks, ${bosses.size} bosses, ${orders.size} levels, ${sprites.size} sprites, ${music.size} tracks, ${langNames.length} languages, ${allKeys.size} strings.`);
