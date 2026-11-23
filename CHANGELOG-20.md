# CHANGELOG-20 — da v3.3.17-Mars

Prosegue da CHANGELOG-19.md (chiuso su MILESTONE STABILE v3.3.17-Mars). **Chiuso su MILESTONE STABILE v3.4.27-Mars** (voce in cima); il ciclo successivo prosegue in CHANGELOG-21.md.

Voci dalla più recente alla più vecchia (il piano delle presentazioni in fondo). La prima del ciclo è stata `## v3.3.18-dev.1` (o la patch che sceglie l'utente). Ad ogni consegna reale si incrementa `-dev.N` in `package.json` E nel fallback letterale di `src/App.tsx`, oltre alla voce corrispondente qui. Regola fissa: l'installer ha `--devel` accanto a `--relink-openbox`; tenerlo presente in ogni release.

Punti aperti ereditati dalla milestone: vedi «Resta aperto» nella voce della milestone in CHANGELOG-19.md.

---

## v3.4.27-Mars — MILESTONE STABILE (18 novembre 2026)

Versione scelta dall'utente (v3.3.18-dev.9 → v3.4.27-Mars): salto di minor version (3.3→3.4) per la portata del ciclo, patch 27. Nessun cambiamento alle funzioni rispetto alla dev.9: cambiano il congelamento (versione in `package.json`, `package-lock.json` e nel letterale di `src/App.tsx`), setup, installer, documentazione, changelog e roadmap.

Tutte le dev del ciclo sono state provate dall'utente sull'HTPC; le correzioni chieste (elenco dei brani, X e anteprima, frecce del visore) sono nelle dev.7–dev.9, confermate.

**Riepilogo del ciclo (dev.1 → dev.9)**
- **Sessione Openbox** (dev.1): `openbox/environment.example` con tutte le variabili della sessione (attive = valori predefiniti, facoltative commentate); `install.sh` lo copia sempre come esempio e crea `~/.config/openbox/environment` solo se manca, elencando le variabili nuove a chi ne ha già uno.
- **Durata delle clip** (dev.2): Originale / 90 s / 60 s sopra la barra; scelta una durata si tiene il tratto dall'inizio e lo si sposta di 5 s con sinistra/destra sulla barra; anteprima del solo tratto; ogni modifica è una clip nuova (`<nome>-2.mp4`, `-3`…); taglio riconvertito, preciso al fotogramma.
- **Presentazioni automatiche degli screenshot** (dev.3 → dev.8):
  - generatore nel demone (`src/backend/slideshow.ts`): 7/15/30/45 s, titolo 1,5 o 3 s, almeno 2 s per screenshot, 16:9 e 9:16 (fondo sfocato), zoom, transizioni `xfade`, titolo e date nitidi, dissolvenza finale, musica tagliata alla durata; risultato fra le clip da rivedere; prova dal terminale con `scripts/slideshow.sh`;
  - template validati (`src/backend/slideshowTemplates.ts`): Classico, Dinamico, Cinema in `assets/slideshow-templates/`, personalizzati in `~/.local/share/x-launcher/slideshow-templates/`, solo valori da elenchi e intervalli (nessun filtro ffmpeg dall'esterno);
  - brani dei template scelti dall'utente con i crediti (`CREDITS.md`), riportati nel testo proposto per YouTube e conservati con la clip salvata;
  - finestra **Crea presentazione** (`src/components/SlideshowDialog.tsx`): template, formato, durata con il piano, titolo, musica con anteprima di 15 s e X di chiusura, scelta degli screenshot, avanzamento, «Guarda».
- **Correzioni**: risoluzioni delle clip verticali sul lato corto (dev.6); frecce ‹ › del visore (dev.9, regressione della dev.2).

**Setup e installer**
- **`setup-linux.sh`**: `xdg-user-dirs` fra le fondamentali (cartella Musica delle presentazioni; Arch, Debian e Fedora `xdg-user-dirs`).
- **`install.sh`**:
  - prima della copia, i brani dei template standard mancanti nel progetto si cercano nella cartella Musica dell'utente (`xdg-user-dir MUSIC`, poi `~/Musica`, `~/Music`, fino a 4 livelli), con un confronto sul nome ridotto a lettere e cifre (trova «Hero Immortal.mp3» per `hero_immortal.mp3` e il file di Pixabay col suo numero), e si copiano nel progetto con il proprietario dell'utente;
  - `rsync --delete` non cancella più da `/opt` i brani dei template (`--filter='P …'`), anche quando una cartella del progetto nuova non li ha;
  - dopo la copia, avviso per i template rimasti senza brano;
  - avvisi (mai bloccanti) se ffmpeg non ha i filtri delle presentazioni (`xfade`, `zoompan`, `drawtext`, `gblur`) o se manca `xdg-user-dir`;
  - `--devel` e `--relink-openbox` invariati.
- **`INSTALL.md`**: §1 Multimedia (presentazioni, filtri di ffmpeg, `xdg-user-dirs`), §4.1 durata delle clip, presentazioni, template e brani (anche il recupero automatico dei brani), §7 `slideshow-templates/` e i file `.<clip>.mp4.meta.json`.
- Nessuna dipendenza npm nuova. File nuovi del ciclo: `openbox/environment.example`, `src/backend/slideshow.ts`, `src/backend/slideshowTemplates.ts`, `src/components/SlideshowDialog.tsx`, `scripts/slideshow.sh`, `assets/slideshow-templates/{classico,dinamico,cinema}/template.json`, `assets/slideshow-templates/CREDITS.md`.

**Verificato qui per la milestone**: `bash -n` di `install.sh` e `setup-linux.sh`; ricerca dei brani provata con un utente vero e una cartella Musica finta (copia di «Hero Immortal.mp3» in `dinamico/hero_immortal.mp3`, proprietario dell'utente) e con i tre nomi originali; controllo dei filtri di ffmpeg; `tsc` (nessun errore nuovo) e `npm run build`. Il filtro di protezione di `rsync` non è provato qui (rsync assente in questa macchina): sintassi da documentazione.

**Resta aperto (per il prossimo ciclo, CHANGELOG-21.md)**
- Presentazioni, step 4: anteprime visive dei template nella finestra, gestione dei template personalizzati dalla Dashboard, guida per scriverli.
- Licenza del brano di Purple Cat da trascrivere in `CREDITS.md` dalla sua pagina su OpenGameArt. Il brano di OceanKing (licenza di Pixabay) non va ridistribuito da solo: i brani restano fuori dal pacchetto del codice.
- Le clip temporanee restano al massimo 3 solo quando registra `spaces.py`: le presentazioni non ne cancellano, quindi possono essere di più fino alla registrazione successiva.
- Ereditati dalla 3.3.17 e ancora validi: solo YouTube con video privati; descrizione contata in byte; badge «Condiviso» perso salvando una clip temporanea in caricamento; brevi tratti di tearing nelle sovrimpressioni; avviso «not loaded» del launcher condiviso; pacchetti Debian/Fedora non provati su hardware.

---

## v3.3.18-dev.9 — Multimedia: frecce ‹ › del visore di nuovo funzionanti (18/11/2026)

Segnalazione dell'utente: nel visore della sezione Multimedia (clip e screenshot) i pulsanti ‹ › non passavano più all'elemento precedente o successivo.

- **Causa** (regressione della **v3.3.18-dev.2**): l'effetto che fa seguire al visore il suo elemento quando l'elenco cambia ordine (aggiunto perché una clip nuova salvata da un tratto compare in testa) girava anche quando cambiava l'indice del visore. Premendo ‹ › `step()` passava all'elemento accanto, l'effetto vedeva un elemento diverso da quello ricordato, lo ritrovava nell'elenco e riportava subito il visore indietro.
- **`src/components/MediaLibrary.tsx`**: il riallineamento per id avviene solo quando cambia l'elenco (`prevEntriesRef`); quando cambia l'indice si aggiorna solo l'elemento ricordato. Il caso della dev.2 (clip nuova in testa mentre il visore è aperto) resta coperto.
- Versione `v3.3.18-dev.9`.

**Verificato qui** con la Dashboard in Chrome e il pad simulato, su una libreria di prova: con il file della dev.8 il visore di uno screenshot restava fermo a ogni pressione di «successivo» (stesso file per tre volte, difetto riprodotto); con la correzione «successivo» scorre i quattro screenshot del gioco uno dopo l'altro e «precedente» scorre le tre clip da rivedere. `npm run build` riuscito. **Confermato sull'HTPC dall'utente (18/11/2026).**

---

## v3.3.18-dev.8 — presentazioni: X di chiusura e anteprima dei brani (18/11/2026)

Correzioni chieste dall'utente sull'elenco dei brani della dev.7.

- **`src/components/SlideshowDialog.tsx`**, passo «Musica»:
  - **X di chiusura** in alto a destra (pulsante tondo rosso al focus, come il visore e le altre finestre), raggiungibile con su dalla prima voce; torna alla finestra della presentazione come B;
  - **anteprima**: quando il focus si ferma su un brano (350 ms, così scorrendo l'elenco non parte niente) suonano i suoi primi **15 s**, con dissolvenza nell'ultimo secondo; cambiando brano riparte dall'inizio di quello nuovo; si ferma su «Nessuna», sulla X, scegliendo un brano e uscendo dall'elenco. Icona dell'altoparlante pulsante sulla riga che suona; sotto il titolo «fermati su un brano per ascoltarne i primi 15 s». Vale anche per il brano del template.
- **`server.ts`**: `GET /api/media/music/file?track=<relativo>` (solo file dentro la cartella Musica, `resolveMusic`) e `GET /api/media/slideshow/templates/:id/music` (solo il brano di un template valido); `sendFile` con i Range.
- **`src/backend/slideshow.ts`**: `resolveMusic` esportata.
- **Testi** IT/EN `ssMusicPreviewHint`. **`INSTALL.md`**.
- Versione `v3.3.18-dev.8`.

L'anteprima usa l'audio del browser: il kiosk lo permette senza un clic (`--autoplay-policy=no-user-gesture-required` in `kiosk-launch.sh`, `media.autoplay.default = 0` per Firefox).

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito; rotte: brano della cartella Musica 206 con Range, `../../etc/passwd` e `/etc/hosts.mp3` 404, brano del Classico 200, Dinamico senza brano 404, id `../x` 404. Dashboard in Chrome col pad simulato: anteprima che parte sul brano del template e su un brano della cartella, ferma su «Nessuna», X raggiunta con su e chiusura. **Da provare sull'HTPC**: ascolto vero dell'anteprima.

---

## v3.3.18-dev.7 — presentazioni: elenco dei brani dentro la finestra (17/11/2026)

Segnalazione dell'utente sulla dev.6 (per il resto confermata): con i brani della cartella Musica la finestra di scelta usciva dai bordi dello schermo.

- **`src/components/SlideshowDialog.tsx`**, passo «Musica»: finestra alta al massimo l'86 % dell'area con l'elenco che scorre nello spazio sotto il titolo (prima: altezza fissa di 620 px più intestazione e nota); righe larghe quanto la finestra (`row`), nome del brano troncato e cartella in piccolo sotto; nessun ingrandimento al focus (lo `scale-105` dei pulsanti allargava le righe oltre i bordi); numero dei brani in alto a destra; la voce del template mostra «Brano del template <nome>» con i crediti sotto.
- **Testi** IT/EN `ssMusicCount`, `ssMusicTemplateShort`.
- Versione `v3.3.18-dev.7`.

**Verificato qui**: `npm run build` riuscito; Dashboard in Chrome con il pad simulato e 26 brani (25 con nomi e cartelle molto lunghi): elenco dentro la finestra, scorrimento fino al 12° brano col focus sempre visibile, nomi troncati, scelta riportata nella riga «Musica». **Provato dall'utente sull'HTPC (18/11/2026)**: elenco a posto, chieste la X e l'anteprima (dev.8).

---

## v3.3.18-dev.6 — presentazioni, step 3: «Crea presentazione» nella Dashboard (17/11/2026)

- **Nuovo `src/components/SlideshowDialog.tsx`** (group `slideshow-dialog`), aperto da **Crea presentazione** nella riga dei tipi della scheda di un gioco (accanto a Screenshot/Clip, solo con la scheda Screenshot e almeno uno screenshot):
  - righe **Template** (solo quelli validi, personalizzati con ★, descrizione accanto), **Formato** 16:9 «YouTube» / 9:16 «Reel e Short», **Durata** 7/15/30/45 s col piano calcolato come nel demone («N screenshot · X s per slide», in giallo «M esclusi: scegli una durata più lunga»), **Titolo** (VirtualKeyboard, massimo 60 caratteri, predefinito il titolo del gioco), **Musica** (elenco: del template con i crediti, nessuna, brani della cartella Musica), **Screenshot** (griglia in ordine di scatto, A sceglie/toglie, numero d'ordine sulla miniatura, «–» giallo per quelli che non stanno nella durata; Tutti/Nessuno; predefiniti gli ultimi 40);
  - su/giù fra le righe portano sempre alla voce scelta della riga accanto (neighbors espliciti: con la sola geometria si saltavano righe);
  - avanzamento letto dal demone ogni 0,5 s, **Annulla** con conferma e **In background**; esito con **Guarda**, che apre la presentazione nel visore fra le clip da rivedere (`pendingOpen` in MediaLibrary); B torna indietro dall'elenco dei brani, poi chiude.
- **`src/components/MediaLibrary.tsx`**: pulsante e finestra; crediti del brano (`musicCredits`) delle clip temporanee e salvate passati alla condivisione; risoluzioni proposte sul **lato corto** (una presentazione 1080×1920 non offriva più FHD 1080p, e HD dava 1280 righe di larghezza sbagliata).
- **`src/components/ShareDialog.tsx`**: `ShareItem.credits`; nel testo del post proposto «Musica: <crediti>» (modificabile).
- **`src/backend/mediaLibrary.ts`**: `TmpClip.kind`/`musicCredits` dal `.json`; al salvataggio (intero o tratto) i crediti passano in un file nascosto accanto alla clip (`.<nome>.mp4.meta.json`, mai elencato né servito), copiati nei tratti delle clip salvate, cancellati con la clip; l'elenco delle clip salvate li espone. Ridimensionamento sul lato corto (`scale='if(gt(iw,ih),-2,N)':'if(gt(iw,ih),N,-2)'`).
- **Testi** IT/EN (`ss*`, `shareMusicCredits`) in `multimedia.json`. **`INSTALL.md`**, **Roadmap**.
- Versione `v3.3.18-dev.6`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito; Dashboard compilata in Chrome con un pad simulato su una libreria di prova: apertura dal pulsante, navigazione riga per riga (Dinamico, 9:16, 7 s, brano della cartella Musica, tolto uno screenshot: piano «2 screenshot · 2,8 s per slide · 2 esclusi»), creazione, avanzamento, «Presentazione pronta», «Guarda» con la clip 1080×1920 nel visore. Presentazione Classico con il brano del template: `musicCredits` nell'elenco; salvata in HD → 720×1280 con i crediti ancora presenti fra le clip salvate. **Confermato sull'HTPC dall'utente (17/11/2026)**, salvo l'elenco dei brani che usciva dalla finestra (corretto nella dev.7).

---

## v3.3.18-dev.5 — presentazioni: brani dei template standard e crediti (17/11/2026)

Decisione dell'utente: al posto dei brani CC0 (non scaricabili da questa sessione) tre brani che ha già in `~/Musica`, uno per template, con i crediti indicati da lui:
- **Classico** ← `Classic/walking_to_the_park_at_3_a.m.mp3`: «Dall'album Indigo Dreams (2019) by Purple Cat»;
- **Dinamico** ← `Dynamic/Hero Immortal.mp3`: «Trevor Lentz»;
- **Cinema** ← `Cinema/oceanking-roaming-the-desert-with-brendan-fraser-219729.mp3`: «OceanKing».

- **`assets/slideshow-templates/*/template.json`**: `music` (nomi senza spazi: `walking_to_the_park_at_3_a.m.mp3`, `hero_immortal.mp3`, `roaming_the_desert_with_brendan_fraser.mp3`) e `credits` (IT/EN).
- **Nuovo `assets/slideshow-templates/CREDITS.md`**: brano, autore, crediti e licenza di ciascuno. Licenze verificate in rete: «Hero Immortal» è CC-BY-SA 3.0 su OpenGameArt (non CC0: attribuzione e stessa licenza per i derivati). Da confermare dall'utente con la pagina di download: Purple Cat (i suoi brani circolano con licenze CC-BY o CC-BY-SA, non verificato per questo) e OceanKing (il nome del file è quello dei download di Pixabay, quindi licenza di Pixabay e non Creative Commons).
- **`src/backend/slideshowTemplates.ts`**: chiave `credits` (testo o `{ it, en }`); un brano indicato ma assente non rende più il template inutilizzabile: si usa senza musica e la lista lo riporta in `warnings` (i file audio non viaggiano nel pacchetto del codice). La lista espone i crediti dei template che hanno il brano.
- **`src/backend/slideshow.ts`**: con il brano del template, i crediti (nella lingua della richiesta) vanno nello stato del lavoro, nel log e nel `.json` della presentazione (`musicCredits`), per la descrizione su YouTube (step 3).
- **`INSTALL.md`**: brani dei template.
- Versione `v3.3.18-dev.5`.

**Provenienza** (indicata dall'utente dopo la consegna): OceanKing da Pixabay → Pixabay Content License (uso libero nei video, attribuzione facoltativa, file audio da non ridistribuire da solo: niente brano nel pacchetto/repository); Purple Cat da OpenGameArt → licenza da trascrivere dalla pagina del brano (non trovata in rete da qui). `CREDITS.md` aggiornato.

**Installazione dei brani** (una volta, nella cartella del progetto; l'installer li porta in /opt con il resto):
`cp ~/Musica/Classic/walking_to_the_park_at_3_a.m.mp3 assets/slideshow-templates/classico/`, `cp ~/Musica/Dynamic/"Hero Immortal.mp3" assets/slideshow-templates/dinamico/hero_immortal.mp3`, `cp ~/Musica/Cinema/oceanking-roaming-the-desert-with-brendan-fraser-219729.mp3 assets/slideshow-templates/cinema/roaming_the_desert_with_brendan_fraser.mp3`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito; server compilato. Con il brano solo nel Classico: `templates` lo dà con musica e crediti, Dinamico e Cinema con l'avviso del brano assente; presentazione Classico senza brano indicato → musica del template (−25,5 dB medi) e `musicCredits` nel `.json`; Dinamico → muta, senza crediti. **Da provare sull'HTPC** con i tre brani veri.

---

## v3.3.18-dev.4 — presentazioni, step 2: template validati, Dinamico e Cinema (17/11/2026)

Step 1 confermato dall'utente sull'HTPC (17/11/2026). Step 2 del piano: formato dei template e controlli, i tre template standard dei mock, musica locale (già nella dev.3). I brani CC0 inclusi restano aperti (vedi sotto).

- **Nuovo `src/backend/slideshowTemplates.ts`**: formato `template.json` versione 1 (descritto in testa al file), caricamento e controlli.
  - Standard in `assets/slideshow-templates/<id>/`, personalizzati in `~/.local/share/x-launcher/slideshow-templates/<id>/` (nome della cartella `a-z0-9_-`; uno con lo stesso nome di uno standard viene ignorato e segnalato).
  - Si sceglie solo da elenchi e intervalli: 24 transizioni `xfade` ammesse (a giro, 1–8), durata della transizione 0,2–1,5 s, movimento `zoom|pan|none` e zoom 0–0,15, saturazione, luminosità, calore, bande 2.39:1, impaginazione del titolo `center|side|cinema`, colori `#rrggbb`, sfocatura e scurimento del fondo, ombra, dissolvenza finale 0–2 s. Chiavi sconosciute, tipi o valori fuori intervallo → template non valido, con tutti gli errori elencati.
  - File (font `.ttf/.otf`, brano predefinito) solo per nome, senza `/`, cercati nella cartella del template (percorso reale dentro la cartella) e, per i font, in `assets/fonts/`; `template.json` solo file normale (niente link), al massimo 16 KB.
- **Tre template standard** (nuovi file `assets/slideshow-templates/{classico,dinamico,cinema}/template.json`), come i mock:
  - **Classico**: dissolvenze 0,8 s, zoom lento alternato, titolo centrato in Noto Sans Black Italic su fondo sfocato.
  - **Dinamico**: scorrimenti e tendine a giro (slideleft, wipeup, smoothleft, wiperight) da 0,4 s, scorrimento laterale alternato, colori più vivi; titolo a sinistra in un pannello scuro con barra blu (16:9) o in una fascia in basso (9:16).
  - **Cinema**: dissolvenze al nero 1,2 s, zoom lento del 4 %, colori caldi e meno saturi, bande 2.39:1 su ogni slide; titolo in Noto Sans Light Italic color crema, date nella banda in basso; dissolvenza finale 1,5 s.
- **`src/backend/slideshow.ts`**: aspetto preso dal template (`template` nella richiesta, predefinito `classico`); musica: non indicata = brano del template se ne ha uno, `""`/`null` = nessuna, altrimenti brano della cartella Musica; impaginazioni del titolo `side` e `cinema`; il `.json` della clip registra il template.
- **`server.ts`**: `GET /api/media/slideshow/templates` (standard e personalizzati, con `errors` per quelli non validi).
- **`scripts/slideshow.sh`**: comando `templates`; il template è il 4° argomento (`<cartella> [durata] [formato] [template] [brano] [titolo]`, **ordine cambiato** rispetto alla dev.3); brano assente = quello del template, `""` = nessuno; elenco delle cartelle allineato anche con nomi come «Dead Space™» (segnalato dall'utente).
- **`INSTALL.md`**: template standard e personalizzati.
- Versione `v3.3.18-dev.4`.

**Brani CC0 inclusi — aperto.** Da qui non si possono scaricare file audio (rete limitata ai registri dei pacchetti; i repository GitHub di musica CC0 non sono raggiungibili da questa sessione). Il supporto c'è già: basta un brano nella cartella del template e `"music": "<file>"` nel `template.json`. Da decidere con l'utente come procurarli (vedi la risposta della consegna).

**Verificato qui** (x264, 2 core): `tsc` senza errori nuovi; `npm run build` riuscito; server compilato con token. I tre template in 16:9 e 9:16 (15 s, titolo lungo «Death Stranding Director's Cut», con musica) generati in 9–24 s, fotogrammi controllati a vista: titolo su due righe nel pannello del Dinamico, barra blu, scorrimenti; bande e date nella banda del Cinema, dissolvenze al nero. Template personalizzato con font proprio (`mio.ttf`), brano predefinito, colori e transizioni circleopen/radial/hblur, movimento fermo: corretto, brano usato. Rifiutati con tutti gli errori: transizione con un filtro iniettato (`fade[x];movie=/etc/passwd`), chiave `filter`, zoom 3, font `../../../../etc/passwd.ttf`, colore `red`, brano `/etc/hosts.mp3`; `template.json` link simbolico; cartella col nome di uno standard. **Da provare sull'HTPC**: i tre template con screenshot veri, tempi con NVENC.

---

## v3.3.18-dev.3 — presentazioni automatiche, step 1: generatore nel demone (17/11/2026)

Avvio dello sviluppo concordato nel «Piano — presentazioni automatiche» (sotto). Step 1: generatore nel demone con un template fisso («Classico» dei mock: dissolvenze, zoom lento, titolo centrato), 16:9 e 9:16, prova dal terminale. Nessuna interfaccia nella Dashboard ancora (step 3).

- **Nuovo `src/backend/slideshow.ts`**:
  - `planSlideshow(n, durata)`: titolo 1,5 s (7 s) o 3 s (15/30/45 s); il resto diviso fra gli screenshot, minimo 2 s ciascuno, oltre entrano i primi (`excluded`); transizione al massimo 0,8 s e un terzo della slide. Esempio con 9 screenshot: 7 s → 2 (2,75 s ciascuno), 15 s → 6 (2 s), 30 s → 9 (3 s), 45 s → 9 (4,67 s).
  - `startSlideshow()`: controlla cartella e screenshot (solo `multimedia/<gioco>/Screenshot/`, come la riproduzione), durata, formato, musica, font; un lavoro alla volta, in background, con avanzamento (`-progress`) e annullamento.
  - un solo comando `ffmpeg` costruito dal demone: ogni slide ingrandita al doppio dell'uscita e animata con `zoompan` (6 %, alternato dentro/fuori, niente tremolii); slide unite con `xfade`; titolo e date scritti dopo lo zoom (nitidi e fermi), con comparsa in 0,5 s, testi passati da file (`textfile`, `expansion=none`); titolo lungo su due righe; dissolvenza al nero nell'ultimo secondo. 9:16: screenshot intero al centro su fondo sfocato e scurito.
  - musica facoltativa: solo file dentro la cartella Musica (`xdg-user-dir MUSIC`, poi `user-dirs.dirs`, `~/Musica`, `~/Music`; percorso reale controllato), ripetuta se più corta, tagliata alla durata con dissolvenze; senza musica, traccia AAC muta. `listMusic()` elenca i brani (sottocartelle comprese).
  - risultato in `/tmp/x-launcher-<uid>/clips/clip-<ms>-<hex>.mp4` con il suo `.json` (`kind: "slideshow"`), quindi fra le «Clip da rivedere» con notifica; il `.json` si scrive per ultimo (la clip non compare a metà).
  - Log `[SLIDESHOW]` in inglese.
- **`server.ts`**: `POST/GET/DELETE /api/media/slideshow`, `GET /api/media/music`.
- **`src/backend/mediaLibrary.ts`**: `readFolderMeta` esportata.
- **Nuovo `scripts/slideshow.sh`**: prova dal terminale (cartelle, brani, creazione con avanzamento, stato, annullamento).
- **`INSTALL.md`**: paragrafo «Presentazioni automatiche». **Roadmap**: voce IN CORSO.
- Versione `v3.3.18-dev.3`.

Nota: la cartella delle clip temporanee tiene al massimo 3 clip, ma la pulizia la fa `spaces.py` quando registra; una presentazione non cancella niente, quindi le clip da rivedere possono diventare 4 o più finché non si registra di nuovo.

**Verificato qui** (senza NVENC, quindi x264, 2 core): `tsc` senza errori nuovi; `npm run build` riuscito. Galleria finta con 9 screenshot e un brano in `~/Musica/Album/`: 15 s 16:9 con musica (6 screenshot, 3 esclusi) in 10,3 s; 7 s 9:16 con titolo lungo (su due righe) in 5,0 s; 45 s 16:9 e 9:16 con 9 screenshot in 24–26 s; durate esatte, 1920×1080 e 1080×1920 a 30 fps, audio presente o muto; fotogrammi controllati a vista (titolo, date «15–17 novembre 2026» / «15 – 17 November 2026», dissolvenze, fondo sfocato del 9:16). Rifiutati: brano fuori dalla cartella Musica (`../../etc/passwd.mp3`), screenshot fuori dalla galleria (`../x.jpg`), durata non prevista. Rotte provate col server compilato (token del demone): creazione, avanzamento, annullamento, clip elencata fra le temporanee; `scripts/slideshow.sh` fino alla fine. **Confermato sull'HTPC dall'utente (17/11/2026)**: test superato.

---

## v3.3.18-dev.2 — durata delle clip: preset 90/60 s e tratto spostabile (17/11/2026)

Richiesta utente: editing di base delle clip, sia da rivedere sia salvate. Decisione finale dell'utente (più semplice della proposta con segnaposto A/B): preset di durata come per la risoluzione — Originale, 90 s, 60 s; scelta una durata si taglia la parte in eccesso alla fine, ma il tratto si può spostare sulla timeline mantenendo la durata; **ogni modifica è una clip nuova** con nome progressivo.

- **Demone, `src/backend/mediaLibrary.ts`**:
  - `encodeClip()` sostituisce `encodeScaled()`: ridimensionamento e/o taglio in una sola passata (`-ss`/`-t` prima di `-i`, preciso al fotogramma con la riconversione); con il taglio l'audio si ricodifica in AAC 192k, senza resta copiato. NVENC con ripiego su x264 come prima.
  - `checkTrim()`: il tratto `{ start, length }` della Dashboard si controlla sulla durata reale (`ffprobe`); un tratto lungo quanto la clip (± 0,5 s) vale come clip intera; oltre la fine → rifiutato.
  - `saveTmpClip(file, quality, trim)`: con un tratto la clip temporanea **resta** fra quelle da rivedere (si può salvarne un altro tratto); senza, comportamento di prima (spostata, badge «Condiviso» compreso).
  - `trimSavedClip()` + **`POST /api/media/clip/trim`** `{ folder, name, trim }`: salva il tratto di una clip salvata come clip nuova nella stessa cartella, risoluzione originale, in background. Nome con `freeProgressiveName()`: `…_hh-mm-ss.mp4` → `…-2.mp4`, `-3`… (il numero dopo l'ora si toglie prima di contare, i secondi no). Durante il lavoro la clip d'origine ha `saving: true` nell'elenco e non si può eliminare.
  - Log: `[MEDIA] Clip of <gioco> saved (native, 60 s from 0:15)` e `[MEDIA] Trimmed copy of <nome> (<gioco>, 30 s from 0:10) saved: …`.
- **`server.ts`**: `trim` passato a `/api/media/clip/save`; nuova rotta `/api/media/clip/trim`; aggiornamento SSE `media-updated` anche all'avvio dei salvataggi (la Dashboard mostra subito «Salvataggio…»).
- **Dashboard, `src/components/MediaLibrary.tsx`**:
  - riga «Durata» sopra la barra: Originale (con la durata) / 90 s / 60 s, solo le durate più corte della clip (catena `media-lenbar`);
  - scelta una durata: tratto dall'inizio, parti escluse scure e tratto incorniciato sulla barra; il focus va sulla barra (`media-v-timeline`), sinistra/destra spostano il tratto di 5 s (fino alla fine della clip), su torna ai preset, giù ai pulsanti;
  - anteprima del solo tratto, in ciclo; −10 s/+10 s restano dentro il tratto; intervallo mostrato accanto ai preset (`0:15 – 1:15`);
  - clip da rivedere: «Salva N s · Nativa/FHD/HD»; il visore resta aperto sulla clip temporanea;
  - clip salvate: nuovo pulsante «Salva tratto di N s» (forbici);
  - con un tratto scelto «Condividi» è nascosto (si condivide la clip nuova);
  - il visore segue il suo elemento quando l'elenco cambia ordine (la clip nuova compare in testa e prima spostava gli indici).
- **`src/App.tsx`**: con il focus su `media-v-timeline` sinistra/destra chiamano `nudgeTrim` invece di spostare il focus (stesso schema del selettore della lingua).
- **Testi** IT/EN in `public/locales/*/multimedia.json`: `trimLabel`, `trimFull`, `trimMoveHint`, `trimSave`, `saveTrimAs`.
- **`INSTALL.md`**: paragrafo «Durata delle clip».
- Versione `v3.3.18-dev.2`.

**Verificato qui**: `tsc` senza errori nuovi; `npm run build` riuscito; `check-focus-ids.cjs` senza riferimenti nuovi rotti. Prova del demone su una clip finta da 130 s 720p60 (qui senza NVENC, quindi x264): tratto oltre la fine rifiutato; 60 s da una clip da rivedere → clip da 60,0 s e temporanea ancora presente; due tratti di una clip salvata → `…-00-2.mp4` (40,0 s) e `…-00-3.mp4` (30,0 s dal secondo 10, primo fotogramma uguale a quello del secondo 10 dell'originale, audio AAC 30,0 s); salvataggio intero → `…-00-4.mp4` da 130 s e temporanea tolta. **Confermato sull'HTPC dall'utente (17/11/2026)**: test reale superato.

---

## v3.3.18-dev.1 — environment di Openbox nell'installer (17/11/2026)

Richiesta utente: ricreare `~/.config/openbox/environment` con tutte le variabili del progetto, attive e disattive, e farlo installare dall'installer.

- **Nuovo `openbox/environment.example`**: tutte le variabili lette dalla sessione Shell (autostart, kiosk-launch.sh, tray.py, spaces.py, overlay.py), raggruppate per area (Sessione e Dashboard, Overlay, Congelamento, Multimedia, Sfondi, Percorsi di sviluppo) e commentate in italiano. Le righe `export` attive riportano i valori predefiniti del codice, quindi il file non cambia il comportamento; le opzioni facoltative sono commentate. Esclusi: `ALWAYS_ON_TOP`, `FORCE_BORDERLESS`, `DEDICATED_SESSION` (riscritte da kiosk-launch.sh), `START_HIDDEN` e `SESSION_DEBUG` (non passano dalla sessione Openbox), `XL_SPACES_TEST_*` e `XL_OVERLAY_DUMP` (prove e debug). `X_LAUNCHER_URL` resta commentata: la imposta kiosk-launch.sh (3000 o 3001 col server locale). `X_LAUNCHER_CLIPS_DIR` commentata con avviso: deve coincidere con il calcolo del demone. Chiavi API e `X_LAUNCHER_SCREENSHOT_QUALITY` restano nel `.env` del demone.
- **`install.sh`, `setup_openbox_session()`**: copia sempre l'esempio in `~/.config/openbox/environment.example`; crea `~/.config/openbox/environment` dall'esempio **solo se manca**; un environment esistente non viene mai toccato, l'installer elenca soltanto le variabili dell'esempio che non contiene (log `[INSTALL]   ℹ variabili disponibili…`). Vale anche con `--devel` e `--relink-openbox`.
- **`INSTALL.md`**: paragrafo sul file environment.
- Versione: `package.json` e fallback di `src/App.tsx` a `v3.3.18-dev.1`.

Prova: `sudo ./install.sh` (o `--devel`) con e senza `~/.config/openbox/environment`, poi nuovo login nella sessione Openbox e controllo di `openbox-session.log` / `tray.log`.

**Confermato sull'HTPC dall'utente (17/11/2026)**: test superato.

---

## Piano — presentazioni automatiche degli screenshot (concordato il 17/11/2026)

Gli screenshot non si condividono direttamente:
- la sezione Artwork di Steam non ha un'API di caricamento;
- Instagram richiede un account professionale e un indirizzo pubblico per le immagini.

Al loro posto: **presentazioni automatiche** degli screenshot di una galleria, con transizioni, effetti e musica, salvate come clip. Così ereditano visore, salvataggio, condivisione su YouTube, filigrana e badge «Condiviso».

Fattibilità verificata con un prototipo `ffmpeg`:
- 6 screenshot, zoom lento, 5 transizioni `xfade` e musica con dissolvenze: MP4 1080p da 19 s in 17,6 s su 2 core con x264;
- sull'HTPC con NVENC la codifica è molto più veloce (lo zoom resta sul processore);
- `xfade` offre più di 50 transizioni.

Decisioni dell'utente:
- **musica**:
  - brani **CC0** inclusi nei template standard;
  - oppure musica locale scelta dalla cartella **Musica** della home (cartella `MUSIC` di `xdg-user-dir`, con le sottocartelle);
- **titolo**: per ora solo nella prima slide; quello predefinito è il titolo del gioco, modificabile prima della creazione (VirtualKeyboard);
- **formati**: **16:9** e **9:16** (reel e short); nel 9:16 lo screenshot al centro su fondo sfocato;
- **durata della presentazione scelta dall'utente** fra **7, 15, 30 e 45 s** (al massimo 45 s; richiesta del 17/11/2026), accanto al template, in base a quanti screenshot vuole usare:
  - la durata è quella dell'intera presentazione, titolo e transizioni compresi;
  - la slide del titolo dura 1,5 s nella presentazione da 7 s e 3 s nelle altre;
  - il tempo che resta si divide in parti uguali fra gli screenshot scelti, quindi le slide sono più corte o più lunghe secondo quante foto si aggiungono; il template stabilisce solo il ritmo (lunghezza delle transizioni ed effetti), non la durata;
  - minimo 2 s per slide: se gli screenshot sono troppi per la durata scelta entrano solo i primi, e la finestra lo dice prima della creazione («N screenshot · X s per slide · M esclusi: scegli una durata più lunga»);
  - con poche foto e una durata lunga le slide durano di più (lo zoom lento le tiene in movimento); la finestra mostra comunque i secondi per slide;
  - transizioni accorciate se la slide è breve (al massimo un terzo della slide);
  - la musica viene tagliata alla durata della presentazione, con la dissolvenza finale;
- **template**:
  - 3 standard (mock: Classico, Dinamico, Cinema);
  - possibilità di aggiungerne di personalizzati, una cartella per template.

Regole di sicurezza: `template.json` sceglie solo da un elenco controllato (nomi delle transizioni ed effetti, numeri entro limiti, colori, file dentro la cartella del template). Nessun filtro ffmpeg scritto a mano: il comando lo costruisce il demone.

Step proposti:
1. generatore nel demone (un template fisso, 16:9 e 9:16), prova dal terminale;
2. formato dei template e validazione, 3 template standard con brani CC0 (licenze verificate e citate), scelta della musica locale;
3. Dashboard: «Crea presentazione» nella scheda Screenshot (template, formato, screenshot da usare, titolo, musica), avanzamento, risultato fra le clip da rivedere;
4. template personalizzati in `~/.local/share/x-launcher/slideshow-templates/`, anteprime dei template, documentazione.
