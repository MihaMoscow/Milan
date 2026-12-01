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
  for (const arr of Object.values(h.lines ?? {})) for (const k of arr) needKey(f, k);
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
  for (const k of lv.narration?.start ?? []) needKey(f, k);
  if (lv.deadlineClock <= lv.startClock) err(f, 'deadlineClock must be after startClock');
  const lanes = new Set(lv.lanes.map((l) => l.id));
  for (const l of lv.lanes) if (l.to <= l.from) err(f, `lane "${l.id}" has to <= from`);
  if (!lv.lanes.some((l) => l.walkable)) err(f, 'at least one lane must be walkable');
  for (const s of [...lv.spawns, ...(lv.random ?? [])]) {
    if (!hazards.has(s.hazard)) err(f, `unknown hazard "${s.hazard}"`);
    if (s.lane && !lanes.has(s.lane)) err(f, `unknown lane "${s.lane}"`);
  }
  for (const s of lv.spawns) {
    if (s.x === undefined && !s.lane) err(f, `spawn at ${s.at} needs "x" or "lane"`);
    if (s.at > lv.length) err(f, `spawn at ${s.at} is beyond level length ${lv.length}`);
  }
  for (const r of lv.random ?? []) if (r.every[1] < r.every[0]) err(f, `random ${r.hazard}: every[1] must be >= every[0]`);
}

if (errors.length) {
  console.error(`✗ Content validation failed (${errors.length}):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log(`✓ Content OK — ${hazards.size} hazards, ${orders.size} levels, ${langNames.length} languages, ${allKeys.size} strings.`);
