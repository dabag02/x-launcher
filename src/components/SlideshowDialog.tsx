// v3.3.18-dev.6 — «Crea presentazione» nella sezione Multimedia (CHANGELOG-20, piano delle presentazioni,
// step 3). Si apre dalla scheda Screenshot di un gioco (MediaLibrary.tsx); il lavoro lo fa il demone
// (src/backend/slideshow.ts) e il risultato finisce fra le clip salvate del gioco (da v3.4.28-dev.1).
//
// Finestra (group "slideshow-dialog"), tutta navigabile col controller, una riga per scelta:
//   Template   i template validi (standard e personalizzati), descrizione del template scelto sotto
//   Formato    16:9 · 9:16 (reel e short)
//   Durata     7 · 15 · 30 · 45 s, con il piano: screenshot usati, secondi per slide, esclusi
//   Titolo     campo con la VirtualKeyboard (predefinito il titolo del gioco)
//   Musica     brano del template (se ne ha uno) · nessuna · un brano della cartella Musica (elenco)
//   Screenshot griglia con la spunta (A sceglie/toglie), Tutti / Nessuno; il numero sulla miniatura è il posto
//              nella presentazione: ordine di scelta (v3.4.28-dev.2), Tutti li rimette in ordine di scatto
// Poi l'avanzamento (Annulla con conferma, «Continua in background») e l'esito («Guarda» apre la
// presentazione nel visore). B torna indietro di un passo (elenco dei brani → finestra → chiusura).
// v3.3.18-dev.8 — elenco dei brani: X di chiusura in alto a destra (come le altre finestre) e anteprima:
//   quando il focus si ferma su un brano ne suonano i primi 15 s (dissolvenza nell'ultimo secondo),
//   cambiando brano riparte; ferma su «Nessuna», sulla X e all'uscita dall'elenco.
// v3.4.28-dev.1 — step 4: anteprima del template accanto alle scelte (slide del titolo resa dal demone sul
//   primo screenshot scelto, col formato e il titolo correnti; si aggiorna da sola) e «Gestisci» nella riga
//   dei template: elenco di tutti i template (anche quelli non validi, con gli errori) con anteprima,
//   cartella, Usa / Duplica / Rinomina / Elimina (questi ultimi due solo per i personalizzati).
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { Clapperboard, Loader2, Check, Music, Pencil, AlertTriangle, Play, X, Volume2, Settings2, Copy, Trash2, FolderOpen } from 'lucide-react';
import { Focusable, useFocus } from './FocusProvider';
import { useAudio } from './AudioProvider';
import { cn } from '../lib/utils';

type OpenKeyboard = (id: string, label: string, value: string, onCommit: (val: string) => void, returnGroup?: string,
  opts?: { rows?: number; maxLength?: number }) => void;

export type SlideshowShot = { name: string; thumb: string; mtime: number };
type TemplateInfo = { id: string; builtIn: boolean; name: Record<string, string>; description: Record<string, string>; hasMusic: boolean; credits?: Record<string, string>; errors?: string[]; warnings?: string[]; dir?: string };
type Plan = { duration: number; titleS: number; included: number; excluded: number; perSlide: number };
type Job = { id: string; state: 'running' | 'done' | 'error' | 'cancelled'; progress: number; file?: string; folder?: string; error?: string; title: string };

export interface SlideshowDialogHandle {
  /** B: un passo indietro; false se la finestra va chiusa. */
  back: () => boolean;
}

const GROUP = 'slideshow-dialog';
const DURATIONS = [7, 15, 30, 45] as const;
const TITLE_MAX = 60;
const MAX_IMAGES = 40;
const MUSIC_TEMPLATE = '\u0000template';
const MUSIC_NONE = '';
const PREVIEW_S = 15;          // durata dell'anteprima di un brano
const PREVIEW_DELAY_MS = 350;  // il focus deve fermarsi un attimo (scorrendo l'elenco non parte niente)
const PREVIEW_VOLUME = 0.8;

/** Stesso calcolo di planSlideshow (src/backend/slideshow.ts): solo per mostrarlo prima di creare. */
function planFor(count: number, duration: number): Plan | null {
  if (count < 1) return null;
  const titleS = duration <= 7 ? 1.5 : 3;
  const maxImages = Math.max(1, Math.floor((duration - titleS) / 2));
  const included = Math.min(count, maxImages);
  return { duration, titleS, included, excluded: count - included, perSlide: (duration - titleS) / included };
}

export const SlideshowDialog = forwardRef<SlideshowDialogHandle, {
  folder: string; gameTitle: string; shots: SlideshowShot[];
  onClose: () => void; onOpenResult: (file: string, folder: string) => void; openKeyboard: OpenKeyboard;
}>(function SlideshowDialog({ folder, gameTitle, shots, onClose, onOpenResult, openKeyboard }, ref) {
  const { t, i18n } = useTranslation('multimedia');
  const { setFocusedId, setActiveGroup, focusedId } = useFocus();
  const { play } = useAudio();
  const lang = i18n.language === 'en' ? 'en' : 'it';
  const pickText = (m: Record<string, string> | undefined) => (m ? m[lang] ?? m.it ?? Object.values(m)[0] ?? '' : '');

  // screenshot in ordine di scatto (la galleria li mostra dal più recente)
  const ordered = useMemo(() => [...shots].sort((a, b) => a.mtime - b.mtime || a.name.localeCompare(b.name)), [shots]);
  const [templates, setTemplates] = useState<TemplateInfo[] | null>(null);
  const [tplId, setTplId] = useState('classico');
  const [format, setFormat] = useState<'16:9' | '9:16'>('16:9');
  const [duration, setDuration] = useState<number>(15);
  const [title, setTitle] = useState(gameTitle.slice(0, TITLE_MAX));
  const [music, setMusic] = useState<string>(MUSIC_TEMPLATE);
  const [tracks, setTracks] = useState<string[] | null>(null);
  // v3.4.28-dev.2 — la scelta è un ELENCO ordinato: l'ordine in cui si scelgono gli screenshot è l'ordine delle
  // slide (Tutti = ordine di scatto; dopo Nessuno, il primo scelto diventa la slide 1, il secondo la 2…)
  const [selected, setSelected] = useState<string[]>(() => ordered.slice(-MAX_IMAGES).map(s => s.name));
  const [step, setStep] = useState<'form' | 'music' | 'templates' | 'progress' | 'result'>('form');
  const [allTemplates, setAllTemplates] = useState<TemplateInfo[] | null>(null);
  const [armedDelete, setArmedDelete] = useState<string | null>(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [armedCancel, setArmedCancel] = useState(false);

  const focusLater = (id: string) => setTimeout(() => setFocusedId(id), 60);
  const tpl = templates?.find(x => x.id === tplId) ?? null;
  const usedNames = selected.filter(n => ordered.some(s => s.name === n));
  const plan = planFor(usedNames.length, duration);
  // su/giù fra le righe sempre sulla voce scelta della riga accanto (la geometria saltava righe)
  const COLS = 6;
  const A = {
    tpl: `ss-tpl-${tplId}`, fmt: `ss-fmt-${format === '16:9' ? 'h' : 'v'}`, dur: `ss-dur-${duration}`,
    title: 'ss-title', music: 'ss-music', sel: 'ss-all', shot0: ordered.length ? 'ss-shot-0' : 'ss-create', foot: 'ss-create',
  };
  const lastShot = ordered.length ? `ss-shot-${ordered.length - 1}` : 'ss-all';
  const firstMusicId = tpl?.hasMusic ? 'ss-m-tpl' : 'ss-m-none';

  // template: tutti (gestione) e solo i validi (scelta); restituisce i validi
  const loadTemplates = async (): Promise<TemplateInfo[]> => {
    try {
      const j = await (await fetch('/api/media/slideshow/templates')).json();
      const all = (j.templates ?? []) as TemplateInfo[];
      setAllTemplates(all);
      const valid = all.filter(x => !x.errors);
      setTemplates(valid);
      return valid;
    } catch {
      setAllTemplates([]); setTemplates([]);
      return [];
    }
  };
  // anteprima del template: slide del titolo sul primo screenshot scelto (aggiornata dopo una pausa)
  const previewSrc = (id: string, fmt: '16:9' | '9:16', withShot: boolean) => {
    const shot = withShot ? (usedNames[0] ?? ordered[0]?.name) : undefined;
    const q = new URLSearchParams({ format: fmt, lang, title: title || gameTitle, folder, ...(shot ? { shot } : {}) });
    return `/api/media/slideshow/templates/${encodeURIComponent(id)}/preview?${q.toString()}`;
  };
  const [tplPreview, setTplPreview] = useState<string | null>(null);
  const [tplPreviewLoading, setTplPreviewLoading] = useState(false);

  // apertura: template validi, brani, focus sul template scelto
  useEffect(() => {
    setActiveGroup(GROUP);
    loadTemplates().then(list => {
      const first = list.find(x => x.id === 'classico') ?? list[0];
      if (first) setTplId(first.id);
      focusLater(first ? `ss-tpl-${first.id}` : 'ss-cancel');
    });
    fetch('/api/media/music').then(r => r.json()).then(j => setTracks(j.tracks ?? [])).catch(() => setTracks([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // un brano «del template» non ha senso per un template senza brano
  useEffect(() => { if (music === MUSIC_TEMPLATE && tpl && !tpl.hasMusic) setMusic(MUSIC_NONE); }, [tpl, music]);
  useEffect(() => { if (armedCancel && focusedId !== 'ss-p-cancel') setArmedCancel(false); }, [focusedId, armedCancel]);

  // ---- anteprima dei brani (passo «Musica»)
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);   // id della riga che suona
  const stopPreview = () => {
    const a = previewRef.current;
    if (a) { a.pause(); a.removeAttribute('src'); a.load(); }
    setPreviewing(null);
  };
  useEffect(() => {
    if (step !== 'music' || !focusedId) { stopPreview(); return; }
    let src: string | null = null;
    if (focusedId === 'ss-m-tpl' && tpl?.hasMusic) src = `/api/media/slideshow/templates/${encodeURIComponent(tpl.id)}/music`;
    else if (focusedId.startsWith('ss-m-') && /^\d+$/.test(focusedId.slice(5))) {
      const tr = tracks?.[Number(focusedId.slice(5))];
      if (tr) src = `/api/media/music/file?track=${encodeURIComponent(tr)}`;
    }
    if (!src) { stopPreview(); return; }
    const id = focusedId;
    const timer = window.setTimeout(() => {
      let a = previewRef.current;
      if (!a) { a = new Audio(); a.preload = 'auto'; previewRef.current = a; }
      const el = a;
      el.pause();
      el.src = src!;
      el.volume = PREVIEW_VOLUME;
      el.currentTime = 0;
      el.ontimeupdate = () => {
        const tt = el.currentTime;
        if (tt >= PREVIEW_S) { el.pause(); setPreviewing(null); return; }
        el.volume = tt > PREVIEW_S - 1 ? Math.max(0, PREVIEW_VOLUME * (PREVIEW_S - tt)) : PREVIEW_VOLUME;
      };
      el.onended = () => setPreviewing(null);
      el.onerror = () => setPreviewing(null);
      el.play().then(() => setPreviewing(id)).catch(() => setPreviewing(null));
    }, PREVIEW_DELAY_MS);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, focusedId, tracks, tpl?.id]);
  useEffect(() => () => { previewRef.current?.pause(); }, []);
  const closeMusic = () => { stopPreview(); setStep('form'); play('back'); focusLater('ss-music'); };
  useEffect(() => {
    if (!tpl) return;
    const url = previewSrc(tpl.id, format, true);
    if (url === tplPreview) return;
    const tm = window.setTimeout(() => { setTplPreviewLoading(true); setTplPreview(url); }, 400);
    return () => window.clearTimeout(tm);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tpl?.id, format, title, usedNames[0]]);

  // ---- gestione dei template
  const openTemplates = () => { setStep('templates'); setArmedDelete(null); play('select'); focusLater(`ss-t-${tplId}-use`); };
  const closeTemplates = () => { setStep('form'); setArmedDelete(null); play('back'); focusLater('ss-tpl-manage'); };
  useEffect(() => { if (armedDelete && focusedId !== `ss-t-${armedDelete}-del`) setArmedDelete(null); }, [focusedId, armedDelete]);
  const tplAction = async (method: 'POST' | 'PATCH' | 'DELETE', id: string, suffix = '', body?: unknown) => {
    if (tplBusy) return null;
    setTplBusy(true); setError(null);
    try {
      const r = await fetch(`/api/media/slideshow/templates/${encodeURIComponent(id)}${suffix}`, {
        method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const j = await r.json();
      if (!j.success) throw new Error(j.message || 'error');
      return j;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); play('back');
      return null;
    } finally {
      setTplBusy(false);
    }
  };
  const duplicateTpl = async (id: string) => {
    const j = await tplAction('POST', id, '/duplicate');
    if (!j) return;
    await loadTemplates(); play('select'); focusLater(`ss-t-${j.id}-use`);
  };
  const renameTpl = (x: TemplateInfo) => openKeyboard(`ss-t-${x.id}-ren`, t('ssTplRename'), pickText(x.name), async (val) => {
    const v = val.trim();
    if (!v) return;
    if (await tplAction('PATCH', x.id, '', { name: v, lang })) { await loadTemplates(); play('select'); }
  }, GROUP, { maxLength: 80 });
  const allAfter = (valid: TemplateInfo[]) => (valid[0] ? `ss-t-${valid[0].id}-use` : 'ss-t-close');
  const deleteTpl = async (id: string) => {
    if (armedDelete !== id) { setArmedDelete(id); play('select'); return; }
    setArmedDelete(null);
    if (!(await tplAction('DELETE', id))) return;
    const valid = await loadTemplates();
    if (tplId === id) setTplId(valid.find(x => x.id === 'classico')?.id ?? valid[0]?.id ?? 'classico');
    play('back'); focusLater(allAfter(valid));
  };

  // avanzamento: il demone è la fonte (anche se la finestra viene chiusa e riaperta)
  useEffect(() => {
    if (step !== 'progress' || !job) return;
    let alive = true;
    const iv = window.setInterval(async () => {
      try {
        const j = await (await fetch('/api/media/slideshow')).json();
        const cur = j.job as Job | null;
        if (!alive || !cur || cur.id !== job.id) return;
        setJob(cur);
        if (cur.state !== 'running') {
          setStep('result');
          play(cur.state === 'done' ? 'select' : 'back');
          focusLater(cur.state === 'done' ? 'ss-r-open' : 'ss-r-close');
        }
      } catch { /* demone momentaneamente irraggiungibile: si riprova */ }
    }, 500);
    return () => { alive = false; window.clearInterval(iv); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, job?.id]);

  const toggleShot = (name: string) => {
    // togliendone uno, quelli dopo salgono di un posto; aggiungendolo, va in fondo alla sequenza
    setSelected(prev => (prev.includes(name) ? prev.filter(n => n !== name) : prev.length < MAX_IMAGES ? [...prev, name] : prev));
    play('select');
  };
  const editTitle = () => openKeyboard('ss-title', t('ssTitleField'), title, (val) => {
    setTitle(Array.from(val.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, TITLE_MAX).join(''));
  }, GROUP, { maxLength: TITLE_MAX });

  const musicLabel = music === MUSIC_TEMPLATE ? t('ssMusicTemplate', { credits: pickText(tpl?.credits) || pickText(tpl?.name) })
    : music === MUSIC_NONE ? t('ssMusicNone') : music.split('/').pop();

  const create = async () => {
    if (busy || !plan) return;
    setBusy(true); setError(null);
    try {
      const body: Record<string, unknown> = { folder, images: usedNames, format, duration, template: tplId, title: title || gameTitle, lang };
      if (music !== MUSIC_TEMPLATE) body.music = music;
      const r = await fetch('/api/media/slideshow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.success) throw new Error(j.message || 'error');
      setJob({ id: j.id, state: 'running', progress: 0, title: j.title });
      setStep('progress');
      play('select');
      focusLater('ss-p-bg');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      play('back');
    } finally {
      setBusy(false);
    }
  };
  const cancelJob = async () => {
    setArmedCancel(false);
    try { await fetch('/api/media/slideshow', { method: 'DELETE' }); } catch { /* l'esito arriva dal sondaggio */ }
  };

  useImperativeHandle(ref, () => ({
    back: () => {
      if (step === 'music') { closeMusic(); return true; }
      if (step === 'templates') { closeTemplates(); return true; }
      return false;
    },
  }));

  // ---- stili (come ShareDialog)
  const chip = (focused: boolean, active: boolean) => cn(
    'flex items-center gap-2 h-10 px-4 rounded-xl border text-[11px] font-black uppercase tracking-widest transition-all whitespace-nowrap',
    focused ? 'bg-xl-primary-600 border-xl-primary-600 text-xl-on-accent scale-105'
      : active ? 'border-xl-primary-500 text-xl-primary-400 bg-xl-primary-500/10' : 'border-xl-control-border text-xl-fg-50-alt',
  );
  const btn = (focused: boolean, primary = false, danger = false) => cn(
    'flex items-center justify-center gap-2 h-11 px-5 rounded-xl border text-[11px] font-black uppercase tracking-widest transition-all whitespace-nowrap',
    focused
      ? (danger ? 'bg-xl-danger-600 border-xl-danger-600 text-xl-on-accent scale-105' : 'bg-xl-primary-600 border-xl-primary-600 text-xl-on-accent scale-105')
      : primary ? 'border-xl-primary-500 text-xl-primary-400 bg-xl-primary-500/10' : 'border-xl-control-border text-xl-fg-50-alt',
  );
  // riga di un elenco: larga quanto il contenitore, testo troncato, focus senza ingrandimento
  const row = (focused: boolean, active: boolean) => cn(
    'flex w-full min-w-0 items-center gap-3 min-h-[52px] px-4 py-2 rounded-xl border-2 transition-colors',
    focused ? 'bg-xl-primary-600 border-xl-primary-600 text-xl-on-accent'
      : active ? 'border-xl-primary-500 text-xl-primary-400 bg-xl-primary-500/10' : 'border-xl-border bg-xl-card',
  );
  const label = 'w-32 shrink-0 text-[10px] font-black uppercase tracking-widest text-xl-fg-50';
  const panel = 'w-[1180px] max-w-[94%] max-h-[94%] rounded-3xl border bg-xl-modal border-xl-border shadow-2xl p-9 flex flex-col gap-5';

  const fmtS = (s: number) => (Math.round(s * 10) / 10).toLocaleString(lang === 'en' ? 'en-GB' : 'it-IT');

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-[95] flex items-center justify-center bg-xl-scrim">

      {/* ---------------- scelte ---------------- */}
      {step === 'form' && (
        <div className={panel}>
          <div className="flex items-center gap-4">
            <Clapperboard size={26} className="text-xl-primary-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-2xl font-black italic uppercase tracking-tighter">{t('ssTitle')}</div>
              <div className="text-[11px] font-mono text-xl-fg-40 mt-1 truncate">{gameTitle} · {t('ssShotsCount', { count: shots.length })}</div>
            </div>
          </div>

          <div className="flex gap-6 min-w-0">
          <div className="flex-1 min-w-0 flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className={cn(label, 'pt-3')}>{t('ssTemplate')}</span>
            {/* più template di quanti ne stanno in una riga: vanno a capo (Gestisci resta in fondo) */}
            <div className="flex flex-wrap items-center gap-3 min-w-0">
            {templates === null && <Loader2 size={16} className="animate-spin text-xl-fg-50" />}
            {templates?.map(x => (
              <Focusable key={x.id} group={GROUP} id={`ss-tpl-${x.id}`} sequentialChain="ss-tpl" chainAxis="horizontal" neighbors={{ down: A.fmt }} onEnter={() => { setTplId(x.id); setMusic(x.hasMusic ? MUSIC_TEMPLATE : MUSIC_NONE); play('select'); }}>
                {(f) => <button className={chip(f, tplId === x.id)}>{pickText(x.name)}{!x.builtIn && <span className="opacity-60">★</span>}</button>}
              </Focusable>
            ))}
            <Focusable group={GROUP} id="ss-tpl-manage" sequentialChain="ss-tpl" chainAxis="horizontal" neighbors={{ down: A.fmt }} onEnter={openTemplates}>
              {(f) => <button className={chip(f, false)}><Settings2 size={13} />{t('ssTplManage')}</button>}
            </Focusable>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className={label}>{t('ssFormat')}</span>
            {(['16:9', '9:16'] as const).map(f0 => (
              <Focusable key={f0} group={GROUP} id={`ss-fmt-${f0 === '16:9' ? 'h' : 'v'}`} sequentialChain="ss-fmt" chainAxis="horizontal" neighbors={{ up: A.tpl, down: A.dur }} onEnter={() => { setFormat(f0); play('select'); }}>
                {(f) => <button className={chip(f, format === f0)}>{f0}<span className="opacity-60 normal-case tracking-normal font-bold">{f0 === '16:9' ? t('ssFormatWide') : t('ssFormatTall')}</span></button>}
              </Focusable>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className={label}>{t('ssDuration')}</span>
            {DURATIONS.map(d => (
              <Focusable key={d} group={GROUP} id={`ss-dur-${d}`} sequentialChain="ss-dur" chainAxis="horizontal" neighbors={{ up: A.fmt, down: A.title }} onEnter={() => { setDuration(d); play('select'); }}>
                {(f) => <button className={chip(f, duration === d)}>{d} s</button>}
              </Focusable>
            ))}
            <span className={cn('text-[11px] font-mono ml-2', plan?.excluded ? 'text-xl-warning-400' : 'text-xl-fg-50')}>
              {plan ? t('ssPlan', { count: plan.included, secs: fmtS(plan.perSlide) }) + (plan.excluded ? ` · ${t('ssPlanExcluded', { count: plan.excluded })}` : '') : t('ssPlanNone')}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className={label}>{t('ssTitleField')}</span>
            <Focusable group={GROUP} id="ss-title" className="flex-1" neighbors={{ up: A.dur, down: A.music }} onEnter={editTitle}>
              {(f) => (
                <div className={cn('flex items-center gap-3 h-11 px-4 rounded-xl border-2 transition-all', f ? 'border-xl-primary-500 bg-xl-primary-500/10' : 'border-xl-border bg-xl-card')}>
                  <Pencil size={14} className="opacity-60 shrink-0" />
                  <span className={cn('truncate text-sm font-bold', !title && 'text-xl-fg-40')}>{title || gameTitle}</span>
                </div>
              )}
            </Focusable>
          </div>

          <div className="flex items-center gap-3">
            <span className={label}>{t('ssMusic')}</span>
            <Focusable group={GROUP} id="ss-music" className="flex-1" neighbors={{ up: A.title, down: A.sel }} onEnter={() => { setStep('music'); play('select'); focusLater(music === MUSIC_TEMPLATE ? 'ss-m-tpl' : music === MUSIC_NONE ? 'ss-m-none' : `ss-m-${Math.max(0, (tracks ?? []).indexOf(music))}`); }}>
              {(f) => (
                <div className={cn('flex items-center gap-3 h-11 px-4 rounded-xl border-2 transition-all', f ? 'border-xl-primary-500 bg-xl-primary-500/10' : 'border-xl-border bg-xl-card')}>
                  <Music size={14} className="opacity-60 shrink-0" />
                  <span className="truncate text-sm font-bold">{musicLabel}</span>
                </div>
              )}
            </Focusable>
          </div>
          </div>
          {/* anteprima del template scelto (slide del titolo) */}
          <div className="w-[384px] shrink-0 flex flex-col gap-2">
            <div className="relative w-[384px] h-[216px] rounded-xl overflow-hidden border border-xl-border bg-xl-shade/80 flex items-center justify-center">
              {tplPreview && (
                <img key={tplPreview} src={tplPreview} alt="" onLoad={() => setTplPreviewLoading(false)} onError={() => setTplPreviewLoading(false)}
                  className={cn('max-w-full max-h-full object-contain transition-opacity', tplPreviewLoading && 'opacity-40')} />
              )}
              {(tplPreviewLoading || !tplPreview) && <Loader2 size={22} className="absolute animate-spin text-xl-fg-50" />}
            </div>
            <div className="text-[11px] text-xl-fg-50 leading-snug line-clamp-2">{tpl ? `${pickText(tpl.name)} · ${pickText(tpl.description)}` : ''}</div>
          </div>
          </div>

          <div className="flex flex-col gap-2 min-h-0">
            <div className="flex items-center gap-3">
              <span className={label}>{t('ssShots')}</span>
              <Focusable group={GROUP} id="ss-all" sequentialChain="ss-sel" chainAxis="horizontal" neighbors={{ up: A.music, down: A.shot0 }} onEnter={() => { setSelected(ordered.slice(-MAX_IMAGES).map(s => s.name)); play('select'); }}>
                {(f) => <button className={chip(f, false)}>{t('ssAll')}</button>}
              </Focusable>
              <Focusable group={GROUP} id="ss-none" sequentialChain="ss-sel" chainAxis="horizontal" neighbors={{ up: A.music, down: A.shot0 }} onEnter={() => { setSelected([]); play('select'); }}>
                {(f) => <button className={chip(f, false)}>{t('ssNone')}</button>}
              </Focusable>
              <span className="text-[11px] font-mono text-xl-fg-50 ml-2">{t('ssSelected', { count: usedNames.length, max: MAX_IMAGES })}</span>
            </div>
            <div className="overflow-y-auto custom-scrollbar max-h-[300px] px-1 py-2">
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
                {ordered.map((s, i) => {
                  const on = selected.includes(s.name);
                  const pos = on ? usedNames.indexOf(s.name) : -1;
                  const out = on && plan !== null && pos >= plan.included;
                  return (
                    <Focusable key={s.name} group={GROUP} id={`ss-shot-${i}`}
                      neighbors={{ ...(i < COLS ? { up: A.sel } : {}), ...(i >= ordered.length - (ordered.length % COLS || COLS) ? { down: A.foot } : {}) }}
                      onEnter={() => toggleShot(s.name)}>
                      {(f) => (
                        <div className={cn('relative rounded-xl overflow-hidden border-[3px] transition-all', f ? 'border-xl-ink scale-[1.04] z-10' : 'border-transparent', !on && 'opacity-40')}>
                          <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
                            <img src={s.thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                            {on && (
                              <span className={cn('absolute top-1.5 left-1.5 min-w-6 h-6 px-1.5 rounded-full text-[11px] font-black flex items-center justify-center',
                                out ? 'bg-xl-warning-500 text-black' : 'bg-xl-success-600 text-xl-on-accent')}>
                                {out ? '–' : pos + 1}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </Focusable>
                  );
                })}
              </div>
            </div>
          </div>

          {error && <div className="flex items-start gap-2 text-sm text-xl-danger-400"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{error}</div>}
          <div className="flex items-center justify-end gap-3">
            <Focusable group={GROUP} id="ss-cancel" sequentialChain="ss-foot" chainAxis="horizontal" neighbors={{ up: lastShot }} onEnter={() => { play('back'); onClose(); }}>
              {(f) => <button className={btn(f)}>{t('shareCancel')}</button>}
            </Focusable>
            <Focusable group={GROUP} id="ss-create" sequentialChain="ss-foot" chainAxis="horizontal" neighbors={{ up: lastShot }} onEnter={create}>
              {(f) => (
                <button className={cn(btn(f, true), !plan && 'opacity-40')}>
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Clapperboard size={14} />}{t('ssCreate')}
                </button>
              )}
            </Focusable>
          </div>
        </div>
      )}

      {/* ---------------- gestione dei template (v3.4.28-dev.1) ---------------- */}
      {step === 'templates' && (
        <div className={cn(panel, 'w-[1180px] h-[90%] max-h-[90%]')}>
          <div className="flex items-center justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="text-2xl font-black italic uppercase tracking-tighter">{t('ssTplManageTitle')}</div>
              <div className="text-[11px] font-mono text-xl-fg-50 mt-1">{t('ssTplManageHint')}</div>
            </div>
            <Focusable group={GROUP} id="ss-t-close" neighbors={{ down: allTemplates?.[0] ? `ss-t-${allTemplates[0].id}-use` : undefined }} onEnter={closeTemplates}>
              {(f) => (
                <button className={cn('w-10 h-10 shrink-0 rounded-full border flex items-center justify-center transition-all',
                  f ? 'bg-xl-danger-600 border-xl-danger-600 text-xl-on-accent scale-110' : 'border-xl-control-border')}>
                  <X size={18} />
                </button>
              )}
            </Focusable>
          </div>
          {error && <div className="flex items-start gap-2 text-sm text-xl-danger-400 shrink-0"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{error}</div>}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar pr-2">
            <div className="flex flex-col gap-3 py-1">
              {allTemplates === null && <Loader2 size={18} className="animate-spin text-xl-fg-50" />}
              {allTemplates?.map((x, i) => {
                const prevRow = i > 0 ? allTemplates[i - 1] : null;
                const nextRow = i < allTemplates.length - 1 ? allTemplates[i + 1] : null;
                const nb = { up: prevRow ? `ss-t-${prevRow.id}-use` : 'ss-t-close', ...(nextRow ? { down: `ss-t-${nextRow.id}-use` } : {}) };
                const valid = !x.errors;
                return (
                  <div key={x.id} className={cn('flex gap-4 items-center p-3 rounded-2xl border-2', tplId === x.id ? 'border-xl-primary-500/60' : 'border-xl-border', 'bg-xl-card')}>
                    <div className="w-[192px] h-[108px] shrink-0 rounded-lg overflow-hidden bg-xl-shade/80 flex items-center justify-center">
                      {valid ? <img src={previewSrc(x.id, '16:9', false)} alt="" loading="lazy" className="w-full h-full object-cover" />
                        : <AlertTriangle size={22} className="text-xl-danger-400" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-base font-black">{pickText(x.name)}</span>
                        <span className={cn('shrink-0 text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full',
                          x.builtIn ? 'bg-xl-fill-10 text-xl-fg-60' : 'bg-xl-primary-500/15 text-xl-primary-400')}>{x.builtIn ? t('ssTplBuiltIn') : t('ssTplCustom')}</span>
                        {x.hasMusic && <Music size={12} className="shrink-0 opacity-60" />}
                      </div>
                      {valid
                        ? <div className="truncate text-[12px] text-xl-fg-60 mt-0.5">{pickText(x.description)}</div>
                        : <div className="text-[11px] text-xl-danger-400 mt-0.5 line-clamp-2">{t('ssTplInvalid')}: {(x.errors ?? []).join('; ')}</div>}
                      {x.warnings?.length ? <div className="truncate text-[11px] text-xl-warning-400 mt-0.5">{x.warnings.join('; ')}</div> : null}
                      {x.dir && <div className="flex items-center gap-1.5 truncate text-[10px] font-mono text-xl-fg-40 mt-1"><FolderOpen size={11} className="shrink-0" /><span className="truncate">{x.dir}</span></div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Focusable group={GROUP} id={`ss-t-${x.id}-use`} sequentialChain={`ss-t-${x.id}`} chainAxis="horizontal" neighbors={nb}
                        onEnter={() => { if (!valid) { play('back'); return; } setTplId(x.id); setMusic(x.hasMusic ? MUSIC_TEMPLATE : MUSIC_NONE); setStep('form'); play('select'); focusLater(`ss-tpl-${x.id}`); }}>
                        {(f) => <button className={cn(btn(f, tplId === x.id), !valid && 'opacity-40')}><Check size={14} />{t('ssTplUse')}</button>}
                      </Focusable>
                      {valid && (
                        <Focusable group={GROUP} id={`ss-t-${x.id}-dup`} sequentialChain={`ss-t-${x.id}`} chainAxis="horizontal" neighbors={nb} onEnter={() => duplicateTpl(x.id)}>
                          {(f) => <button className={btn(f)}>{tplBusy ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}{t('ssTplDuplicate')}</button>}
                        </Focusable>
                      )}
                      {!x.builtIn && valid && (
                        <Focusable group={GROUP} id={`ss-t-${x.id}-ren`} sequentialChain={`ss-t-${x.id}`} chainAxis="horizontal" neighbors={nb} onEnter={() => renameTpl(x)}>
                          {(f) => <button className={btn(f)}><Pencil size={14} />{t('ssTplRename')}</button>}
                        </Focusable>
                      )}
                      {!x.builtIn && (
                        <Focusable group={GROUP} id={`ss-t-${x.id}-del`} sequentialChain={`ss-t-${x.id}`} chainAxis="horizontal" neighbors={nb} onEnter={() => deleteTpl(x.id)}>
                          {(f) => <button className={cn(btn(f, false, true), armedDelete === x.id && 'bg-xl-danger-600 border-xl-danger-600 text-xl-on-accent')}>
                            <Trash2 size={14} />{armedDelete === x.id ? t('confirmA') : t('ssTplDelete')}</button>}
                        </Focusable>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- scelta del brano ---------------- */}
      {/* v3.3.18-dev.7 — l'elenco resta dentro la finestra (segnalazione dell'utente): righe larghe quanto la
          finestra con il nome troncato (niente ingrandimento al focus, che le faceva uscire ai lati), cartella
          in piccolo sotto il nome, elenco che scorre nello spazio che resta sotto il titolo */}
      {step === 'music' && (
        <div className={cn(panel, 'w-[960px] h-[86%] max-h-[86%]')}>
          <div className="flex items-center justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="text-2xl font-black italic uppercase tracking-tighter">{t('ssMusic')}</div>
              <div className="text-[11px] font-mono text-xl-fg-50 mt-1">
                {tracks && tracks.length > 0 ? `${t('ssMusicCount', { count: tracks.length })} · ` : ''}{t('ssMusicPreviewHint', { secs: PREVIEW_S })}
              </div>
            </div>
            <Focusable group={GROUP} id="ss-m-close" neighbors={{ down: firstMusicId, left: firstMusicId }} onEnter={closeMusic}>
              {(f) => (
                <button className={cn('w-10 h-10 shrink-0 rounded-full border flex items-center justify-center transition-all',
                  f ? 'bg-xl-danger-600 border-xl-danger-600 text-xl-on-accent scale-110' : 'border-xl-control-border')}>
                  <X size={18} />
                </button>
              )}
            </Focusable>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar pr-2">
            <div className="flex flex-col gap-2 py-1">
              {tpl?.hasMusic && (
                <Focusable group={GROUP} id="ss-m-tpl" sequentialChain="ss-m" neighbors={{ up: 'ss-m-close' }} onEnter={() => { setMusic(MUSIC_TEMPLATE); stopPreview(); setStep('form'); play('select'); focusLater('ss-music'); }}>
                  {(f) => (
                    <div className={row(f, music === MUSIC_TEMPLATE)}>
                      {previewing === 'ss-m-tpl' ? <Volume2 size={15} className="shrink-0 animate-pulse" /> : <Music size={15} className="shrink-0 opacity-70" />}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{t('ssMusicTemplateShort', { name: pickText(tpl.name) })}</div>
                        <div className={cn('truncate text-[11px] font-mono', f ? 'text-xl-on-accent/70' : 'text-xl-fg-50')}>{pickText(tpl.credits)}</div>
                      </div>
                    </div>
                  )}
                </Focusable>
              )}
              <Focusable group={GROUP} id="ss-m-none" sequentialChain="ss-m" neighbors={firstMusicId === 'ss-m-none' ? { up: 'ss-m-close' } : undefined} onEnter={() => { setMusic(MUSIC_NONE); stopPreview(); setStep('form'); play('select'); focusLater('ss-music'); }}>
                {(f) => (
                  <div className={row(f, music === MUSIC_NONE)}>
                    <Music size={15} className="shrink-0 opacity-30" />
                    <div className="truncate text-sm font-bold">{t('ssMusicNone')}</div>
                  </div>
                )}
              </Focusable>
              {tracks === null && <Loader2 size={16} className="animate-spin text-xl-fg-50" />}
              {tracks && !tracks.length && <div className="text-[11px] text-xl-fg-50 px-1">{t('ssMusicEmpty')}</div>}
              {tracks?.map((tr, i) => {
                const cut = tr.lastIndexOf('/');
                const file = tr.slice(cut + 1).replace(/\.[^.]+$/, '');
                const dir = cut > 0 ? tr.slice(0, cut) : '';
                return (
                  <Focusable key={tr} group={GROUP} id={`ss-m-${i}`} sequentialChain="ss-m" onEnter={() => { setMusic(tr); stopPreview(); setStep('form'); play('select'); focusLater('ss-music'); }}>
                    {(f) => (
                      <div className={row(f, music === tr)} title={tr}>
                        {previewing === `ss-m-${i}` ? <Volume2 size={15} className="shrink-0 animate-pulse" /> : <Music size={15} className="shrink-0 opacity-70" />}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">{file}</div>
                          {dir && <div className={cn('truncate text-[11px] font-mono', f ? 'text-xl-on-accent/70' : 'text-xl-fg-50')}>{dir}</div>}
                        </div>
                      </div>
                    )}
                  </Focusable>
                );
              })}
            </div>
          </div>
          <div className="text-[10px] font-mono text-xl-fg-40 shrink-0">{t('ssMusicHint')}</div>
        </div>
      )}

      {/* ---------------- preparazione ---------------- */}
      {step === 'progress' && job && (
        <div className={cn(panel, 'w-[860px]')}>
          <div className="text-2xl font-black italic uppercase tracking-tighter">{t('ssProgressTitle')}</div>
          <div className="text-sm font-bold truncate">{job.title} · {format} · {duration} s · {pickText(tpl?.name)}</div>
          <div className="flex flex-col gap-2">
            <div className="h-2.5 rounded-full bg-xl-fill-10 overflow-hidden">
              <div className="h-full rounded-full bg-xl-primary-500 transition-[width] duration-500" style={{ width: `${Math.floor(job.progress * 100)}%` }} />
            </div>
            <div className="text-xs font-mono text-xl-fg-60">{Math.floor(job.progress * 100)}%</div>
          </div>
          <div className="text-sm text-xl-fg-60 leading-relaxed">{t('ssProgressHint')}</div>
          <div className="flex items-center justify-end gap-3">
            <Focusable group={GROUP} id="ss-p-cancel" sequentialChain="ss-p" chainAxis="horizontal"
              onEnter={() => { if (armedCancel) cancelJob(); else { setArmedCancel(true); play('select'); } }}>
              {(f) => <button className={cn(btn(f, false, true), armedCancel && 'bg-xl-danger-600 border-xl-danger-600 text-xl-on-accent')}>{armedCancel ? t('confirmA') : t('ssCancel')}</button>}
            </Focusable>
            <Focusable group={GROUP} id="ss-p-bg" sequentialChain="ss-p" chainAxis="horizontal" onEnter={() => { play('back'); onClose(); }}>
              {(f) => <button className={btn(f, true)}>{t('uploadBackground')}</button>}
            </Focusable>
          </div>
        </div>
      )}

      {/* ---------------- esito ---------------- */}
      {step === 'result' && job && (
        <div className={cn(panel, 'w-[860px]')}>
          <div className="flex items-center gap-4">
            {job.state === 'done' ? <Check size={28} className="text-xl-success-400" /> : <AlertTriangle size={28} className="text-xl-danger-400" />}
            <div className="text-2xl font-black italic uppercase tracking-tighter">
              {job.state === 'done' ? t('ssDone') : job.state === 'cancelled' ? t('ssCancelled') : t('ssFailed')}
            </div>
          </div>
          {job.state === 'done' && <div className="text-sm text-xl-fg-60">{t('ssDoneHint')}</div>}
          {job.state === 'error' && <div className="text-sm text-xl-fg-60 font-mono break-words">{job.error}</div>}
          <div className="flex items-center justify-end gap-3">
            <Focusable group={GROUP} id="ss-r-close" sequentialChain="ss-r" chainAxis="horizontal" onEnter={() => { play('back'); onClose(); }}>
              {(f) => <button className={btn(f)}>{t('shareClose')}</button>}
            </Focusable>
            {job.state === 'done' && job.file && (
              <Focusable group={GROUP} id="ss-r-open" sequentialChain="ss-r" chainAxis="horizontal" onEnter={() => onOpenResult(job.file!, job.folder ?? folder)}>
                {(f) => <button className={btn(f, true)}><Play size={14} />{t('ssOpen')}</button>}
              </Focusable>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
});
