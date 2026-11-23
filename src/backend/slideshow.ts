/**
 * v3.3.18-dev.3 — presentazioni automatiche degli screenshot (CHANGELOG-20, «Piano — presentazioni
 * automatiche», step 1: generatore nel demone, un template fisso, 16:9 e 9:16, prova dal terminale).
 *
 * Una presentazione è una clip come le altre: da v3.4.28-dev.1 finisce direttamente fra le clip salvate del gioco
 * (multimedia/<gioco>/Clip/<data_ora>.mp4), quindi eredita visore, durata, condivisione e filigrana.
 *
 * Durata (decisione dell'utente): 7, 15, 30 o 45 s per l'intera presentazione, titolo e transizioni compresi.
 *   - slide del titolo: 1,5 s nella presentazione da 7 s, 3 s nelle altre;
 *   - il tempo che resta si divide in parti uguali fra gli screenshot, minimo 2 s per slide: oltre, entrano
 *     solo i primi (planSlideshow dice quanti ne restano fuori);
 *   - transizioni lunghe al massimo un terzo della slide;
 *   - musica tagliata alla durata, con dissolvenza finale; senza musica, traccia audio muta.
 *
 * Costruzione (un solo comando ffmpeg, scritto qui: nessun filtro arriva dall'esterno):
 *   ogni slide è un'immagine ingrandita al doppio dell'uscita e animata con zoompan (zoom lento,
 *   alternato dentro/fuori; il doppio della risoluzione evita i tremolii dello zoom), le slide si
 *   uniscono con xfade, il titolo si scrive dopo lo zoom (resta nitido e fermo). 9:16: lo screenshot
 *   intero al centro su un fondo fatto dallo stesso screenshot sfocato.
 * Testi: titolo e sottotitolo passano da file (textfile, expansion=none), mai dentro il filtro.
 *
 * v3.3.18-dev.4 (step 2) — l'aspetto viene dai template (slideshowTemplates.ts: classico, dinamico,
 * cinema e quelli personalizzati), controllati prima dell'uso: transizioni a giro, movimento (zoom,
 * scorrimento, fermo), colore (saturazione, luminosità, calore), bande 2.39:1, impaginazione del titolo
 * (centrato, pannello laterale/fascia in basso, cinema), dissolvenza finale, brano predefinito.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawn, execFileSync } from 'child_process';
import { writeLog } from './logger';
import * as db from './db';
import { notificationEngine } from './notificationEngine';
import { MEDIA_DIR, freeTimestampName, readFolderMeta, resolveSavedMedia, writeClipMeta } from './mediaLibrary';
import { getTemplate, type SlideshowTemplate } from './slideshowTemplates';

export const SLIDESHOW_DURATIONS = [7, 15, 30, 45] as const;
export type SlideshowFormat = '16:9' | '9:16';
const FPS = 30;
const MIN_SLIDE_S = 2;
const MAX_IMAGES = 40;
const TITLE_MAX = 60;
const MUSIC_EXT_RX = /\.(mp3|flac|ogg|oga|opus|m4a|aac|wav)$/i;

// ---------------------------------------------------------------------------
// Piano: quanti screenshot entrano e quanto dura ciascuno
// ---------------------------------------------------------------------------

export type SlideshowPlan = { duration: number; titleS: number; included: number; excluded: number; perSlide: number; transitionS: number };

export function planSlideshow(count: number, duration: number, maxTransitionS = 0.8): SlideshowPlan | null {
  if (!(SLIDESHOW_DURATIONS as readonly number[]).includes(duration) || count < 1) return null;
  const titleS = duration <= 7 ? 1.5 : 3;
  const maxImages = Math.max(1, Math.floor((duration - titleS) / MIN_SLIDE_S));
  const included = Math.min(count, maxImages);
  const perSlide = (duration - titleS) / included;
  const transitionS = Math.min(maxTransitionS, perSlide / 3, titleS / 3);
  return { duration, titleS, included, excluded: count - included, perSlide, transitionS };
}

// ---------------------------------------------------------------------------
// Musica locale: solo file dentro la cartella Musica dell'utente (xdg-user-dir MUSIC)
// ---------------------------------------------------------------------------

export function musicDir(): string | null {
  const home = os.homedir();
  const cands: string[] = [];
  try {
    const r = execFileSync('xdg-user-dir', ['MUSIC'], { encoding: 'utf-8', timeout: 3000 }).trim();
    if (r && r !== home) cands.push(r);
  } catch { /* comando assente: sotto */ }
  try {
    const m = fs.readFileSync(path.join(home, '.config', 'user-dirs.dirs'), 'utf-8').match(/XDG_MUSIC_DIR\s*=\s*"([^"]+)"/);
    if (m) { const r = m[1].replace(/^\$HOME/, home); if (r !== home) cands.push(r); }
  } catch { /* nessuna configurazione */ }
  cands.push(path.join(home, 'Musica'), path.join(home, 'Music'));
  for (const c of cands) {
    try { if (fs.statSync(c).isDirectory()) return fs.realpathSync(c); } catch { /* prossima */ }
  }
  return null;
}

/** Brani della cartella Musica, sottocartelle comprese (percorsi relativi), al massimo 2000. */
export function listMusic(): { dir: string | null; tracks: string[] } {
  const dir = musicDir();
  if (!dir) return { dir: null, tracks: [] };
  const out: string[] = [];
  const walk = (rel: string, depth: number) => {
    if (depth > 6 || out.length >= 2000) return;
    let ents: fs.Dirent[] = [];
    try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r, depth + 1);
      else if (e.isFile() && MUSIC_EXT_RX.test(e.name)) { out.push(r); if (out.length >= 2000) return; }
    }
  };
  walk('', 0);
  return { dir, tracks: out };
}

/** Percorso reale di un brano (relativo alla cartella Musica), solo se ci sta davvero dentro.
 * v3.3.18-dev.8 — esportata anche per l'anteprima dei brani nella Dashboard. */
export function resolveMusic(rel: unknown): string | null {
  if (typeof rel !== 'string' || !rel || rel.includes('\u0000') || !MUSIC_EXT_RX.test(rel)) return null;
  const dir = musicDir();
  if (!dir) return null;
  try {
    const real = fs.realpathSync(path.join(dir, rel));
    if (!real.startsWith(dir + path.sep) || !fs.statSync(real).isFile()) return null;
    return real;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Lavoro in corso (uno alla volta)
// ---------------------------------------------------------------------------

export type SlideshowJob = {
  id: string; state: 'running' | 'done' | 'error' | 'cancelled';
  progress: number; startedAt: number; endedAt?: number;
  gameTitle: string; title: string; template: string; format: SlideshowFormat; plan: SlideshowPlan;
  credits?: string;            // crediti del brano del template (nella lingua scelta), se usato
  file?: string; folder?: string; error?: string;   // file: nome della clip salvata in multimedia/<folder>/Clip/
};
let job: (SlideshowJob & { abort: AbortController }) | null = null;

export function slideshowStatus(): SlideshowJob | null {
  if (!job) return null;
  const { abort: _a, ...pub } = job;
  return pub;
}

export function cancelSlideshow(): boolean {
  if (!job || job.state !== 'running') return false;
  job.abort.abort();
  return true;
}

function cleanTitle(v: unknown, fallback: string): string {
  const s = typeof v === 'string' ? v : '';
  const t = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return (t || fallback).slice(0, TITLE_MAX);
}

function dateLine(mtimes: number[], lang: string): string {
  const loc = lang === 'en' ? 'en-GB' : 'it-IT';
  const f = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' });
  const a = new Date(Math.min(...mtimes)); const b = new Date(Math.max(...mtimes));
  try { return a.toDateString() === b.toDateString() ? f.format(a) : f.formatRange(a, b); }
  catch { return f.format(b); }
}

type Body = { folder?: unknown; images?: unknown; format?: unknown; duration?: unknown; title?: unknown; music?: unknown; template?: unknown; lang?: unknown };

/**
 * Avvia una presentazione. Controlla tutto prima di partire (cartella, screenshot, durata, formato,
 * musica) e risponde subito con il piano; il lavoro continua in background (slideshowStatus()).
 */
export function startSlideshow(body: Body, onDone?: () => void):
  { success: true; id: string; plan: SlideshowPlan; title: string; template: string } | { success: false; message: string } {
  if (job?.state === 'running') return { success: false, message: 'Una presentazione è già in preparazione.' };
  const folder = typeof body.folder === 'string' ? body.folder : '';
  if (!Array.isArray(body.images) || !body.images.length) return { success: false, message: 'Nessuno screenshot scelto.' };
  if (body.images.length > MAX_IMAGES) return { success: false, message: `Al massimo ${MAX_IMAGES} screenshot.` };
  const images: string[] = [];
  for (const n of body.images) {
    const p = typeof n === 'string' && /\.(jpe?g|png)$/i.test(n) ? resolveSavedMedia(folder, 'Screenshot', n) : null;
    if (!p) return { success: false, message: `Screenshot non trovato: ${String(n)}` };
    images.push(p);
  }
  const format: SlideshowFormat | null = body.format === '9:16' ? '9:16' : body.format === '16:9' || body.format === undefined ? '16:9' : null;
  if (!format) return { success: false, message: 'Formato non valido (16:9 o 9:16).' };
  const tr = getTemplate(body.template);
  if (tr.ok === false) return { success: false, message: tr.message };
  const tpl = tr.tpl;
  const plan = planSlideshow(images.length, Number(body.duration ?? 15), tpl.transitionS);
  if (!plan) return { success: false, message: 'Durata non valida (7, 15, 30 o 45 s).' };
  // musica: non indicata = brano del template (se ne ha uno); "" o null = nessuna; altrimenti un brano
  // della cartella Musica (percorso relativo)
  let music: string | null = null;
  let credits: string | undefined;
  if (body.music === undefined) {
    music = tpl.music;
    if (music) credits = tpl.credits[body.lang === 'en' ? 'en' : 'it'] ?? Object.values(tpl.credits)[0];
  }
  else if (body.music !== null && body.music !== '') {
    music = resolveMusic(body.music);
    if (!music) return { success: false, message: 'Brano non trovato nella cartella Musica.' };
  }
  const meta = readFolderMeta(path.join(MEDIA_DIR, folder)) as { gameId?: string } | null;
  const gameId = meta?.gameId ?? folder;
  const gameTitle = (meta?.gameId ? db.getGameById(meta.gameId)?.title : undefined) ?? folder;
  const title = cleanTitle(body.title, gameTitle);
  const lang = body.lang === 'en' ? 'en' : 'it';
  const used = images.slice(0, plan.included);
  const sub = dateLine(used.map(p => { try { return fs.statSync(p).mtimeMs; } catch { return Date.now(); } }), lang);

  const id = crypto.randomBytes(4).toString('hex');
  job = { id, state: 'running', progress: 0, startedAt: Date.now(), gameTitle, title, template: tpl.id, format, plan, ...(credits ? { credits } : {}), abort: new AbortController() };
  const my = job;
  writeLog('info', `[SLIDESHOW] ${id} started: ${gameTitle}, template ${tpl.id}${credits ? ` (music credits: ${credits})` : ''}, ${used.length} screenshot(s)${plan.excluded ? ` (${plan.excluded} left out)` : ''}, ${plan.duration} s, ${format}, ${plan.perSlide.toFixed(2)} s per slide, music: ${music ?? 'none'}`);

  (async () => {
    let work = '';
    try {
      work = fs.mkdtempSync(path.join(os.tmpdir(), 'xl-slideshow-'));
      fs.chmodSync(work, 0o700);
      const r = await render({ images: used, format, plan, title, sub, music, work, tpl, signal: my.abort.signal, onProgress: f => { my.progress = f; } });
      if (r.ok === false) throw Object.assign(new Error(r.err), { cancelled: r.cancelled });
      // v3.4.28-dev.1 — decisione dell'utente: la presentazione finita va direttamente fra le clip SALVATE
      // del gioco (multimedia/<gioco>/Clip/, nome con data e ora come i salvataggi), non fra quelle da
      // rivedere: la cache delle clip temporanee resta solo per le registrazioni (al massimo 3, spaces.py).
      // I crediti del brano vanno nel file nascosto accanto alla clip (come per le clip salvate).
      const dir = path.join(MEDIA_DIR, folder, 'Clip');
      fs.mkdirSync(dir, { recursive: true });
      const name = freeTimestampName(dir, new Date(), 'mp4');
      const dst = path.join(dir, name);
      await fs.promises.copyFile(r.out, `${dst}.part`);
      fs.renameSync(`${dst}.part`, dst);
      writeClipMeta(dst, credits ? { musicCredits: credits } : null);
      my.state = 'done'; my.progress = 1; my.file = name; my.folder = folder;
      writeLog('system', `[SLIDESHOW] ${id} done in ${((Date.now() - my.startedAt) / 1000).toFixed(1)} s: ${dst}`);
      notificationEngine.emit({ type: 'media-clip-saved', gameId, gameTitle, ok: true, quality: `${format} · ${plan.duration} s`, slideshow: true });
    } catch (e) {
      const cancelled = !!(e as { cancelled?: boolean }).cancelled;
      my.state = cancelled ? 'cancelled' : 'error';
      my.error = e instanceof Error ? e.message : String(e);
      writeLog(cancelled ? 'info' : 'error', `[SLIDESHOW] ${id} ${cancelled ? 'cancelled' : `failed: ${my.error}`}`);
    } finally {
      my.endedAt = Date.now();
      if (work) fs.rmSync(work, { recursive: true, force: true });
      onDone?.();
    }
  })();
  return { success: true, id, plan, title, template: tpl.id };
}

// ---------------------------------------------------------------------------
// Comando ffmpeg
// ---------------------------------------------------------------------------

type RenderArgs = {
  images: string[]; format: SlideshowFormat; plan: SlideshowPlan; title: string; sub: string; music: string | null;
  work: string; tpl: SlideshowTemplate; signal: AbortSignal; onProgress: (f: number) => void;
};

/** Percorso dentro un filtro, fra apici: protetto come in share/watermark.ts (fq). */
function esc(p: string): string { return p.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'"); }

/** Altezza delle bande 2.39:1 (16:9) o delle bande del 9:16 (come nei mock). */
function letterboxH(format: SlideshowFormat): number { return format === '16:9' ? 138 : 240; }

/**
 * Filtri di una slide (immagine singola → `frames` fotogrammi W×H): fondo, colore del template, movimento,
 * bande. `k` è l'indice della slide (alterna il verso del movimento).
 */
function slideChain(input: number, format: SlideshowFormat, frames: number, k: number, tpl: SlideshowTemplate, titleBg: boolean): string {
  const [W, H] = format === '16:9' ? [1920, 1080] : [1080, 1920];
  const [BW, BH] = [W * 2, H * 2];
  const zv = tpl.zoom;
  let z: string; let x: string;
  if (tpl.motion === 'none' || zv === 0) { z = '1'; x = '0'; }
  else if (tpl.motion === 'pan') {
    // ingrandimento fisso, scorrimento orizzontale alternato
    z = `${1 + zv}`;
    x = k % 2 === 0 ? `(iw-iw/zoom)*on/${frames}` : `(iw-iw/zoom)*(1-on/${frames})`;
  } else {
    z = k % 2 === 0 ? `min(1+${zv}*on/${frames},${1 + zv})` : `max(${1 + zv}-${zv}*on/${frames},1)`;
    x = 'iw/2-(iw/zoom/2)';
  }
  const zp = `zoompan=z='${z}':x='${x}':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS}`;
  const L = tpl.look;
  let look = '';
  if (L.saturation !== 1 || L.brightness !== 0) look += `,eq=saturation=${L.saturation}:brightness=${L.brightness}`;
  if (L.warmth !== 0) look += `,colorbalance=rs=${L.warmth}:gs=${(L.warmth / 4).toFixed(3)}:bs=${-L.warmth}:rm=${(L.warmth * 0.6).toFixed(3)}:bm=${(-L.warmth * 0.6).toFixed(3)}`;
  if (titleBg) {
    if (tpl.title.blur > 0) look += `,gblur=sigma=${tpl.title.blur}`;
    if (tpl.title.darken < 0) look += `,eq=brightness=${tpl.title.darken}`;
  }
  const bars = L.letterbox
    ? `,drawbox=x=0:y=0:w=iw:h=${letterboxH(format)}:color=black:t=fill,drawbox=x=0:y=ih-${letterboxH(format)}:w=iw:h=${letterboxH(format)}:color=black:t=fill`
    : '';
  if (format === '16:9') {
    return `[${input}:v]scale=${BW}:${BH}:force_original_aspect_ratio=increase,crop=${BW}:${BH},setsar=1${look},${zp},format=yuv420p,setsar=1${bars}`;
  }
  // 9:16 — fondo sfocato e scurito, screenshot intero al centro
  return `[${input}:v]split[b${input}][f${input}];` +
    `[b${input}]scale=${BW}:${BH}:force_original_aspect_ratio=increase,crop=${BW}:${BH},gblur=sigma=60,eq=brightness=-0.15[bg${input}];` +
    `[f${input}]scale=${BW}:${BH}:force_original_aspect_ratio=decrease[fg${input}];` +
    `[bg${input}][fg${input}]overlay=(W-w)/2:(H-h)/2,setsar=1${look},${zp},format=yuv420p,setsar=1${bars}`;
}

/** Corpo che fa stare `text` in `width` (stima: 0,6 em a carattere, prudente per i corsivi Noto Sans). */
function fitSize(text: string, base: number, width: number): number {
  return Math.max(36, Math.min(base, Math.floor(width / (Math.max(1, text.length) * 0.6))));
}

/**
 * Titolo su una riga; se così diventerebbe troppo piccolo (sotto i 3/4 del corpo previsto) va su due
 * righe, spezzato allo spazio più vicino a metà. Ogni riga ha il suo drawtext.
 */
function layoutTitle(text: string, base: number, width: number): { lines: string[]; size: number } {
  const one = fitSize(text, base, width);
  if (one >= base * 0.75 || !text.includes(' ')) return { lines: [text], size: one };
  const mid = text.length / 2;
  let cut = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i;
  const lines = [text.slice(0, cut).trim(), text.slice(cut + 1).trim()];
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a));
  return { lines, size: fitSize(longest, base, width) };
}

/** Testi (e riquadri) della slide del titolo secondo l'impaginazione del template. */
function titleChain(a: RenderArgs, W: number, H: number): string {
  const { tpl, format } = a;
  const T = tpl.title;
  const v = format === '16:9';
  // corpo previsto, larghezza utile, allineamento
  const geo = T.layout === 'side'
    ? (v ? { base: 130, width: Math.round(W * 0.55) - 190, left: 150 } : { base: 104, width: W - 175, left: 105 })
    : T.layout === 'cinema'
      ? (v ? { base: 104, width: Math.round(W * 0.8), left: -1 } : { base: 88, width: W - 120, left: -1 })
      : (v ? { base: 120, width: Math.round(W * 0.88), left: -1 } : { base: 96, width: W - 120, left: -1 });
  const tl = layoutTitle(a.title, geo.base, geo.width);
  const files = tl.lines.map((line, k) => { const f = path.join(a.work, `title${k}.txt`); fs.writeFileSync(f, line, { mode: 0o600 }); return f; });
  const subFile = path.join(a.work, 'sub.txt');
  fs.writeFileSync(subFile, a.sub, { mode: 0o600 });
  const lineH = Math.round(tl.size * 1.15);
  const subSize = v ? (T.layout === 'side' ? 34 : T.layout === 'cinema' ? 26 : 32) : (T.layout === 'cinema' ? 26 : 30);
  const titleH = tl.lines.length * lineH;
  const block = titleH + 20 + subSize;
  const alpha = `'min(1,t/0.5)'`;
  const shadow = T.shadow ? ':shadowcolor=black@0.7:shadowx=3:shadowy=3' : '';
  const xOf = geo.left >= 0 ? String(geo.left) : '(w-tw)/2';
  let top: number; let subY: number; let boxes = '';
  if (T.layout === 'side') {
    if (v) {
      top = Math.round(H / 2 - block / 2);
      boxes = `,drawbox=x=0:y=0:w=iw*0.55:h=ih:color=black@0.6:t=fill,drawbox=x=110:y=${top - 10}:w=14:h=${block + 20}:color=${T.accent}:t=fill`;
    } else {
      const bandY = 1250; const bandH = Math.max(420, block + 150);
      top = bandY + Math.round((bandH - block) / 2);
      boxes = `,drawbox=x=0:y=${bandY}:w=iw:h=${bandH}:color=black@0.6:t=fill,drawbox=x=70:y=${top - 10}:w=12:h=${block + 20}:color=${T.accent}:t=fill`;
    }
    subY = top + titleH + 20;
  } else if (T.layout === 'cinema') {
    top = v ? Math.round(H / 2 - titleH / 2 - 20) : 330;
    subY = v ? H - 90 : H - 150;
  } else {
    top = v ? Math.round(H / 2 - 30 - block / 2) : 330;
    subY = top + titleH + 20;
  }
  let chain = boxes;
  files.forEach((f, k) => {
    chain += `,drawtext=fontfile='${esc(T.font)}':textfile='${esc(f)}':expansion=none:fontcolor=${T.color}:fontsize=${tl.size}` +
      `:x=${xOf}:y=${top + k * lineH}${shadow}:alpha=${alpha}`;
  });
  chain += `,drawtext=fontfile='${esc(T.subFont)}':textfile='${esc(subFile)}':expansion=none:fontcolor=${T.subColor}@0.8:fontsize=${subSize}` +
    `:x=${geo.left >= 0 ? geo.left + 6 : '(w-tw)/2'}:y=${subY}:alpha=${alpha}`;
  return chain;
}

async function render(a: RenderArgs): Promise<{ ok: true; out: string } | { ok: false; cancelled: boolean; err: string }> {
  const { plan, tpl, format } = a;
  const [W, H] = format === '16:9' ? [1920, 1080] : [1080, 1920];
  const X = plan.transitionS;
  const slots = [plan.titleS, ...a.images.map(() => plan.perSlide)];

  // ingressi: 0 = titolo (primo screenshot), 1..N = screenshot, poi la musica
  const inputs: string[] = ['-i', a.images[0], ...a.images.flatMap(p => ['-i', p])];
  const musicIdx = a.images.length + 1;
  if (a.music) inputs.push('-stream_loop', '-1', '-i', a.music);
  else inputs.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');

  const parts: string[] = [];
  slots.forEach((slot, i) => {
    const frames = Math.round((slot + X) * FPS);
    let chain = slideChain(i, format, frames, i, tpl, i === 0);
    if (i === 0) chain += titleChain(a, W, H);
    parts.push(`${chain}[s${i}]`);
  });
  // xfade in catena (transizioni del template a giro): la transizione dopo la slide i parte alla somma
  // delle slide fino a i
  let prev = 's0'; let acc = 0;
  for (let i = 1; i < slots.length; i++) {
    acc += slots[i - 1];
    const outLbl = i === slots.length - 1 ? 'vx' : `x${i}`;
    const tr = tpl.transitions[(i - 1) % tpl.transitions.length];
    parts.push(`[${prev}][s${i}]xfade=transition=${tr}:duration=${X.toFixed(3)}:offset=${acc.toFixed(3)}[${outLbl}]`);
    prev = outLbl;
  }
  const D = plan.duration;
  const fadeOut = tpl.fadeOutS > 0 ? `,fade=t=out:st=${(D - tpl.fadeOutS).toFixed(3)}:d=${tpl.fadeOutS}` : '';
  parts.push(`[vx]trim=duration=${D}${fadeOut}[v]`);
  parts.push(`[${musicIdx}:a]atrim=duration=${D},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo` +
    (a.music ? `,afade=t=in:d=0.5,afade=t=out:st=${(D - 1.5).toFixed(3)}:d=1.5` : '') + `[a]`);

  const out = path.join(a.work, 'slideshow.mp4');
  const common = ['-v', 'error', '-nostats', '-progress', 'pipe:1', '-y', ...inputs,
    '-filter_complex', parts.join(';'), '-map', '[v]', '-map', '[a]', '-t', String(D), '-r', String(FPS)];
  const tail = ['-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-f', 'mp4', out];
  type R = { ok: boolean; cancelled?: boolean; err?: string };
  let r: R = await runFfmpeg([...common, '-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '20', '-b:v', '0', ...tail], D, a.onProgress, a.signal);
  if (!r.ok && !r.cancelled) {
    writeLog('warning', `[SLIDESHOW] NVENC encode failed (${r.err}), falling back to libx264.`);
    a.onProgress(0);
    r = await runFfmpeg([...common, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', ...tail], D, a.onProgress, a.signal);
  }
  return r.ok ? { ok: true, out } : { ok: false, cancelled: !!r.cancelled, err: r.err ?? '' };
}

function runFfmpeg(args: string[], duration: number, onProgress: (f: number) => void, signal: AbortSignal):
  Promise<{ ok: true } | { ok: false; cancelled: boolean; err: string }> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve({ ok: false, cancelled: true, err: 'cancelled' }); return; }
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    let buf = '';
    const onAbort = () => { try { child.kill('SIGKILL'); } catch { /* già uscito */ } };
    signal.addEventListener('abort', onAbort);
    const timer = setTimeout(onAbort, 20 * 60_000);
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString();
      const lines = buf.split('\n'); buf = lines.pop() ?? '';
      for (const l of lines) {
        const m = l.match(/^out_time_us=(\d+)/);
        if (m && duration > 0) onProgress(Math.max(0, Math.min(0.99, Number(m[1]) / 1e6 / duration)));
      }
    });
    child.stderr.on('data', (d: Buffer) => { err = (err + d.toString()).slice(-600); });
    child.on('error', e => { err = e.message; });
    child.on('close', code => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (signal.aborted) resolve({ ok: false, cancelled: true, err: 'cancelled' });
      else if (code === 0) resolve({ ok: true });
      else resolve({ ok: false, cancelled: false, err: `ffmpeg exit ${code}: ${err.trim()}` });
    });
  });
}

// ---------------------------------------------------------------------------
// v3.4.28-dev.1 — anteprima di un template (step 4): un fotogramma della slide del titolo
// ---------------------------------------------------------------------------

const PREVIEW_DIR = path.join(os.homedir(), '.cache', 'x-launcher', 'slideshow-previews');
const PREVIEW_KEEP = 200;
const previewInFlight = new Map<string, Promise<string | null>>();

/**
 * JPEG della slide del titolo del template, come uscirà nella presentazione (fondo, colore, bande,
 * impaginazione, font), sullo screenshot indicato o, senza, su un fondo neutro generato. Fotogramma a
 * 0,6 s (titolo già comparso). In cache per template (contenuto del template.json e dei suoi file),
 * formato, screenshot e titolo; al massimo 200 file, i più vecchi si cancellano.
 */
export async function templatePreview(q: { id?: unknown; format?: unknown; folder?: unknown; shot?: unknown; title?: unknown; lang?: unknown }):
  Promise<{ ok: true; file: string } | { ok: false; status: number; message: string }> {
  const tr = getTemplate(q.id);
  if (tr.ok === false) return { ok: false, status: 404, message: tr.message };
  const tpl = tr.tpl;
  const format: SlideshowFormat = q.format === '9:16' ? '9:16' : '16:9';
  let image: string | null = null;
  if (typeof q.folder === 'string' && typeof q.shot === 'string' && /\.(jpe?g|png)$/i.test(q.shot)) image = resolveSavedMedia(q.folder, 'Screenshot', q.shot);
  const lang = q.lang === 'en' ? 'en' : 'it';
  const title = cleanTitle(q.title, lang === 'en' ? 'Game title' : 'Titolo del gioco');
  const sub = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const stamp = (p: string | null) => { try { const st = p ? fs.statSync(p) : null; return st ? `${p}:${st.size}:${st.mtimeMs}` : ''; } catch { return ''; } };
  let tplSig = '';
  try { tplSig = fs.readFileSync(path.join(tpl.dir, 'template.json'), 'utf-8'); } catch { /* letto da getTemplate */ }
  const key = crypto.createHash('sha1')
    .update([tpl.id, tplSig, stamp(tpl.title.font), stamp(tpl.title.subFont), format, stamp(image), title, sub].join('\u0000')).digest('hex').slice(0, 20);
  const out = path.join(PREVIEW_DIR, `${key}.jpg`);
  if (fs.existsSync(out)) return { ok: true, file: out };
  let p = previewInFlight.get(key);
  if (!p) {
    p = (async () => {
      let work = '';
      try {
        fs.mkdirSync(PREVIEW_DIR, { recursive: true, mode: 0o700 });
        work = fs.mkdtempSync(path.join(os.tmpdir(), 'xl-ssprev-'));
        let src = image;
        if (!src) {
          // fondo neutro: sfumatura scura con un po' di struttura, così si vedono zoom, colore e sfocatura
          src = path.join(work, 'sample.png');
          const r0 = await runFfmpeg(['-v', 'error', '-y', '-f', 'lavfi', '-i', 'gradients=s=1920x1080:c0=0x1d3557:c1=0x6a4c93:c2=0x2a9d8f:n=3:seed=7', '-frames:v', '1', src],
            0, () => {}, new AbortController().signal);
          if (!r0.ok) {
            const r1 = await runFfmpeg(['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x2b2f3a:s=1920x1080', '-frames:v', '1', src], 0, () => {}, new AbortController().signal);
            if (r1.ok === false) throw new Error(r1.err);
          }
        }
        const args = { images: [src], format, plan: { duration: 15, titleS: 3, included: 1, excluded: 0, perSlide: 12, transitionS: 0 }, title, sub, music: null, work, tpl,
          signal: new AbortController().signal, onProgress: () => {} } as RenderArgs;
        const [W, H] = format === '16:9' ? [1920, 1080] : [1080, 1920];
        const chain = slideChain(0, format, 24, 0, tpl, true) + titleChain(args, W, H) +
          `,select='eq(n\\,18)',scale=${format === '16:9' ? 640 : 360}:-2:flags=lanczos[v]`;
        const tmp = path.join(work, 'preview.jpg');
        const r = await runFfmpeg(['-v', 'error', '-y', '-i', src, '-filter_complex', chain, '-map', '[v]', '-frames:v', '1', '-q:v', '3', tmp],
          0, () => {}, new AbortController().signal);
        if (r.ok === false) throw new Error(r.err);
        fs.copyFileSync(tmp, `${out}.part`);
        fs.renameSync(`${out}.part`, out);
        // cache limitata: via i più vecchi
        const all = fs.readdirSync(PREVIEW_DIR).filter(f => f.endsWith('.jpg')).map(f => ({ f, t: fs.statSync(path.join(PREVIEW_DIR, f)).mtimeMs }));
        if (all.length > PREVIEW_KEEP) all.sort((a, b) => a.t - b.t).slice(0, all.length - PREVIEW_KEEP).forEach(x => fs.rmSync(path.join(PREVIEW_DIR, x.f), { force: true }));
        return out;
      } catch (e) {
        writeLog('warning', `[SLIDESHOW] Preview of template ${tpl.id} (${format}) failed: ${e instanceof Error ? e.message : String(e)}`);
        return null;
      } finally {
        if (work) fs.rmSync(work, { recursive: true, force: true });
        previewInFlight.delete(key);
      }
    })();
    previewInFlight.set(key, p);
  }
  const file = await p;
  return file ? { ok: true, file } : { ok: false, status: 500, message: 'Anteprima non riuscita.' };
}
