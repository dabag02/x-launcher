/**
 * v3.3.18-dev.4 — template delle presentazioni (CHANGELOG-20, piano delle presentazioni, step 2).
 *
 * Un template è una cartella con un `template.json` (e, facoltativi, un font e un brano):
 *   standard        <progetto>/assets/slideshow-templates/<id>/          (classico, dinamico, cinema)
 *   personalizzati  ~/.local/share/x-launcher/slideshow-templates/<id>/  (sola lettura qui; step 4: Dashboard)
 *
 * Regola di sicurezza del piano: un template SCEGLIE da elenchi e numeri controllati, non scrive mai
 * un filtro ffmpeg. Qui si controlla tutto: chiavi sconosciute, tipi, intervalli, colori, nomi delle
 * transizioni, file solo dentro la cartella del template (percorso reale), dimensione del json.
 * Un template non valido non si usa e la lista lo riporta con gli errori (per chi lo sta scrivendo).
 *
 * Formato (versione 1) — tutte le chiavi tranne `name` sono facoltative:
 * {
 *   "version": 1,
 *   "name": { "it": "Classico", "en": "Classic" },             // oppure una stringa
 *   "description": { "it": "…", "en": "…" },
 *   "transitions": ["fade"],            // usate a giro; nomi xfade dell'elenco TRANSITIONS
 *   "transitionS": 0.8,                 // 0.2–1.5 s (accorciata se la slide è breve)
 *   "motion": "zoom",                   // zoom | pan | none
 *   "zoom": 0.06,                       // 0–0.15 (pan: margine dello scorrimento)
 *   "look": { "saturation": 1, "brightness": 0, "warmth": 0, "letterbox": false },
 *                                       // 0.3–1.6, -0.3–0.3, -0.3–0.3, bande 2.39:1
 *   "title": {
 *     "layout": "center",               // center | side | cinema
 *     "font": "NotoSans-BlackItalic.ttf",   // font di assets/fonts o un .ttf/.otf nella cartella del template
 *     "subFont": "NotoSans-Regular.ttf",
 *     "color": "#ffffff", "subColor": "#ffffff", "accent": "#2b7fff",
 *     "blur": 24,                       // 0–60, sfocatura del fondo (risoluzione doppia)
 *     "darken": -0.25,                  // -0.6–0
 *     "shadow": true
 *   },
 *   "fadeOutS": 1.0,                    // 0–2 s, dissolvenza al nero finale
 *   "music": "brano.ogg",               // facoltativo: brano predefinito nella cartella del template
 *   "credits": { "it": "…", "en": "…" } // facoltativo: crediti del brano (v3.3.18-dev.5)
 * }
 * v3.3.18-dev.5 — un brano indicato ma assente NON rende il template inutilizzabile: il template si usa
 * senza musica e la lista lo segnala in `warnings` (i brani standard li copia l'utente, vedi CREDITS.md).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

export const TRANSITIONS = [
  'fade', 'fadeblack', 'fadewhite', 'dissolve',
  'slideleft', 'slideright', 'slideup', 'slidedown',
  'smoothleft', 'smoothright', 'smoothup', 'smoothdown',
  'wipeleft', 'wiperight', 'wipeup', 'wipedown',
  'circleopen', 'circleclose', 'radial', 'hblur', 'zoomin', 'squeezeh', 'squeezev', 'diagtl',
] as const;
export type TransitionName = typeof TRANSITIONS[number];

export type SlideshowTemplate = {
  id: string; dir: string; builtIn: boolean;
  name: Record<string, string>; description: Record<string, string>;
  transitions: TransitionName[]; transitionS: number;
  motion: 'zoom' | 'pan' | 'none'; zoom: number;
  look: { saturation: number; brightness: number; warmth: number; letterbox: boolean };
  title: {
    layout: 'center' | 'side' | 'cinema';
    font: string; subFont: string;           // percorsi reali
    color: string; subColor: string; accent: string;   // 0xRRGGBB
    blur: number; darken: number; shadow: boolean;
  };
  fadeOutS: number;
  music: string | null;                      // percorso reale o null
  credits: Record<string, string>;
  warnings: string[];
};

export type TemplateListItem = { id: string; builtIn: boolean; name: Record<string, string>; description: Record<string, string>; hasMusic: boolean; credits?: Record<string, string>; errors?: string[]; warnings?: string[]; dir?: string };

export const BUILTIN_DIR = path.join(process.cwd(), 'assets', 'slideshow-templates');
export const USER_DIR = path.join(os.homedir(), '.local', 'share', 'x-launcher', 'slideshow-templates');
const FONTS_DIR = path.join(process.cwd(), 'assets', 'fonts');
const ID_RX = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const COLOR_RX = /^#[0-9a-fA-F]{6}$/;
const FILE_RX = /^[^/\\\u0000]{1,120}$/;
const MAX_JSON = 16 * 1024;
const TOP_KEYS = ['version', 'name', 'description', 'transitions', 'transitionS', 'motion', 'zoom', 'look', 'title', 'fadeOutS', 'music', 'credits'];
const LOOK_KEYS = ['saturation', 'brightness', 'warmth', 'letterbox'];
const TITLE_KEYS = ['layout', 'font', 'subFont', 'color', 'subColor', 'accent', 'blur', 'darken', 'shadow'];

function realInside(dir: string, rel: string): string | null {
  try {
    const root = fs.realpathSync(dir);
    const real = fs.realpathSync(path.join(dir, rel));
    return real.startsWith(root + path.sep) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

/** Legge e controlla un template. Restituisce il template o l'elenco degli errori. */
export function loadTemplate(dir: string, id: string, builtIn: boolean): { ok: true; tpl: SlideshowTemplate } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  let raw: unknown;
  try {
    const file = path.join(dir, 'template.json');
    const st = fs.lstatSync(file);
    if (!st.isFile()) return { ok: false, errors: ['template.json non è un file normale'] };
    if (st.size > MAX_JSON) return { ok: false, errors: [`template.json troppo grande (massimo ${MAX_JSON / 1024} KB)`] };
    raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    return { ok: false, errors: [`template.json illeggibile: ${e instanceof Error ? e.message : String(e)}`] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['template.json deve contenere un oggetto'] };
  const j = raw as Record<string, unknown>;

  const unknownKeys = (obj: Record<string, unknown>, allowed: string[], where: string) => {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) errors.push(`chiave sconosciuta ${where}${k}`);
  };
  const num = (v: unknown, def: number, min: number, max: number, key: string): number => {
    if (v === undefined) return def;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) { errors.push(`${key}: numero fra ${min} e ${max}`); return def; }
    return v;
  };
  const bool = (v: unknown, def: boolean, key: string): boolean => {
    if (v === undefined) return def;
    if (typeof v !== 'boolean') { errors.push(`${key}: true o false`); return def; }
    return v;
  };
  const color = (v: unknown, def: string, key: string): string => {
    const c = v === undefined ? def : v;
    if (typeof c !== 'string' || !COLOR_RX.test(c)) { errors.push(`${key}: colore #rrggbb`); return `0x${def.slice(1)}`; }
    return `0x${c.slice(1).toLowerCase()}`;
  };
  const text = (v: unknown, key: string, required: boolean): Record<string, string> => {
    if (v === undefined && !required) return {};
    if (typeof v === 'string' && v.trim() && v.length <= 80) return { it: v.trim(), en: v.trim() };
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const out: Record<string, string> = {};
      for (const [lang, s] of Object.entries(v as Record<string, unknown>)) {
        if (!/^[a-z]{2}$/.test(lang) || typeof s !== 'string' || !s.trim() || s.length > 160) { errors.push(`${key}.${lang}: testo non valido`); continue; }
        out[lang] = s.trim();
      }
      if (Object.keys(out).length) return out;
    }
    errors.push(`${key}: testo o { "it": …, "en": … }`);
    return {};
  };
  const font = (v: unknown, def: string, key: string): string => {
    const name = v === undefined ? def : v;
    if (typeof name !== 'string' || !FILE_RX.test(name) || !/\.(ttf|otf)$/i.test(name)) { errors.push(`${key}: nome di un file .ttf/.otf`); return path.join(FONTS_DIR, def); }
    const inTpl = realInside(dir, name);
    if (inTpl) return inTpl;
    const shared = realInside(FONTS_DIR, name);
    if (shared) return shared;
    errors.push(`${key}: ${name} non trovato né nella cartella del template né in assets/fonts`);
    return path.join(FONTS_DIR, def);
  };

  unknownKeys(j, TOP_KEYS, '');
  if (j.version !== undefined && j.version !== 1) errors.push('version: solo 1');
  const name = text(j.name, 'name', true);
  const description = text(j.description, 'description', false);

  let transitions: TransitionName[] = ['fade'];
  if (j.transitions !== undefined) {
    if (!Array.isArray(j.transitions) || !j.transitions.length || j.transitions.length > 8) errors.push('transitions: elenco di 1–8 nomi');
    else {
      const bad = j.transitions.filter(t => !(TRANSITIONS as readonly unknown[]).includes(t));
      if (bad.length) errors.push(`transitions: nomi non ammessi ${bad.map(String).join(', ')} (ammessi: ${TRANSITIONS.join(', ')})`);
      else transitions = j.transitions as TransitionName[];
    }
  }
  const transitionS = num(j.transitionS, 0.8, 0.2, 1.5, 'transitionS');
  let motion: SlideshowTemplate['motion'] = 'zoom';
  if (j.motion !== undefined) {
    if (j.motion === 'zoom' || j.motion === 'pan' || j.motion === 'none') motion = j.motion;
    else errors.push('motion: zoom, pan o none');
  }
  const zoom = num(j.zoom, 0.06, 0, 0.15, 'zoom');

  const lookRaw = (j.look ?? {}) as Record<string, unknown>;
  if (typeof lookRaw !== 'object' || Array.isArray(lookRaw)) errors.push('look: oggetto');
  else unknownKeys(lookRaw, LOOK_KEYS, 'look.');
  const look = {
    saturation: num(lookRaw.saturation, 1, 0.3, 1.6, 'look.saturation'),
    brightness: num(lookRaw.brightness, 0, -0.3, 0.3, 'look.brightness'),
    warmth: num(lookRaw.warmth, 0, -0.3, 0.3, 'look.warmth'),
    letterbox: bool(lookRaw.letterbox, false, 'look.letterbox'),
  };

  const tRaw = (j.title ?? {}) as Record<string, unknown>;
  if (typeof tRaw !== 'object' || Array.isArray(tRaw)) errors.push('title: oggetto');
  else unknownKeys(tRaw, TITLE_KEYS, 'title.');
  let layout: SlideshowTemplate['title']['layout'] = 'center';
  if (tRaw.layout !== undefined) {
    if (tRaw.layout === 'center' || tRaw.layout === 'side' || tRaw.layout === 'cinema') layout = tRaw.layout;
    else errors.push('title.layout: center, side o cinema');
  }
  const title = {
    layout,
    font: font(tRaw.font, 'NotoSans-BlackItalic.ttf', 'title.font'),
    subFont: font(tRaw.subFont, 'NotoSans-Regular.ttf', 'title.subFont'),
    color: color(tRaw.color, '#ffffff', 'title.color'),
    subColor: color(tRaw.subColor, '#ffffff', 'title.subColor'),
    accent: color(tRaw.accent, '#2b7fff', 'title.accent'),
    blur: num(tRaw.blur, 24, 0, 60, 'title.blur'),
    darken: num(tRaw.darken, -0.25, -0.6, 0, 'title.darken'),
    shadow: bool(tRaw.shadow, true, 'title.shadow'),
  };
  const fadeOutS = num(j.fadeOutS, 1, 0, 2, 'fadeOutS');
  const warnings: string[] = [];
  let music: string | null = null;
  if (j.music !== undefined && j.music !== null) {
    if (typeof j.music !== 'string' || !FILE_RX.test(j.music) || !/\.(mp3|ogg|oga|opus|flac|m4a|wav)$/i.test(j.music)) errors.push('music: nome di un file audio nella cartella del template');
    else { music = realInside(dir, j.music); if (!music) warnings.push(`brano ${j.music} assente nella cartella del template: senza musica predefinita`); }
  }
  const credits = text(j.credits, 'credits', false);
  if (errors.length) return { ok: false, errors };
  return { ok: true, tpl: { id, dir, builtIn, name, description, transitions, transitionS, motion, zoom, look, title, fadeOutS, music, credits, warnings } };
}

function scan(root: string, builtIn: boolean): { id: string; dir: string; builtIn: boolean }[] {
  let ents: fs.Dirent[] = [];
  try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { return []; }
  return ents.filter(e => e.isDirectory() && ID_RX.test(e.name)).map(e => ({ id: e.name, dir: path.join(root, e.name), builtIn }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

const BUILTIN_ORDER = ['classico', 'dinamico', 'cinema'];

/** Tutti i template, standard prima (in quell'ordine), con gli errori di quelli non validi. */
export function listTemplates(): TemplateListItem[] {
  const rank = (id: string) => { const i = BUILTIN_ORDER.indexOf(id); return i < 0 ? 99 : i; };
  const builtins = scan(BUILTIN_DIR, true).sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
  const ids = new Set(builtins.map(b => b.id));
  const out: TemplateListItem[] = [];
  for (const c of [...builtins, ...scan(USER_DIR, false)]) {
    if (!c.builtIn && ids.has(c.id)) { out.push({ id: c.id, builtIn: false, name: { it: c.id, en: c.id }, description: {}, hasMusic: false, errors: ['stesso nome di un template standard: rinomina la cartella'], dir: c.dir }); continue; }
    const r = loadTemplate(c.dir, c.id, c.builtIn);
    if (r.ok === false) out.push({ id: c.id, builtIn: c.builtIn, name: { it: c.id, en: c.id }, description: {}, hasMusic: false, errors: r.errors, dir: c.dir });
    else out.push({
      id: c.id, builtIn: c.builtIn, name: r.tpl.name, description: r.tpl.description, hasMusic: !!r.tpl.music, dir: c.dir,
      ...(r.tpl.music && Object.keys(r.tpl.credits).length ? { credits: r.tpl.credits } : {}),
      ...(r.tpl.warnings.length ? { warnings: r.tpl.warnings } : {}),
    });
  }
  return out;
}

/** Template valido per id (gli standard hanno la precedenza), o il motivo per cui non si può usare. */
export function getTemplate(id: unknown): { ok: true; tpl: SlideshowTemplate } | { ok: false; message: string } {
  const want = id === undefined || id === null || id === '' ? 'classico' : id;
  if (typeof want !== 'string' || !ID_RX.test(want)) return { ok: false, message: 'Nome del template non valido.' };
  for (const [root, builtIn] of [[BUILTIN_DIR, true], [USER_DIR, false]] as const) {
    const dir = path.join(root, want);
    try { if (!fs.statSync(dir).isDirectory()) continue; } catch { continue; }
    const r = loadTemplate(dir, want, builtIn);
    if (r.ok === false) return { ok: false, message: `Template «${want}» non valido: ${r.errors.join('; ')}` };
    return r;
  }
  return { ok: false, message: `Template «${want}» non trovato.` };
}

// ---------------------------------------------------------------------------
// v3.4.28-dev.1 — gestione dei template personalizzati dalla Dashboard (step 4)
// ---------------------------------------------------------------------------
// Si scrive solo dentro USER_DIR, in cartelle normali (niente link simbolici) con un nome valido.
// Duplica: copia template.json (col nome «<nome> (copia)») e i file che il template usa (font, brano)
// in una cartella nuova <id>-copia, -copia-2…; il resto della cartella d'origine non si copia.
// Rinomina: cambia solo "name" nel template.json, il resto resta com'è. Elimina: solo personalizzati.

function userTemplateDir(id: unknown): string | null {
  if (typeof id !== 'string' || !ID_RX.test(id)) return null;
  const dir = path.join(USER_DIR, id);
  try {
    const st = fs.lstatSync(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) return null;
    const root = fs.realpathSync(USER_DIR);
    return fs.realpathSync(dir) === path.join(root, id) ? dir : null;
  } catch {
    return null;
  }
}

export function duplicateTemplate(id: unknown): { ok: true; id: string } | { ok: false; message: string } {
  const src = getTemplate(id);
  if (src.ok === false) return { ok: false, message: src.message };
  const t = src.tpl;
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(fs.readFileSync(path.join(t.dir, 'template.json'), 'utf-8')); }
  catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
  const base = `${t.id.replace(/-copia(-\d+)?$/, '')}-copia`.slice(0, 41);
  fs.mkdirSync(USER_DIR, { recursive: true, mode: 0o700 });
  let nid = base;
  for (let i = 2; fs.existsSync(path.join(USER_DIR, nid)) || fs.existsSync(path.join(BUILTIN_DIR, nid)); i++) nid = `${base}-${i}`.slice(0, 41);
  const dst = path.join(USER_DIR, nid);
  fs.mkdirSync(dst, { mode: 0o700 });
  const suffix = { it: ' (copia)', en: ' (copy)' } as Record<string, string>;
  const name: Record<string, string> = {};
  for (const [lang, v] of Object.entries(t.name)) name[lang] = `${v}${suffix[lang] ?? ' (copia)'}`.slice(0, 80);
  raw.name = name;
  // i file del template d'origine (font e brano nella sua cartella) vengono con la copia
  for (const p of [t.title.font, t.title.subFont, t.music]) {
    if (p && path.dirname(p) === fs.realpathSync(t.dir)) fs.copyFileSync(p, path.join(dst, path.basename(p)));
  }
  fs.writeFileSync(path.join(dst, 'template.json'), JSON.stringify(raw, null, 2) + '\n', { mode: 0o600 });
  return { ok: true, id: nid };
}

export function renameTemplate(id: unknown, value: unknown, lang: unknown): { ok: true } | { ok: false; message: string } {
  const dir = userTemplateDir(id);
  if (!dir) return { ok: false, message: 'Solo i template personalizzati si possono rinominare.' };
  const v = typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (!v) return { ok: false, message: 'Nome vuoto.' };
  const file = path.join(dir, 'template.json');
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, unknown>;
    const l = lang === 'en' ? 'en' : 'it';
    const prev = raw.name && typeof raw.name === 'object' && !Array.isArray(raw.name) ? raw.name as Record<string, string> : {};
    raw.name = { ...prev, [l]: v };
    fs.writeFileSync(`${file}.part`, JSON.stringify(raw, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(`${file}.part`, file);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export function deleteTemplate(id: unknown): { ok: true } | { ok: false; message: string } {
  const dir = userTemplateDir(id);
  if (!dir) return { ok: false, message: 'Solo i template personalizzati si possono eliminare.' };
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: true };
}

/** Cartella di un template personalizzato (per mostrarla a chi vuole modificarne il template.json). */
export function templateFolder(id: string, builtIn: boolean): string {
  return path.join(builtIn ? BUILTIN_DIR : USER_DIR, id);
}
