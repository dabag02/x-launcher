# CHANGELOG-21 — da v3.4.27-Mars

Prosegue da CHANGELOG-20.md (chiuso su MILESTONE STABILE v3.4.27-Mars). **Chiuso su MILESTONE STABILE v3.4.31-Mars** (voce in cima); il ciclo successivo prosegue in CHANGELOG-22.md.

Voci dalla più recente alla più vecchia. La prima del ciclo è stata `## v3.4.28-dev.1` (o la patch che sceglie l'utente). Ad ogni consegna reale si incrementa `-dev.N` in `package.json` E nel fallback letterale di `src/App.tsx`, oltre alla voce corrispondente qui; ogni consegna è uno zip coi file modificati (`X-Launcher_v<versione con _>.zip`). Regola fissa: l'installer ha `--devel` accanto a `--relink-openbox`; tenerlo presente in ogni release.

Punti aperti ereditati dalla milestone: vedi «Resta aperto» nella voce della milestone in CHANGELOG-20.md.

---

## v3.4.31-Mars — MILESTONE STABILE (19 novembre 2026)

Versione scelta dall'utente (v3.4.28-dev.3 → v3.4.31-Mars). Nessun cambiamento alle funzioni rispetto alla dev.3: cambiano il congelamento (versione in `package.json`, `package-lock.json` e nel letterale di `src/App.tsx`), la documentazione, i changelog e la roadmap. Tutte le dev del ciclo sono state confermate dall'utente sul sistema reale (19/11/2026).

**Riepilogo del ciclo (dev.1 → dev.3)**
- **Presentazioni, step 4** (dev.1): anteprima della slide del titolo dei template nella finestra «Crea presentazione» (resa dal demone, in cache); **Gestisci** con tutti i template, anche quelli non validi, e Usa / Duplica / Rinomina / Elimina (gli ultimi due per i personalizzati); guida al formato `assets/slideshow-templates/GUIDA.md`.
- **Presentazioni fra le clip salvate** (dev.1): niente più passaggio dalle clip da rivedere; notifica «Presentazione pronta» e «Guarda» sulla scheda del gioco.
- **Visore col tema chiaro** (dev.1): colori del tema al posto del fondo nero e dei testi bianchi fissi.
- **Ordine delle slide** (dev.2): la sequenza è l'ordine in cui si scelgono gli screenshot (Nessuno, poi la scelta); Tutti torna all'ordine di scatto.
- **Risoluzione nelle informazioni** (dev.3): data · durata · risoluzione · peso per screenshot, clip e presentazioni (cache delle dimensioni in `~/.cache/x-launcher/media-dims.json`).
- **Tool di sistema** (dev.3): gruppi Compatibilità e runner, Prestazioni, Emulatori, Archivi e **Multimedia** (FFmpeg con i filtri delle presentazioni, ImageMagick, GPU Screen Recorder, xdg-user-dirs); fondamentali mancanti in giallo; riepilogo in testa.
- **Crediti**: «Walking to the Park at 3 A.M.» di Purple Cat, CC-BY 4.0 (OpenGameArt).

**Documentazione aggiornata per la milestone**
- **`INSTALL.md`**: paragrafo delle presentazioni riscritto sullo stato attuale (dove, scelte, sequenza, tempi, avanzamento, template standard e personalizzati con Gestisci, brani e licenze, terminale, cache e log; tolte le indicazioni superate: «ordine di scatto» fisso, crediti nel `.json` temporaneo, formato «in testa al sorgente»); sezione Multimedia con il visore a tema e la riga delle informazioni; §1 con i tool di sistema (dalla dev.3).
- **Roadmap**: milestone in testa.
- **Setup e installer**: nessuna dipendenza nuova in questo ciclo (`xdg-user-dirs` è già fra le fondamentali dalla v3.4.27-Mars); `install.sh` e `setup-linux.sh` invariati, `--devel` e `--relink-openbox` compresi.
- Nessuna dipendenza npm nuova. File nuovi del ciclo: `assets/slideshow-templates/GUIDA.md`.

**Verificato qui per la milestone**: `tsc` (nessun errore nuovo), `npm run build`, `check-focus-ids.cjs`, `bash -n` di `install.sh`, `setup-linux.sh` e `scripts/slideshow.sh`.

**Resta aperto (per il prossimo ciclo, CHANGELOG-22.md)**
- Le dimensioni delle clip si leggono con `ffprobe` alla prima apertura dell'elenco: con molte clip nuove la prima apertura della sezione Multimedia attende qualche istante.
- Modifica dei campi di un template personalizzato dalla Dashboard (oggi: duplica e modifica del `template.json`).
- Ereditati e ancora validi: il filtro di protezione dei brani di `rsync` da confermare alla prima reinstallazione; solo YouTube con video privati; descrizione contata in byte; badge «Condiviso» perso salvando una clip temporanea in caricamento; brevi tratti di tearing nelle sovrimpressioni; avviso «not loaded» del launcher condiviso; pacchetti Debian/Fedora non provati su hardware.

---

## v3.4.28-dev.3 — Multimedia: risoluzione nelle informazioni; Sistema: tool raggruppati con le dipendenze Multimedia (18/11/2026)

Richieste dell'utente: mostrare la risoluzione dei contenuti (screenshot, clip, presentazioni) accanto a data e peso; aggiornare graficamente i tool della scheda Sistema con la verifica di ffmpeg, ImageMagick e gpu-screen-recorder.

### Risoluzione nelle informazioni dei contenuti
- **Riga delle informazioni** (sotto il titolo nel visore, `src/components/MediaLibrary.tsx`), uguale per tutti: **data · durata (clip) · risoluzione · peso**, per esempio «18/11/2026, 19:35 · 0:07 · 1920×1080 · 435 KB». Le clip da rivedere mostrano ora anche il peso; le clip salvate e le presentazioni anche la durata.
- **`src/backend/mediaLibrary.ts`**: `MediaItem.width/height/duration`. Screenshot: dimensioni lette dall'intestazione del file (PNG IHDR, JPEG SOFn, primi 256 KB). Clip: `ffprobe` (`ensureClipDims()`, 3 alla volta) sulle clip non ancora note, chiamato dalla rotta `GET /api/media/library` prima dell'elenco (`server.ts`). Cache in memoria e su disco in `~/.cache/x-launcher/media-dims.json` (chiave percorso + dimensione + data; le voci dei file spariti si tolgono a ogni salvataggio): l'elenco successivo non rilegge niente.

### Tool di sistema (Impostazioni → Sistema)
- **`src/App.tsx`**: tool raggruppati in **Compatibilità e runner**, **Prestazioni**, **Emulatori**, **Archivi** e il nuovo **Multimedia**, quattro per riga; in testa il riepilogo «N di M presenti» e, se ne mancano, «K fondamentali mancano: setup-linux.sh» in giallo. Le voci fondamentali (quelle che `setup-linux.sh` installa sempre: Wine, RetroArch, ScummVM, DOSBox, Unzip, 7-Zip, FFmpeg, ImageMagick, GPU Screen Recorder) mancanti sono in giallo con «Fondamentale · manca»; le altre mancanti restano spente come prima. Sotto le voci Multimedia una riga d'uso: FFmpeg «clip, miniature, presentazioni» oppure, in giallo, «mancano i filtri …»; ImageMagick «screenshot e miniature»; GPU Screen Recorder «screenshot e clip dei giochi»; xdg-user-dirs «cartella Musica» (consigliato). Resta un riquadro solo informativo.
- **`src/backend/compatibilityManager.ts`**, `detectSystemTools()`: `ffmpeg` (ffmpeg e ffprobe), `ffmpegSlideshow` (filtri mancanti fra `xfade`, `zoompan`, `drawtext`, `gblur`; letto una volta), `imagemagick` (`magick` o `convert`), `gpuScreenRecorder` (binario o flatpak `com.dec05eba.gpu_screen_recorder`), `xdgUserDirs`.
- **Testi** IT/EN `system.tools*` in `settings.json`. **`INSTALL.md`** §1.
- Versione `v3.4.28-dev.3`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito. Elenco: screenshot 2560×1440, clip 1920×1080 (7 s) e 720×1280 (7 s), clip da rivedere con peso; riga nel visore «… · 0:07 · 1920×1080 · 435 KB»; cache su disco scritta. Scheda Sistema nella Dashboard compilata: gruppi, riepilogo, fondamentali mancanti in giallo (su questa macchina mancano Wine, emulatori, 7-Zip, gpu-screen-recorder), FFmpeg con i filtri presenti, ImageMagick presente. **Confermato sull'HTPC dall'utente (19/11/2026).**

---

## v3.4.28-dev.2 — presentazioni: ordine delle slide scelto dall'utente (18/11/2026)

Richiesta dell'utente: l'ordine delle slide lo decide l'ordine in cui si scelgono gli screenshot. Dopo **Nessuno**, il primo screenshot scelto diventa la slide 1, il secondo la 2 e così via (per esempio 4, 1, 10 → slide 1, 2, 3).

- **`src/components/SlideshowDialog.tsx`**: la scelta è un elenco ordinato invece di un insieme. A su uno screenshot non scelto lo aggiunge in fondo alla sequenza; su uno scelto lo toglie e quelli dopo salgono di un posto. **Tutti** rimette tutti gli screenshot (gli ultimi 40) in ordine di scatto, come all'apertura; **Nessuno** svuota la sequenza. Il numero sulla miniatura è il posto nella presentazione; «–» giallo per quelli che non stanno nella durata scelta (gli ultimi della sequenza). Il demone riceve gli screenshot in quest'ordine (lo usava già così). L'anteprima del template usa il primo della sequenza.
- **Testi** IT/EN `ssSelected`: «il numero è l'ordine delle slide: Nessuno e poi scegli nell'ordine che vuoi».
- Versione `v3.4.28-dev.2`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito. Dashboard in Chrome col pad simulato su una galleria di 5 screenshot: all'apertura 1–5 in ordine di scatto; Nessuno → nessun numero; scelti il 4°, il 1° e il 3° → numeri 1, 2, 3; tolto il 1° → il 3° diventa 2; la richiesta al demone contiene gli screenshot in quest'ordine. **Confermato sull'HTPC dall'utente (19/11/2026).**

---

## v3.4.28-dev.1 — presentazioni, step 4; presentazioni fra le clip salvate; visore col tema chiaro (18/11/2026)

Richieste dell'utente: proseguire con lo step 4 delle presentazioni; il visore a schermo intero non seguiva il tema chiaro; le presentazioni finite vanno direttamente fra le clip salvate del gioco (le clip temporanee restano al massimo 3, solo per le registrazioni). In più la licenza del brano di Purple Cat, indicata dall'utente.

### 1. Step 4 delle presentazioni
- **Anteprima dei template** — `src/backend/slideshow.ts`, `templatePreview()`, rotta `GET /api/media/slideshow/templates/:id/preview?format=&folder=&shot=&title=&lang=`: un JPEG della slide del titolo reso con gli stessi filtri della presentazione (fondo, colore, sfocatura, bande, impaginazione e font), fotogramma a 0,6 s, 640 px (16:9) o 360 px (9:16) di larghezza; sullo screenshot indicato o, senza, su un fondo sfumato generato. Cache in `~/.cache/x-launcher/slideshow-previews/` (chiave: contenuto del `template.json`, font, formato, screenshot, titolo; al massimo 200 file); richieste uguali in corso condivise. Prima generazione 0,25–0,7 s qui, poi dalla cache.
- **Finestra «Crea presentazione»** (`src/components/SlideshowDialog.tsx`): a destra delle scelte l'anteprima del template scelto sul primo screenshot scelto, col formato e il titolo correnti (si aggiorna da sola dopo 0,4 s), con nome e descrizione sotto; la riga dei template va a capo se i template sono tanti.
- **Gestisci** (ultimo pulsante della riga dei template, passo `templates`): tutti i template, anche quelli non validi con gli errori e gli avvisi (brano assente), ciascuno con anteprima, tipo (Standard / Personalizzato), cartella e pulsanti **Usa**, **Duplica**, **Rinomina** e **Elimina** (questi due solo per i personalizzati; Elimina con conferma A); X di chiusura e B per tornare alle scelte.
- **Gestione nel demone** (`src/backend/slideshowTemplates.ts`, rotte `POST …/templates/:id/duplicate`, `PATCH …/templates/:id` `{ name, lang }`, `DELETE …/templates/:id`): si scrive solo in `~/.local/share/x-launcher/slideshow-templates/`, in cartelle normali (niente link simbolici) dal nome valido. Duplica crea `<id>-copia`, `-copia-2`… col nome «… (copia)» / «… (copy)» e copia i file del template d'origine (font e brano nella sua cartella); Rinomina cambia solo `name` nella lingua della Dashboard; Elimina cancella la cartella. Gli standard non si rinominano né si eliminano. La lista dei template espone la cartella (`dir`).
- **Guida** — nuovo `assets/slideshow-templates/GUIDA.md`: dove stanno i template, come crearne uno (Duplica → modifica di `template.json` → anteprima in Gestisci), formato completo con intervalli e transizioni ammesse, regole sui file.

### 2. Presentazioni fra le clip salvate
- **`src/backend/slideshow.ts`**: la presentazione finita va in `multimedia/<gioco>/Clip/<data_ora>.mp4` (nome come i salvataggi, `freeTimestampName`), con i crediti del brano nel file nascosto accanto (`writeClipMeta`); niente più clip temporanea né `.json` in `/tmp`. Notifica «Presentazione pronta — <gioco>» («Salvata fra le clip del gioco (16:9 · 15 s)»), stesso tipo `media-clip-saved` con `slideshow: true` (`src/backend/notificationEngine.ts`). Lo stato del lavoro riporta `file` e `folder`.
- **Dashboard**: «Guarda» apre la scheda del gioco su Clip e la presentazione nel visore; testi della finestra aggiornati. **`scripts/slideshow.sh`**: messaggio finale con la cartella.
- **`src/backend/mediaLibrary.ts`**: `freeTimestampName` e `writeClipMeta` esportate.

### 3. Visore a schermo intero col tema chiaro
- **`src/components/MediaLibrary.tsx`**: il visore aveva il fondo nero fisso (`rgba(0,0,0,0.94)` in linea) e testi bianchi; ora fondo `bg` del tema (opaco), titolo `text`, righe secondarie `fg-40/50/80`, barra di avanzamento `fill-20` con le parti escluse `shade/50` e il cursore `surface` col bordo. Il riquadro del video resta nero (bande del video).

### 4. Crediti
- **`assets/slideshow-templates/CREDITS.md`**: «Walking to the Park at 3 A.M.» di Purple Cat, CC-BY 4.0, https://opengameart.org/content/walking-to-the-park-at-3-am (indicata dall'utente; la pagina non si apre da qui). **`INSTALL.md`** aggiornato (anteprima, Gestisci, guida, presentazioni fra le clip salvate, licenza).

- Testi IT/EN `ssTpl*`, `ssProgressHint`, `ssDoneHint` in `multimedia.json`. **Roadmap**: presentazioni completate.
- Versione `v3.4.28-dev.1`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito; `check-themes.py` a posto. Server compilato: presentazione da 7 s salvata in `multimedia/Bioshock 2/Clip/2026-11-18_19-35-31.mp4` con i crediti accanto, clip temporanee invariate (6 prima e dopo); anteprime dei tre template nei due formati controllate a vista; duplica (due volte: `cinema-copia`, `cinema-copia-2`), rinomina («Cinema notturno»), rifiuti su standard e su `../..`, eliminazione. Dashboard in Chrome col pad simulato: anteprima accanto alle scelte, Gestisci con anteprime, avvisi e cartelle, navigazione fra le righe, B di ritorno; visore di una clip in tema chiaro e scuro. **Confermato sull'HTPC dall'utente (19/11/2026).**

---
