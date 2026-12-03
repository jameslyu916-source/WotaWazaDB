import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';

const root = new URL('../docs/api/v1/', import.meta.url);
const unique = values => [...new Set(values.filter(Boolean))];
const personNames = JSON.parse(readFileSync(new URL('./person-names.json',import.meta.url)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function write(relative, data) {
  const bytes = JSON.stringify(data) + '\n';
  writeFileSync(new URL(relative, root), bytes);
  return digest(bytes);
}

function startSeconds(url) {
  const u = new URL(url);
  const time = u.searchParams.get('t') ?? u.searchParams.get('start') ??
    new URLSearchParams(u.hash.slice(1)).get('t');
  if (!time) return null;
  if (/^\d+(\.\d+)?s?$/.test(time)) return parseFloat(time);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(time);
  return match ? Number(match[1] || 0)*3600 + Number(match[2] || 0)*60 + Number(match[3] || 0) : null;
}

function addVideo(record, video) {
  if (!record.videos.some(v => v.url === video.url)) {
    record.videos.push({url: video.url, startSeconds: startSeconds(video.url), locator: video.locator || null, performer: video.performer || null});
  }
}

function detail(entry) {
  return {
    id: entry.id, name: entry.name, reading: entry.reading || null,
    aliases: [...entry.aliases], creators: [...entry.creators],
    honke: entry.honke ? [entry.honke] : [], personAliases: entry.personAliases || {},
    videos: [], sources: (entry.sources || []).map(s => s.url),
    creationDate: entry.creation?.date || null
  };
}

export function buildApi(entries, rows) {
  const records = new Map();
  const curated = new Map(entries.map(e => [e.id, e]));
  const pending = new Set(entries.filter(e => e.status !== 'approved').map(e => e.id));
  for (const e of entries.filter(e => e.status === 'approved')) {
    const record = detail(e);
    for (const v of e.videos) addVideo(record, v);
    records.set(e.id, record);
  }
  for (const row of rows) {
    const id = row.target || row.id;
    if (pending.has(id)) continue;
    if (!records.has(id)) records.set(id, detail({...row, id, honke: null}));
    const r = records.get(id);
    r.aliases = unique([...r.aliases, row.name, ...row.aliases]).filter(n => n !== r.name);
    r.reading ||= row.reading || null;
    r.sources = unique([...r.sources, row.source]);
    // Curated attribution takes precedence over imported credits.
    if (!curated.get(id)?.creators.length) {
      r.creators = unique([...r.creators, ...row.creators]);
    }
    if (!curated.get(id)?.honke) r.honke = unique([...r.honke, row.honke]);
    for (const url of row.videos) addVideo(r, {url});
  }

  mkdirSync(new URL('entries/', root), {recursive: true});
  const skills = [];
  const people = Object.create(null);
  for (const r of records.values()) {
    for (const credit of [...r.honke,...r.creators,...r.videos.map(v=>v.performer)].filter(Boolean)) {
      for (const n of credit.split(/\s*[&⧸]\s*/)) {
        if(personNames[n]) r.personAliases[n]=unique([...(r.personAliases[n]||[]),...personNames[n]]);
      }
    }
    if (!/^[wht]\d+$/.test(r.id)) throw Error('Unexpected public ID: ' + r.id);
    const revision = write('entries/' + r.id + '.json', r);
    skills.push({id:r.id, name:r.name, aliases:r.aliases, reading:r.reading, revision});
    for (const [role, names] of [['honke', r.honke], ['creator', r.creators], ['performer', unique(r.videos.map(v => v.performer))]]) {
      for (const name of names) {
        for (const alias of unique([name,...name.split(/\s*[&⧸]\s*/).flatMap(n=>[n,...(r.personAliases[n]||[])])])) {
          (people[alias] ||= []).push({id:r.id, role, credit:name});
        }
      }
    }
  }
  for (const item of readdirSync(new URL('entries/', root))) {
    if (/^[wht]\d+\.json$/.test(item) && !records.has(item.slice(0,-5))) {
      unlinkSync(new URL('entries/' + item, root));
    }
  }
  const hanPairs = readFileSync(new URL('./han-pairs.txt',import.meta.url),'utf8').trim();
  const version = write('index.json', {skills, people, hanPairs});
  write('version.json', {schemaVersion:1, version, count:skills.length, index:'index.json'});
}
