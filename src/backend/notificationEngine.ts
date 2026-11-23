/**
 * notificationEngine.ts — Step 15b
 *
 * Backend core del sistema di notifiche.
 * Componenti:
 *   - EventBus       pub/sub interno al daemon
 *   - NotificationQueue  coda con priorità, dedup e TTL
 *   - NotificationStore  persistenza SQLite
 *   - LogBridge      promuove log error/warning/auth a notifiche visibili
 *
 * Dipendenze zero verso server.ts — il daemon importa questo modulo e chiama
 * notificationEngine.emit(event, payload) nei punti chiave.
 */

import Database from 'better-sqlite3';
import path from 'path';
import { mkdirSync } from 'fs';
import { DATA_DIR } from './paths';

// ---------------------------------------------------------------------------
// Tipi
// ---------------------------------------------------------------------------

export type NotificationType =
  | 'info' | 'success' | 'warning' | 'error'
  | 'ai-suggestion' | 'kb-suggestion';

export type NotificationStatus =
  | 'pending' | 'applied' | 'resolved' | 'failed' | 'dismissed';

export interface NotificationAction {
  label:   string;
  handler: string;
  params?: Record<string, string>;
}

export interface StoredNotification {
  id:             string;
  type:           NotificationType;
  status:         NotificationStatus;
  title:          string;
  body:           string;
  // Campi nullable — riflettono le colonne SQLite reali (NULL è un valore
  // esplicito richiesto da better-sqlite3 per i parametri nominati, non
  // solo "assente" — vedi commento in emit() più sotto). `?` da solo
  // (string | undefined) non bastava: null non è assegnabile a undefined,
  // da cui i cast `as any` sparsi nel file prima di questo fix.
  game_id?:       string | null;
  game_title?:    string | null;
  raw_log?:       string | null;
  primary_action?:   string | null;  // JSON serializzato
  secondary_action?: string | null;  // JSON serializzato
  // Step 19d — terzo slot, introdotto per il flusso di installazione
  // manuale di Ubisoft Connect (Continua/Annulla/Sfoglia insieme non
  // entravano nei soli 2 slot esistenti). Generico, riusabile da
  // qualunque notifica futura ne avesse bisogno.
  tertiary_action?:  string | null;  // JSON serializzato
  // Link cliccabile/selezionabile da controller, distinto dai pulsanti
  // azione sopra — es. la pagina ufficiale di download di un launcher
  // terzo. Renderizzato come elemento a sé nella card, non dentro `body`
  // (evita di dover fare parsing di link dentro testo libero).
  link_url?:      string | null;
  link_label?:    string | null;
  source:         string;
  ai_provider?:   string | null;
  confidence?:    string | null;
  created_at:     string;
}

/** Evento emesso internamente dal daemon */
export type EngineEvent =
  | { type: 'download-completed'; gameId: string; gameTitle: string }
  | { type: 'download-error';     gameId: string; gameTitle: string; error: string }
  | { type: 'known-fixes-result'; gameId: string; gameTitle: string; found: boolean; verbs?: string[] }
  | { type: 'launch-error';       gameId: string; gameTitle: string; error: string }
  | { type: 'launch-blocked';     gameId: string; gameTitle: string; reason: string }
  // v3.2.13-dev.1 — terzo gioco rifiutato nella sessione Openbox (massimo 2 giochi negli spazi 1-2)
  | { type: 'launch-limit';       gameId: string; gameTitle: string; max: number }
  // v3.2.13-dev.2 — rilancio di un gioco gia' aperto: solo un avviso, nessuna azione automatica
  | { type: 'launch-already-running'; gameId: string; gameTitle: string }
  | { type: 'auth-error';         store: string; message?: string }
  | { type: 'auth-ok';            store: string }
  | { type: 'runner-installed';   runnerId: string }
  | { type: 'runner-uninstalled'; runnerId: string }
  | { type: 'runner-error';       runnerId: string; error: string }
  | { type: 'validation-prompt';  gameId: string; gameTitle: string }
  | { type: 'shared-launcher-idle'; gameId: string; gameTitle: string; launcherId: string; launcherName: string }
  // v2.0.41-dev.4 — richiesta utente: uno scanner di libreria di un
  // launcher condiviso (Ubisoft Connect, in futuro altri in Fase B) ha
  // trovato un gioco installato DIRETTAMENTE al suo interno che sembra
  // corrispondere (match per titolo normalizzato) a un gioco già
  // presente in libreria da un altro store. MAI un collegamento
  // automatico — filosofia già stabilita per shared-launcher-idle sopra
  // (nessuna automazione silenziosa su una scelta con impatto reale):
  // qui l'impatto è scrivere requiresLauncher sulla riga sbagliata se il
  // match per titolo fosse un falso positivo (es. un remaster con nome
  // quasi identico), quindi si chiede sempre conferma esplicita.
  | { type: 'shared-launcher-native-game-found'; launcherId: string; launcherName: string; nativeTitle: string; targetGameId: string; targetGameTitle: string; targetStore: string }
  // v2.0.41-dev.15 — richiesta utente: "Non ha funzionato" su una
  // validation-prompt (vedi caso 'validation-prompt' sotto) per un
  // launcher condiviso con troubleshootingTips noti (thirdPartyLaunchers.ts)
  // non deve lasciare l'utente a sé stesso — propone i consigli concreti
  // già accumulati per QUESTO launcher specifico, come semplice testo
  // informativo (nessuna action_type/Apply automatico: sono consigli da
  // valutare, non fix a un click che rischierebbero di sovrascrivere una
  // configurazione che l'utente ha già personalizzato di proposito).
  // `tips` arriva già nella lingua corretta (localizzato dal chiamante,
  // non qui — stesso principio di localizedSolution in knowledgeBase.ts).
  | { type: 'launcher-troubleshooting-tips'; launcherName: string; gameId: string; gameTitle: string; tips: string[] }
  | { type: 'system';             message: string; level: 'info' | 'warning' | 'error' }
  // v3.2.29-dev.3 — screenshot archiviato (mediaLibrary.ts): una sola notifica per gioco, col conteggio
  | { type: 'media-screenshot';   gameId: string; gameTitle: string; folder: string }
  // v3.2.29-dev.6 — clip chiusa nella cache temporanea: una notifica per gioco, col numero di clip in attesa
  | { type: 'media-clip';         gameId: string; gameTitle: string; count: number }
  // v3.2.29-dev.7 — esito del salvataggio di una clip temporanea dalla sezione Multimedia
  | { type: 'media-clip-saved';   gameId: string; gameTitle: string; ok: boolean; quality: string; error?: string; slideshow?: boolean }  // v3.4.28-dev.1 — slideshow: presentazione salvata
  // v3.2.29-dev.13 — esito di una condivisione (src/backend/share/registry.ts)
  | { type: 'share-result'; gameId: string; gameTitle: string; ok: boolean; provider: string; providerName: string;
      jobId: string; url?: string; code?: string; isPrivate: boolean };

// ---------------------------------------------------------------------------
// NotificationStore — SQLite
// ---------------------------------------------------------------------------

class NotificationStore {
  private db: InstanceType<typeof Database>;

  constructor() {
    mkdirSync(DATA_DIR, { recursive: true });
    this.db = new Database(path.join(DATA_DIR, 'x-launcher.db'));
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notifications (
        id              TEXT PRIMARY KEY,
        type            TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'pending',
        title           TEXT NOT NULL,
        body            TEXT NOT NULL,
        game_id         TEXT,
        game_title      TEXT,
        raw_log         TEXT,
        primary_action  TEXT,
        secondary_action TEXT,
        source          TEXT NOT NULL DEFAULT 'system',
        ai_provider     TEXT,
        confidence      TEXT,
        created_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    // Step 19d — migrazione sicura per DB già esistenti: la tabella sopra
    // potrebbe già esistere senza queste 3 colonne. Stesso pattern
    // "verifica prima di alterare" già in uso in db.ts, adattato qui dove
    // non c'è un array existingCols precalcolato.
    const existingCols = (this.db.prepare(`PRAGMA table_info(notifications)`).all() as { name: string }[]).map(c => c.name);
    if (!existingCols.includes('tertiary_action')) {
      this.db.exec(`ALTER TABLE notifications ADD COLUMN tertiary_action TEXT`);
    }
    if (!existingCols.includes('link_url')) {
      this.db.exec(`ALTER TABLE notifications ADD COLUMN link_url TEXT`);
    }
    if (!existingCols.includes('link_label')) {
      this.db.exec(`ALTER TABLE notifications ADD COLUMN link_label TEXT`);
    }
  }

  insert(n: StoredNotification): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO notifications
        (id, type, status, title, body, game_id, game_title, raw_log,
         primary_action, secondary_action, tertiary_action, link_url, link_label,
         source, ai_provider, confidence, created_at)
      VALUES
        (@id, @type, @status, @title, @body, @game_id, @game_title, @raw_log,
         @primary_action, @secondary_action, @tertiary_action, @link_url, @link_label,
         @source, @ai_provider, @confidence, @created_at)
    `).run(n);
  }

  updateStatus(id: string, status: NotificationStatus): void {
    this.db.prepare(`UPDATE notifications SET status = ? WHERE id = ?`).run(status, id);
  }

  /** v3.2.29-dev.3 — stato di una notifica (undefined se non esiste). */
  getStatus(id: string): NotificationStatus | undefined {
    const row = this.db.prepare(`SELECT status FROM notifications WHERE id = ?`).get(id) as { status: NotificationStatus } | undefined;
    return row?.status;
  }

  getRecent(limit = 100): StoredNotification[] {
    return this.db.prepare(
      `SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?`
    ).all(limit) as StoredNotification[];
  }

  getPending(): StoredNotification[] {
    return this.db.prepare(
      `SELECT * FROM notifications WHERE status IN ('pending','applied') ORDER BY created_at DESC`
    ).all() as StoredNotification[];
  }
}

// ---------------------------------------------------------------------------
// NotificationQueue — dedup in memoria
// ---------------------------------------------------------------------------

class NotificationQueue {
  /** Ultime notifiche in memoria per la dedup per fingerprint */
  private recentFingerprints = new Map<string, number>();
  private readonly DEDUP_WINDOW_MS = 30_000; // 30s

  /** Ritorna true se la notifica è un duplicato recente */
  isDuplicate(fingerprint: string): boolean {
    const lastSeen = this.recentFingerprints.get(fingerprint);
    if (lastSeen && Date.now() - lastSeen < this.DEDUP_WINDOW_MS) return true;
    this.recentFingerprints.set(fingerprint, Date.now());
    // Pulizia periodica
    if (this.recentFingerprints.size > 200) {
      const cutoff = Date.now() - this.DEDUP_WINDOW_MS;
      for (const [k, v] of this.recentFingerprints) {
        if (v < cutoff) this.recentFingerprints.delete(k);
      }
    }
    return false;
  }
}

// ---------------------------------------------------------------------------
// EventBus + LogBridge + NotificationEngine principale
// ---------------------------------------------------------------------------

type SSEBroadcastFn = (event: string, payload: object) => void;
type EventListener = (event: EngineEvent) => void;

class NotificationEngine {
  private store    = new NotificationStore();
  private queue    = new NotificationQueue();
  private listeners: EventListener[] = [];
  private broadcast: SSEBroadcastFn | null = null;

  /** Registra la funzione di broadcast SSE del server */
  setBroadcast(fn: SSEBroadcastFn) {
    this.broadcast = fn;
  }

  /** Aggiunge un listener interno (per estensioni future) */
  on(listener: EventListener) {
    this.listeners.push(listener);
  }

  /**
   * v2.0.41-dev.35 — richiesta implicita: `on()` sopra non aveva mai un
   * corrispondente `off()` — chi si registra (es. l'orchestrazione della
   * splash di lancio, un listener per gioco lanciato) deve poter
   * rimuoversi quando non serve più, altrimenti l'array cresce senza
   * limite per l'intera durata della sessione.
   */
  off(listener: EventListener) {
    this.listeners = this.listeners.filter(l => l !== listener);
  }

  /** Punto centrale di ingresso eventi dal daemon */
  emit(event: EngineEvent) {
    this.listeners.forEach(l => l(event));
    const notif = this.eventToNotification(event);
    if (!notif) return;
    // v3.2.29-dev.3 — gli screenshot sostituiscono la notifica precedente dello stesso gioco (stesso
    // titolo, conteggio nel corpo): la dedup a 30 s per titolo la scarterebbe.
    this.push(notif, event.type !== 'media-screenshot' && event.type !== 'media-clip' && event.type !== 'media-clip-saved' && event.type !== 'share-result');

    // v0.99.90 — Step 15d, collegamento finale: se la KB locale non ha
    // trovato nulla per un errore di download/lancio (riconoscibile qui
    // da source==='system' nel branch specifico di questi due eventi,
    // vedi eventToNotification — l'unica alternativa è source==='kb'
    // quando la KB HA trovato un match), prova l'AI advisor in
    // background. emit() resta sincrono — l'utente vede subito la
    // notifica di errore generica già pushata sopra; l'eventuale esito
    // AI arriva come notifica separata quando pronto, dato che la
    // chiamata di rete è per natura asincrona e non deve bloccare il
    // resto del daemon nel frattempo.
    if (
      (event.type === 'download-error' || event.type === 'launch-error') &&
      notif.source === 'system' &&
      event.error
    ) {
      this.tryAIAdvisor(event.gameId, event.gameTitle, event.error).catch(err => {
        // Difesa ulteriore: tryAIAdvisor non dovrebbe mai lanciare (ogni
        // suo passo è già avvolto in try/catch), ma un .catch() qui è
        // gratuito e ci protegge da qualunque svista futura — un
        // fallimento in questo percorso in background non deve mai
        // propagarsi oltre un log.
        console.error('[AI] tryAIAdvisor failed unexpectedly:', err);
      });
    }
  }

  /**
   * v0.99.90 — Step 15d: interroga l'AI advisor (KB locale già esclusa a
   * monte, vedi emit()) e traduce l'esito in una notifica. Le tre
   * etichette "[EXPERIMENTAL]" sui titoli sono un requisito fisso deciso
   * in fase di progettazione, non opzionale — vedi la nota estesa in
   * aiProviders/base.ts sul perché.
   */
  private async tryAIAdvisor(gameId: string, gameTitle: string, errorText: string) {
    const { runAdvisor } = await import('./aiProviders/orchestrator');
    const result = await runAdvisor(gameId, gameTitle, errorText);

    if (!result.response) {
      // Nessun provider AI abilitato/configurato — l'utente non ha
      // attivato questa funzione, non deve vedere alcuna notifica a
      // riguardo. La notifica di errore generica già emessa resta
      // l'unico segnale, esattamente come prima di questo step.
      return;
    }

    const response = result.response;
    const providerLabel = result.providerName ? ` (${result.providerName})` : '';
    const lang = readAppConfig().language;

    // v0.99.90 — Step 15d: contatore budget token, stile "hai usato X di Y
    // token questo mese" discusso in fase di progettazione — mai
    // implementato fino ad ora nonostante il dato (TokenUsage) fosse già
    // disponibile e loggato. Costruito qui, appeso in coda al corpo di
    // ogni notifica AI, invece che in un componente a parte: la notifica
    // è già il punto in cui l'utente vede il costo di questa specifica
    // chiamata, ha senso mostrargli lì anche il totale del mese.
    // v1.1.61 — toLocaleString('it-IT') era fisso indipendentemente dalla
    // lingua (stesso bug già corretto lato frontend in v1.1.43 per lo
    // stesso identico conteggio, qui mai portato).
    const usageLine = (result.usageThisMonth !== undefined && result.monthlyBudget !== undefined)
      ? (lang === 'en'
          ? `\n\n💠 ${result.usageThisMonth.toLocaleString('en-US')} / ${result.monthlyBudget.toLocaleString('en-US')} tokens this month`
          : `\n\n💠 ${result.usageThisMonth.toLocaleString('it-IT')} / ${result.monthlyBudget.toLocaleString('it-IT')} token questo mese`)
      : '';

    if (response.kind === 'suggestion') {
      const s = response.suggestion;
      this.push({
        id: this.mkId(), type: 'ai-suggestion', status: 'pending',
        title: lang === 'en' ? `[EXPERIMENTAL] AI suggestion${providerLabel} — ${gameTitle}` : `[EXPERIMENTAL] Suggerimento AI${providerLabel} — ${gameTitle}`,
        body: s.solution + usageLine,
        game_id: gameId, game_title: gameTitle,
        raw_log: errorText,
        source: 'ai',
        ai_provider: result.providerName,
        confidence: s.confidence,
        created_at: this.now(),
        primary_action: s.actionType !== 'none'
          ? JSON.stringify({ label: this.actionLabel(s.actionType, s.actionParams, lang), handler: s.actionType, params: s.actionParams })
          : undefined,
      });
    } else if (response.kind === 'clarify') {
      // v0.99.90 — versione semplificata di questo step: domanda e
      // opzioni mostrate come testo informativo, non ancora come
      // pulsanti interattivi cliccabili — una vera cascata di scelte
      // multiple richiede un componente frontend nuovo (le notifiche
      // oggi supportano solo un'azione primaria + una secondaria),
      // lasciato come sviluppo successivo (annotato in roadmap).
      // L'obiettivo qui era che l'intera pipeline prompt→risposta a tre
      // esiti→notifica funzionasse end-to-end anche per questo caso, non
      // ancora che fosse pienamente interattiva.
      this.push({
        id: this.mkId(), type: 'info', status: 'pending',
        title: lang === 'en' ? `[EXPERIMENTAL] AI${providerLabel} needs more information — ${gameTitle}` : `[EXPERIMENTAL] L'AI${providerLabel} ha bisogno di più informazioni — ${gameTitle}`,
        body: lang === 'en'
          ? `${response.question}\n\nPossible options: ${response.options.join(' / ')}\n\n(interactive answering not yet available in this version — continue with manual debugging in the meantime)${usageLine}`
          : `${response.question}\n\nOpzioni possibili: ${response.options.join(' / ')}\n\n(risposta interattiva non ancora disponibile in questa versione — prosegui con il debug manuale nel frattempo)${usageLine}`,
        game_id: gameId, game_title: gameTitle,
        raw_log: errorText, source: 'ai', created_at: this.now(),
      });
    } else {
      // give_up — informativo, nessuna azione richiesta all'utente.
      this.push({
        id: this.mkId(), type: 'info', status: 'dismissed',
        title: lang === 'en' ? `[EXPERIMENTAL] AI${providerLabel} found no solution — ${gameTitle}` : `[EXPERIMENTAL] L'AI${providerLabel} non ha trovato una soluzione — ${gameTitle}`,
        body: response.reason + usageLine,
        game_id: gameId, game_title: gameTitle,
        raw_log: errorText, source: 'ai', created_at: this.now(),
      });
    }
  }

  /** LogBridge — chiamato da writeLog/addLog per promuovere certi livelli */
  bridgeLog(level: string, message: string) {
    if (level === 'error') {
      this.emit({ type: 'system', message, level: 'error' });
    } else if (level === 'warning') {
      this.emit({ type: 'system', message, level: 'warning' });
    } else if (level === 'auth') {
      // auth è gestito tramite eventi specifici dal daemon
    }
  }

  /** Aggiorna lo stato di una notifica (confirmed/failed dall'utente) */
  updateStatus(id: string, status: NotificationStatus) {
    this.store.updateStatus(id, status);
    this.broadcast?.('notification-updated', { id, status });
  }

  /** Recupera notifiche recenti per il polling iniziale */
  getRecent(limit = 100) {
    return this.store.getRecent(limit);
  }

  getPending() {
    return this.store.getPending();
  }

  // ── Privato ──────────────────────────────────────────────────────────────

  private push(notif: StoredNotification, dedup = true) {
    const fingerprint = `${notif.type}:${notif.title}:${notif.game_id ?? ''}`;
    if (dedup && this.queue.isDuplicate(fingerprint)) return;

    // v0.99.38 — FIX CRASH: better-sqlite3 con parametri nominati
    // (@raw_log, @primary_action, ecc.) richiede che la CHIAVE esista
    // nell'oggetto passato a .run(), anche solo per valorizzarla a null —
    // una chiave del tutto assente fa fallire il bind con "RangeError:
    // Missing named parameter", e se non intercettato può portarsi giù
    // l'intero processo Node (successo davvero: un caso di
    // eventToNotification senza tutti i campi ha crashato il daemon a
    // metà sessione). Verificato che 8 blocchi su 15 in eventToNotification
    // avevano questo problema — invece di correggerli uno per uno (facile
    // dimenticarsene in un blocco futuro), normalizziamo qui, nell'unico
    // punto per cui passa ogni notifica prima di arrivare a SQLite.
    // Campi esplicitamente impostati da eventToNotification vincono
    // comunque sui default null, grazie all'ordine dello spread.
    const complete: StoredNotification = {
      game_id: null, game_title: null, raw_log: null,
      primary_action: null, secondary_action: null,
      tertiary_action: null, link_url: null, link_label: null,
      ai_provider: null, confidence: null,
      ...notif,
    };

    try {
      this.store.insert(complete);
    } catch (err) {
      // Difesa aggiuntiva: qualunque altro motivo di fallimento
      // dell'insert (DB locked, disco pieno, ecc.) non deve MAI poter
      // crashare il daemon solo perché una notifica non è stata scritta.
      // console.error invece di writeLog (logger.ts) per non introdurre
      // un nuovo accoppiamento tra moduli solo per un percorso di
      // fallback così raro.
      console.error(`[NOTIFY] Failed to write notification:`, err);
      return;
    }
    this.broadcast?.('notification', complete);
  }

  private mkId() {
    return `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  private now() {
    return new Date().toISOString();
  }

  // Step 19b (v1.1.61) — audit del contenuto delle notifiche: titoli e
  // corpi qui sotto erano tutti letterali in italiano, indipendentemente
  // dalla lingua UI configurata (a differenza del testo del pannello
  // Notifiche stesso, già bilingue dal v1.1.52 — questo è il contenuto
  // delle singole notifiche, generato qui). notificationEngine.ts gira
  // lato backend, senza accesso a i18next/ai file di traduzione del
  // frontend: stesso approccio già usato per buildSystemPrompt in
  // aiProviders/base.ts, un helper minimo invece di un sistema i18n
  // completo per ~20 stringhe in un solo file.
  private actionLabel(actionType: string, params: Record<string, string>, lang: 'it' | 'en'): string {
    switch (actionType) {
      case 'winetricks':    return lang === 'en' ? `Install ${params.verbs ?? 'dependencies'}` : `Installa ${params.verbs ?? 'dipendenze'}`;
      case 'config_patch':  return lang === 'en' ? 'Apply configuration' : 'Applica configurazione';
      case 'relaunch':      return lang === 'en' ? 'Relaunch game' : 'Riavvia gioco';
      case 'open_section':  return params.section === 'accounts' ? (lang === 'en' ? 'Go to Accounts' : 'Vai agli Account')
                                  : params.section === 'plugins'  ? (lang === 'en' ? 'Go to Plugins' : 'Vai ai Plugin')
                                  : (lang === 'en' ? 'Open settings' : 'Apri impostazioni');
      default:              return lang === 'en' ? 'Apply' : 'Applica';
    }
  }

  // v3.2.29-dev.3 — notifica degli screenshot ancora aperta per ogni gioco (id e conteggio)
  private mediaShotBatches = new Map<string, { id: string; count: number }>();
  // v3.2.29-dev.6 — notifica delle clip temporanee ancora aperta per ogni gioco
  private mediaClipNotif = new Map<string, string>();

  private eventToNotification(event: EngineEvent): StoredNotification | null {
    const lang = readAppConfig().language;
    switch (event.type) {

      case 'share-result': {
        // Riuscita: «Mostra QR del link» apre il QR del video nella Dashboard (handler show_qr).
        // Non riuscita: «Riprova» ripete l'invio con gli stessi testi (handler share_retry).
        const en = lang === 'en';
        const why: Record<string, [string, string]> = {
          'quota':          ['Daily upload quota of the Google Cloud project used up: try again tomorrow.', 'Quota giornaliera di caricamenti del progetto Google Cloud esaurita: riprova domani.'],
          'upload-limit':   ['YouTube upload limit reached for this channel: try again later.', 'Limite di caricamenti del canale raggiunto: riprova più tardi.'],
          'not-connected':  ['The account is no longer connected: sign in again from Share.', 'L\'account non è più collegato: accedi di nuovo da Condividi.'],
          'no-channel':     ['The Google account has no YouTube channel.', 'L\'account Google non ha un canale YouTube.'],
          'network':        ['Connection lost during the upload.', 'Connessione persa durante il caricamento.'],
          'source-missing': ['The file is no longer available.', 'Il file non è più disponibile.'],
          'watermark-failed': ['The watermark could not be applied (details in the daemon log).', 'Non è stato possibile applicare la filigrana (dettagli nel log del demone).'],
        };
        const reason = event.code ? (why[event.code]?.[en ? 0 : 1] ?? (en ? `Error: ${event.code}.` : `Errore: ${event.code}.`)) : '';
        return {
          id: this.mkId(), type: event.ok ? 'success' : 'error', status: 'pending',
          title: event.ok
            ? (en ? `Shared on ${event.providerName} — ${event.gameTitle}` : `Condiviso su ${event.providerName} — ${event.gameTitle}`)
            : (en ? `Sharing failed — ${event.gameTitle}` : `Condivisione non riuscita — ${event.gameTitle}`),
          body: event.ok
            ? (event.isPrivate
                ? (en ? `Uploaded as a private video: ${event.url}` : `Caricato come video privato: ${event.url}`)
                : (en ? `Published: ${event.url}` : `Pubblicato: ${event.url}`))
            : `${event.providerName} · ${reason}`,
          game_id: event.gameId || null, game_title: event.gameTitle || null,
          primary_action: event.ok
            ? JSON.stringify({ label: en ? 'Show link QR code' : 'Mostra QR del link', handler: 'show_qr', params: { url: event.url, title: event.gameTitle } })
            : JSON.stringify({ label: en ? 'Retry' : 'Riprova', handler: 'share_retry', params: { jobId: event.jobId } }),
          source: 'system', created_at: this.now(),
        };
      }

      case 'media-clip-saved':
        return {
          id: this.mkId(), type: event.ok ? 'success' : 'error', status: 'pending',
          title: event.slideshow
            ? (lang === 'en' ? `Slideshow ready — ${event.gameTitle}` : `Presentazione pronta — ${event.gameTitle}`)
            : event.ok
            ? (lang === 'en' ? `Clip saved — ${event.gameTitle}` : `Clip salvata — ${event.gameTitle}`)
            : (lang === 'en' ? `Clip not saved — ${event.gameTitle}` : `Clip non salvata — ${event.gameTitle}`),
          body: event.ok && event.slideshow
            ? (lang === 'en' ? `Saved among the game's clips (${event.quality}).` : `Salvata fra le clip del gioco (${event.quality}).`)
            : event.ok
            ? (lang === 'en' ? `Saved in the game's Clip folder (${event.quality === 'native' ? 'native resolution' : event.quality}).`
                             : `Salvata nella cartella Clip del gioco (${event.quality === 'native' ? 'risoluzione nativa' : event.quality}).`)
            : (event.error || (lang === 'en' ? 'Conversion failed.' : 'Conversione non riuscita.')),
          game_id: event.gameId, game_title: event.gameTitle,
          primary_action: JSON.stringify({ label: lang === 'en' ? 'Open Multimedia' : 'Apri Multimedia', handler: 'open_section', params: { section: 'multimedia' } }),
          source: 'system', created_at: this.now(),
        };

      case 'media-clip': {
        // Come gli screenshot: una sola notifica per gioco, sostituita a ogni clip (il conteggio è quello
        // reale delle clip temporanee del gioco, la cache ne tiene al massimo 3 in tutto).
        // v3.2.29-dev.7 — conteggio 0 (clip salvate o scartate dalla sezione Multimedia): la notifica sparisce.
        const prevId = this.mediaClipNotif.get(event.gameId);
        if (prevId && this.store.getStatus(prevId) === 'pending') this.store.updateStatus(prevId, 'dismissed');
        if (event.count <= 0) {
          this.mediaClipNotif.delete(event.gameId);
          if (prevId) this.broadcast?.('notification-dismissed', { id: prevId });
          return null;
        }
        const id = this.mkId();
        this.mediaClipNotif.set(event.gameId, id);
        const n = Math.max(1, event.count);
        return {
          id, type: 'success', status: 'pending',
          title: lang === 'en' ? `Clips to review — ${event.gameTitle}` : `Clip da rivedere — ${event.gameTitle}`,
          body: lang === 'en'
            ? `${n === 1 ? '1 temporary clip' : `${n} temporary clips`} waiting. Unsaved clips are deleted at shutdown; the cache keeps at most 3.`
            : `${n === 1 ? '1 clip temporanea' : `${n} clip temporanee`} in attesa. Le clip non salvate si cancellano allo spegnimento; la cache ne tiene al massimo 3.`,
          game_id: event.gameId, game_title: event.gameTitle,
          primary_action: JSON.stringify({ label: lang === 'en' ? 'Open Multimedia' : 'Apri Multimedia', handler: 'open_section', params: { section: 'multimedia' } }),
          source: 'system', created_at: this.now(),
        };
      }

      case 'media-screenshot': {
        // Una sola notifica per gioco: se la precedente non è stata ancora chiusa dall'utente il
        // conteggio prosegue e la vecchia viene archiviata (la Dashboard sostituisce già le notifiche
        // in attesa con lo stesso gioco e lo stesso titolo); chiusa quella, si riparte da 1.
        const prev = this.mediaShotBatches.get(event.gameId);
        let count = 1;
        if (prev && this.store.getStatus(prev.id) === 'pending') {
          count = prev.count + 1;
          this.store.updateStatus(prev.id, 'dismissed');
        }
        const id = this.mkId();
        this.mediaShotBatches.set(event.gameId, { id, count });
        return {
          id, type: 'success', status: 'pending',
          title: lang === 'en' ? `New screenshots — ${event.gameTitle}` : `Nuovi screenshot — ${event.gameTitle}`,
          body: lang === 'en'
            ? (count === 1 ? '1 new screenshot saved in the Multimedia folder.' : `${count} new screenshots saved in the Multimedia folder.`)
            : (count === 1 ? '1 nuovo screenshot salvato nella cartella Multimedia.' : `${count} nuovi screenshot salvati nella cartella Multimedia.`),
          game_id: event.gameId, game_title: event.gameTitle,
          primary_action: JSON.stringify({ label: lang === 'en' ? 'Open Multimedia' : 'Apri Multimedia', handler: 'open_section', params: { section: 'multimedia' } }),
          source: 'system', created_at: this.now(),
        };
      }

      case 'download-completed':
        return {
          id: this.mkId(), type: 'success', status: 'pending',
          title: lang === 'en' ? `${event.gameTitle} installed` : `${event.gameTitle} installato`,
          body: lang === 'en' ? 'Installation complete. The game is ready to launch.' : 'Installazione completata. Il gioco è pronto per essere avviato.',
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'system', created_at: this.now(),
        };

      case 'known-fixes-result':
        return event.found
          ? {
              id: this.mkId(), type: 'info', status: 'pending',
              title: lang === 'en' ? `Known fix found (Heroic) — ${event.gameTitle}` : `Known fix trovato (Heroic) — ${event.gameTitle}`,
              body: lang === 'en'
                ? `Dependencies applied and saved as the default configuration: ${(event.verbs ?? []).join(', ')}`
                : `Dipendenze applicate e salvate come configurazione predefinita: ${(event.verbs ?? []).join(', ')}`,
              game_id: event.gameId, game_title: event.gameTitle,
              source: 'system', created_at: this.now(),
            }
          : {
              id: this.mkId(), type: 'info', status: 'pending',
              title: lang === 'en' ? `No known fix (Heroic) — ${event.gameTitle}` : `Nessun known fix (Heroic) — ${event.gameTitle}`,
              body: lang === 'en' ? 'Installing with the default configured verbs.' : 'Installazione con i verb configurati di default.',
              game_id: event.gameId, game_title: event.gameTitle,
              source: 'system', created_at: this.now(),
            };

      case 'download-error': {
        const kbMatchDl = event.error ? knowledgeBase.lookup(event.error) : null;
        if (kbMatchDl) {
          const entry = kbMatchDl.entry;
          const actionParams = (() => { try { return JSON.parse(entry.action_params); } catch { return {}; } })();
          return {
            id: this.mkId(), type: 'kb-suggestion', status: 'pending',
            title: lang === 'en' ? `Known solution — ${event.gameTitle}` : `Soluzione nota — ${event.gameTitle}`,
            body: localizedSolution(entry, lang),
            game_id: event.gameId, game_title: event.gameTitle,
            raw_log: event.error,
            source: 'kb',
            created_at: this.now(),
            primary_action: entry.action_type !== 'none'
              ? JSON.stringify({ label: this.actionLabel(entry.action_type, actionParams, lang), handler: entry.action_type, params: actionParams })
              : undefined,
          };
        }
        return {
          id: this.mkId(), type: 'error', status: 'pending',
          title: lang === 'en' ? `Installation error — ${event.gameTitle}` : `Errore installazione — ${event.gameTitle}`,
          body: event.error || (lang === 'en' ? 'An error occurred during download or installation.' : "Errore durante il download o l'installazione."),
          game_id: event.gameId, game_title: event.gameTitle,
          raw_log: event.error, source: 'system', created_at: this.now(),
        };
      }

      case 'launch-error': {
        // Consulta KB prima di emettere errore generico
        const kbMatch = event.error ? knowledgeBase.lookup(event.error) : null;
        if (kbMatch) {
          const entry = kbMatch.entry;
          const actionParams = (() => { try { return JSON.parse(entry.action_params); } catch { return {}; } })();
          return {
            id: this.mkId(), type: 'kb-suggestion', status: 'pending',
            title: lang === 'en' ? `Known solution — ${event.gameTitle}` : `Soluzione nota — ${event.gameTitle}`,
            body: localizedSolution(entry, lang),
            game_id: event.gameId, game_title: event.gameTitle,
            raw_log: event.error,
            source: 'kb',
            created_at: this.now(),
            primary_action: entry.action_type !== 'none'
              ? JSON.stringify({ label: this.actionLabel(entry.action_type, actionParams, lang), handler: entry.action_type, params: actionParams })
              : undefined,
          };
        }
        return {
          id: this.mkId(), type: 'error', status: 'pending',
          title: lang === 'en' ? `Launch failed — ${event.gameTitle}` : `Avvio fallito — ${event.gameTitle}`,
          body: event.error || (lang === 'en' ? "The game didn't start correctly." : 'Il gioco non si è avviato correttamente.'),
          game_id: event.gameId, game_title: event.gameTitle,
          raw_log: event.error, source: 'system', created_at: this.now(),
        };
      }

      case 'launch-blocked':
        return {
          id: this.mkId(), type: 'warning', status: 'pending',
          title: lang === 'en' ? `Launch blocked — ${event.gameTitle}` : `Avvio bloccato — ${event.gameTitle}`,
          body: event.reason,
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'system', created_at: this.now(),
          primary_action: JSON.stringify({ label: lang === 'en' ? 'Plugin Settings' : 'Impostazioni Plugin', handler: 'open_section', params: { section: 'plugins' } }),
        };

      case 'launch-already-running':
        return {
          id: this.mkId(), type: 'warning', status: 'pending',
          title: lang === 'en' ? `Already running — ${event.gameTitle}` : `Già in esecuzione — ${event.gameTitle}`,
          body: lang === 'en'
            ? `${event.gameTitle} is already open, so it was not launched a second time. You can go back to it, or close it from the game itself or from the Process Manager.`
            : `${event.gameTitle} è già aperto, quindi non è stato avviato una seconda volta. Puoi tornarci, oppure chiuderlo dal gioco stesso o dal Gestore dei processi.`,
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'system', created_at: this.now(),
        };

      case 'launch-limit':
        return {
          id: this.mkId(), type: 'warning', status: 'pending',
          title: lang === 'en' ? `Launch not possible — ${event.gameTitle}` : `Avvio non possibile — ${event.gameTitle}`,
          body: lang === 'en'
            ? `You can run at most ${event.max} games at the same time. Close one of the open games and try again. Steam games and Steam Big Picture open in their own space and don't count.`
            : `Puoi tenere aperti al massimo ${event.max} giochi contemporaneamente. Chiudi uno dei giochi aperti e riprova. I giochi Steam e Steam Big Picture si aprono nel loro spazio e non rientrano nel conteggio.`,
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'system', created_at: this.now(),
        };

      case 'auth-error':
        return {
          id: this.mkId(), type: 'warning', status: 'pending',
          title: lang === 'en' ? `Session expired — ${event.store}` : `Sessione scaduta — ${event.store}`,
          body: event.message || (lang === 'en' ? 'The session has expired. Sign in again from the account settings.' : 'La sessione è scaduta. Accedi di nuovo dalle impostazioni account.'),
          source: 'system', created_at: this.now(),
          primary_action: JSON.stringify({ label: lang === 'en' ? 'Go to Accounts' : 'Vai agli Account', handler: 'open_section', params: { section: 'accounts' } }),
          game_id: null, game_title: null, raw_log: null,
          secondary_action: null, ai_provider: null, confidence: null,
        };

      case 'auth-ok':
        return {
          id: this.mkId(), type: 'success', status: 'pending',
          title: lang === 'en' ? `${event.store} — authentication complete` : `${event.store} — autenticazione completata`,
          body: lang === 'en' ? 'Session active. The library will be synced.' : 'Sessione attiva. La libreria verrà sincronizzata.',
          source: 'system', created_at: this.now(),
          game_id: null, game_title: null, raw_log: null,
          primary_action: null, secondary_action: null,
          ai_provider: null, confidence: null,
        };

      case 'runner-installed':
        return {
          id: this.mkId(), type: 'success', status: 'pending',
          title: lang === 'en' ? `Runner installed — ${event.runnerId}` : `Runner installato — ${event.runnerId}`,
          body: lang === 'en' ? 'The runner is available for use in compatibility profiles.' : 'Il runner è disponibile per l\'uso nei profili di compatibilità.',
          source: 'system', created_at: this.now(),
          game_id: null, game_title: null, raw_log: null,
          primary_action: null, secondary_action: null,
          ai_provider: null, confidence: null,
        };

      case 'runner-uninstalled':
        return {
          id: this.mkId(), type: 'success', status: 'pending',
          title: lang === 'en' ? `Runner uninstalled — ${event.runnerId}` : `Runner disinstallato — ${event.runnerId}`,
          body: lang === 'en' ? 'The runner has been removed. No longer available in compatibility profiles.' : 'Il runner è stato rimosso. Non più disponibile nei profili di compatibilità.',
          source: 'system', created_at: this.now(),
          game_id: null, game_title: null, raw_log: null,
          primary_action: null, secondary_action: null,
          ai_provider: null, confidence: null,
        };

      case 'runner-error':
        return {
          id: this.mkId(), type: 'error', status: 'pending',
          title: lang === 'en' ? `Runner installation error — ${event.runnerId}` : `Errore installazione runner — ${event.runnerId}`,
          body: event.error,
          raw_log: event.error, source: 'system', created_at: this.now(),
          game_id: null, game_title: null,
          primary_action: null, secondary_action: null,
          ai_provider: null, confidence: null,
        };

      case 'validation-prompt':
        // v0.99.38 — test protocol: chiude il cerchio del sistema di
        // verifica per-gioco (badge 'verified'/'verification_method').
        // status 'applied' fin da subito, non 'pending': riusa
        // esattamente lo stesso blocco UI "✅ Ha funzionato / ❌ Non ha
        // funzionato" già costruito per il feedback sui suggerimenti KB
        // (vedi src/App.tsx, isDone/notif.status==='applied') — qui non
        // c'è un "fix da applicare" prima, la domanda è diretta, quindi
        // saltiamo lo stato 'pending' con la sua action singola e andiamo
        // dritti alle due scelte. source: 'validation' (non 'kb'/'ai')
        // cosi resolveNotification non attiva per errore il writeback
        // della knowledge base per questo tipo di notifica.
        return {
          id: this.mkId(), type: 'info', status: 'applied',
          title: lang === 'en' ? `${event.gameTitle} — did it work?` : `${event.gameTitle} — ha funzionato?`,
          body: lang === 'en'
            ? "The game just closed. If it worked correctly, confirm to mark it as verified with the current configuration (runner, verbs, launch arguments). If it didn't work, it'll stay unverified and the question will reappear the next time it closes."
            : 'Il gioco si è appena chiuso. Se ha funzionato correttamente, conferma per marcarlo come verificato con la configurazione attuale (runner, verb, argomenti di lancio). Se non ha funzionato, resterà da testare e la domanda ricomparirà alla prossima chiusura.',
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'validation', created_at: this.now(),
          // v0.99.38 — FIX CRASH: better-sqlite3 con parametri nominati
          // (@raw_log, @primary_action, ecc.) richiede che la CHIAVE esista
          // nell'oggetto passato a .run(), anche solo per valorizzarla a
          // null — un campo del tutto assente (non undefined: assente)
          // fa fallire il bind con "RangeError: Missing named parameter",
          // che qui accadeva dentro un setInterval non protetto da
          // try/catch a monte, portando giù l'intero processo Node. Altri
          // case di questo stesso switch (runner-installed, auth-ok, ecc.)
          // già seguono questo pattern — qui mancava.
          raw_log: null, primary_action: null, secondary_action: null,
          ai_provider: null, confidence: null,
        };

      case 'shared-launcher-idle':
        // v1.5.20-dev.22 — richiesta utente: filosofia della Dashboard,
        // mai un'automazione silenziosa quando la scelta ha un impatto
        // reale — alla chiusura di un gioco che usa un launcher
        // condiviso, chiediamo esplicitamente se tenerlo pronto per il
        // prossimo gioco che ne dipende o chiuderlo. Emessa da
        // gameManager.ts SOLO se il launcher risulta ANCORA in
        // esecuzione a quel punto (altrimenti non c'è nulla da chiedere).
        return {
          id: this.mkId(), type: 'info', status: 'pending',
          title: lang === 'en' ? `${event.launcherName} is still open` : `${event.launcherName} è ancora aperto`,
          body: lang === 'en'
            ? 'Keep it ready in the background for the next game that needs it, or close it now?'
            : 'Vuoi tenerlo pronto in background per il prossimo gioco che lo richiede, o chiuderlo ora?',
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'system', created_at: this.now(),
          primary_action: JSON.stringify({
            label: lang === 'en' ? 'Close now' : 'Chiudi ora',
            handler: 'close_shared_launcher',
            params: { launcherId: event.launcherId },
          }),
          secondary_action: JSON.stringify({
            label: lang === 'en' ? 'Keep open' : 'Tieni aperto',
          }),
        };

      // v2.0.41-dev.4 — vedi commento sul tipo in EngineEvent sopra.
      // `game_id`/`game_title` puntano al gioco ESISTENTE da collegare
      // (non a una riga nuova che ancora non esiste finché l'utente non
      // conferma) — coerente con ogni altra notifica legata a un gioco
      // già in libreria.
      case 'shared-launcher-native-game-found':
        return {
          id: this.mkId(), type: 'info', status: 'pending',
          title: lang === 'en' ? `${event.launcherName}: game detected` : `${event.launcherName}: gioco rilevato`,
          body: lang === 'en'
            ? `"${event.nativeTitle}" is installed directly in ${event.launcherName} and looks like the same game as "${event.targetGameTitle}" (${event.targetStore}) already in your library. Link them to avoid a duplicate entry.`
            : `"${event.nativeTitle}" risulta installato direttamente in ${event.launcherName} e sembra corrispondere a "${event.targetGameTitle}" (${event.targetStore}) già nella tua libreria. Collegali per evitare una riga duplicata.`,
          game_id: event.targetGameId, game_title: event.targetGameTitle,
          source: 'shared-launcher-scan', created_at: this.now(),
          primary_action: JSON.stringify({
            label: lang === 'en' ? 'Link' : 'Collega',
            handler: 'link_shared_launcher_game',
            params: { targetGameId: event.targetGameId, launcherId: event.launcherId },
          }),
          secondary_action: JSON.stringify({
            label: lang === 'en' ? 'Not the same game' : 'Non è lo stesso gioco',
          }),
        };

      case 'launcher-troubleshooting-tips': {
        const bulletPrefix = lang === 'en' ? '• ' : '• ';
        const body = event.tips.map(t => `${bulletPrefix}${t}`).join('\n');
        return {
          id: this.mkId(), type: 'info', status: 'pending',
          title: lang === 'en' ? `${event.launcherName}: suggestions` : `${event.launcherName}: suggerimenti`,
          body,
          game_id: event.gameId, game_title: event.gameTitle,
          source: 'launcher-tips', created_at: this.now(),
        };
      }

      case 'system':
        if (event.level === 'info') return null; // i log info non diventano notifiche
        return {
          id: this.mkId(),
          type: event.level === 'error' ? 'error' : 'warning',
          status: 'pending',
          title: lang === 'en'
            ? (event.level === 'error' ? 'System error' : 'System warning')
            : (event.level === 'error' ? 'Errore di sistema' : 'Avviso di sistema'),
          body: event.message,
          raw_log: event.message,
          source: 'system', created_at: this.now(),
        };

      default:
        return null;
    }
  }
}

// Import KB (lazy per evitare circular deps al boot)
import { knowledgeBase, localizedSolution } from './knowledgeBase';
import { readAppConfig } from './appConfig';

// Singleton esportato
export const notificationEngine = new NotificationEngine();
