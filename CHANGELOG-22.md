# CHANGELOG-22 — da v3.4.31-Mars

Prosegue da CHANGELOG-21.md (chiuso su MILESTONE STABILE v3.4.31-Mars). **Chiuso su MILESTONE STABILE v4.0.41-Jupiter** (voce in cima); il ciclo successivo prosegue in CHANGELOG-23.md.

Voci dalla più recente alla più vecchia. La prima del ciclo è stata `## v3.4.32-dev.1`. Ad ogni consegna reale si incrementa `-dev.N` in `package.json` E nel fallback letterale di `src/App.tsx`, oltre alla voce corrispondente qui; ogni consegna è uno zip coi file modificati (`X-Launcher_v<versione con _>.zip`). Regola fissa: l'installer ha `--devel` accanto a `--relink-openbox`; tenerlo presente in ogni release.

Punti aperti ereditati dalla milestone: vedi «Resta aperto» nella voce della milestone in CHANGELOG-21.md.

---

## v4.0.41-Jupiter — MILESTONE STABILE (22 novembre 2026)

Versione scelta dall'utente (v3.4.32-dev.9 → v4.0.41-Jupiter): **salto di versione maggiore (3→4) e nuova serie, Jupiter**, dopo la serie Mars (v3.0.1 → v3.4.31). Nessun cambiamento alle funzioni rispetto alla dev.9: cambiano il congelamento (versione in `package.json`, `package-lock.json`, nel letterale di `src/App.tsx` e in `prewarm.py`), un controllo in più nell'installer, la documentazione, i changelog e la roadmap. Tutte le dev del ciclo sono state confermate dall'utente sul sistema reale (dev.9 il 22/11/2026).

**Riepilogo del ciclo (dev.1 → dev.9)** — lancio a freddo dei giochi Wine/Proton su un HTPC con tutto il sistema su un HDD 2,5" USB
- **Misure** (dev.1, `scripts/diag-cold-launch.sh` + `scripts/diag-prewarm.py`): lancio a freddo quasi tutto attesa del disco; menu di Syndicate 259,6 s a freddo / 109 s precaricato, Death Stranding 111 / 45,8 s, Bioshock 2 117,7 / 75,8 s.
- **Verifica winetricks con impronta** (dev.1–2, `gameManager.ts`): `.xlauncher-verbs.json` nella prefix (verb del profilo, runner, build di Proton, `winetricks.log`); verb installati letti da `winetricks.log` invece di `winetricks list-installed` (falliva sulle prefix wow64). 20–40 s in meno a ogni lancio.
- **Scheduler BFQ** (dev.3, `install.sh`): regola udev per i dischi rotativi e caricamento del modulo, nota durante l'installazione, `--no-bfq`, tolta da `--uninstall`.
- **`prewarm.py`** (dev.4–7): demone avviato da `kiosk-launch.sh`; apprende per pezzi da 64 KiB con il momento di comparsa, riconosce i lanci caldi, fa scadere ciò che non serve più solo se la sessione poteva leggerlo; precarica per punteggio (lanci recenti, lanci di fila, abitudine oraria) entro un budget di RAM, prima i primi 2 minuti di ogni gioco, in ordine fisico, solo a disco calmo e cedendolo agli altri, e si ferma quando parte un gioco. **Risultato misurato: Death Stranding e Bioshock 2 al menu in circa 22 s.**
- **Interruttore e stato nel Gestore dei Processi** (dev.8): «Precaricamento giochi», acceso per default (`prewarm=on|off` in `app.conf`); spento il demone apprende soltanto e non si mostra alcuno stato; `GET /api/prewarm/status`; testi IT/EN.
- **Notifiche e tastiera** (dev.9): niente «Ha funzionato?» dopo i pulsanti che aprono una sezione; navigazione del pannello Notifiche a una colonna con vicini dichiarati e focus che non si perde; pulsanti a tutta larghezza con margini ampi e selezione evidente; Shift della tastiera virtuale attivo distinto dalla selezione.

**Novità della milestone**
- **`prewarm.py`**: legge `X_LAUNCHER_APP_CONF` se impostata (come `overlay.py`), altrimenti `~/.local/share/x-launcher/app.conf`.
- **`install.sh`**: controlla `prewarm.py` e `python3` (solo avviso) dopo quello dell'overlay; intestazione aggiornata. `--devel` e `--relink-openbox` invariati.
- **`scripts/diag-cold-launch.sh`** e **`scripts/diag-prewarm.py`** fanno parte del pacchetto (consegnati con la dev.1).

**Documentazione aggiornata per la milestone**
- **`INSTALL.md`**: impronta della verifica winetricks (§1, Wine); BFQ e precaricamento riscritti sullo stato della milestone (apprendimento, precarico, Gestore dei Processi, comandi, spegnimento, diagnosi).
- **`openbox/environment.example`**: sezione «Precaricamento dei giochi» (`X_LAUNCHER_PREWARM`, `X_LAUNCHER_PREWARM_BUDGET_MB`). L'installer aggiorna sempre `~/.config/openbox/environment.example`, mai il file attivo.
- **Roadmap**: milestone in testa e sezione «Lancio a freddo dei giochi Wine/Proton e precaricamento».
- Nessuna dipendenza nuova (solo `python3` di sistema, già richiesto); `setup-linux.sh` invariato. Nessuna dipendenza npm nuova. File nuovi del ciclo: `prewarm.py`, `scripts/diag-cold-launch.sh`, `scripts/diag-prewarm.py`.

**Verificato qui per la milestone**: `tsc` (nessun errore nuovo, resta il modulo facoltativo `howlongtobeat`), `npm run build`, `check-focus-ids.cjs` (restano i due `key-sugg-0` preesistenti), `bash -n` di `install.sh`, `setup-linux.sh`, `kiosk-launch.sh`, `build.sh`, `upload-github.sh`, `openbox/autostart`, `scripts/diag-cold-launch.sh`; `py_compile` di `prewarm.py`, `spaces.py`, `overlay.py`, `tray.py`.

**Dopo l'installazione in `/opt`**: `./build.sh compile`, `sudo ./install.sh --relink-openbox`, riavvio della sessione. I manifest già appresi restano in `~/.local/share/x-launcher/prewarm/` e valgono anche per la stabile.

**Resta aperto (per il prossimo ciclo, CHANGELOG-23.md)**
- Il precarico conosce solo i giochi lanciati dalla Dashboard (scope `xlauncher-game-*`); un gioco aperto a mano da un launcher non viene appreso.
- Budget fisso (25% della RAM, massimo 6 GiB): non tiene conto della velocità del disco né del tempo disponibile prima del lancio.
- Ereditati e ancora validi da CHANGELOG-21: dimensioni delle clip lette alla prima apertura di Multimedia; modifica dei template personalizzati solo dal `template.json`; filtro di protezione dei brani di `rsync` da confermare alla prima reinstallazione; solo YouTube con video privati; descrizione contata in byte; badge «Condiviso» perso salvando una clip temporanea in caricamento; brevi tratti di tearing nelle sovrimpressioni; avviso «not loaded» del launcher condiviso; pacchetti Debian/Fedora non provati su hardware.

---

## v3.4.32-dev.9 — Notifiche: niente «Ha funzionato?» per Apri Multimedia, navigazione a una colonna, pulsanti più leggibili; Shift della tastiera

Prova su HTPC della dev.8: interruttore e stato del precarico funzionano come previsto. Prima della milestone, cinque difetti segnalati dall'utente.

### Pannello Notifiche (src/App.tsx)
1. **Niente domanda inutile dopo «Apri Multimedia».** Il pulsante principale che apre una sezione (Multimedia, Account, Plugin) metteva la notifica nello stato `applied`, che mostra «✅ Ha funzionato / ❌ Non ha funzionato»: senso solo per un rimedio applicato a un gioco. Ora la notifica si chiude (`dismissNotification`, salvato anche sul server). Le domande dopo un rimedio vero restano.
2. **Navigazione col controller a una colonna, con vicini dichiarati.** Prima tutto era affidato allo scoring geometrico: la X piccola in alto a destra di ogni notifica, il log tecnico, il link e i pulsanti affiancati davano salti poco prevedibili. Ora:
   - un solo ordine, quello dello schermo: Chiudi → Pulisci storico (se c'è) → per ogni notifica aperta: Log tecnico, link, pulsanti (dall'alto in basso);
   - **su/giù** passano all'elemento precedente/successivo, anche da una notifica all'altra; ai bordi si resta fermi; **sinistra/destra** non spostano;
   - ogni elemento dichiara i vicini in tutte e quattro le direzioni (`notifNav`/`notifNeighbors`, calcolati dagli stessi dati del render), quindi lo scoring geometrico non interviene mai;
   - la X di ogni notifica resta per il mouse e non è nel percorso del controller (la stessa azione è in «Chiudi» o nella risposta);
   - **focus che non si perde:** se l'elemento selezionato sparisce (notifica chiusa, risposta data, storico pulito) il focus va al primo elemento successivo ancora presente, altrimenti al precedente, altrimenti a Chiudi. Prima restava su un id smontato e la mossa successiva saltava al primo candidato qualsiasi.
3. **Pulsanti con margini veri:** uno sotto l'altro, a tutta larghezza, `px-5 py-2.5` (prima `px-3 py-2`, due per riga in ~130 px: il testo toccava i bordi e andava a capo). Il link della notifica ha una riga sua (prima stava nella stessa riga flessibile dei pulsanti).
4. **Selezione evidente:** pulsante selezionato con colore pieno, bordo di 2 px nel colore del testo (bianco nel tema scuro, nero nel chiaro), ingrandimento e ombra; non selezionati attenuati (55%). Stesso bordo per Log tecnico e link; «Pulisci storico» selezionato diventa una pillola rossa contornata.

### Tastiera virtuale (src/components/VirtualKeyboard.tsx)
5. **Shift attivo distinguibile dalla selezione:** prima Shift attivo e Shift selezionato erano lo stesso blu pieno. Ora la selezione è quella di tutti i tasti (blu pieno, ingrandito); Shift **attivo** è un contorno blu con freccia piena e una spia sotto; attivo **e** selezionato: blu pieno con bordo chiaro, freccia piena e spia chiara.

Provato qui: type-check pulito (resta `howlongtobeat`, preesistente); `vite build` riuscito; `check-focus-ids` senza riferimenti nuovi non dichiarati (restano i due `key-sugg-0` preesistenti).

Da verificare su HTPC: screenshot/clip → notifica → «Apri Multimedia» → tornando al pannello la notifica è chiusa, senza domanda; con più notifiche aperte su/giù percorrono tutti gli elementi in ordine, chiudendone una il focus passa alla successiva; pulsanti leggibili con margini, selezione chiara nei due temi; tastiera: Shift attivo/inattivo, selezionato/non selezionato riconoscibili nei quattro casi.

## v3.4.32-dev.8 — Precarico: interruttore e stato nel Gestore dei Processi

Prova su HTPC della dev.7: il precarico parte solo a disco libero, dopo che Chromium e l'interfaccia sono caricati. Ultimo passo del piano: comando e stato visibili dalla Dashboard. Decisioni: con l'interruttore spento il demone **continua ad apprendere in silenzio** (nessun precarico, nessuno stato mostrato); acceso per default; testi IT/EN secondo la lingua della Dashboard.

### Gestore dei Processi (src/App.tsx, public/locales/{it,en}/processManager.json)
- Nuova riga **«Precaricamento giochi / Game preloading»** fra l'intestazione e l'elenco, con interruttore (focus `pm-prewarm`: su → Chiudi, giù → primo cestino; Ricarica e Chiudi scendono sull'interruttore; il primo cestino risale sull'interruttore). Ricarica aggiorna anche lo stato.
- Sotto il titolo, **solo con l'interruttore acceso**, lo stato del demone (aggiornato ogni 3 s a pannello aperto): «In attesa che il disco sia libero», «Prepara <gioco>: N%», «In pausa: gioco in corso», «Pronti: <giochi>», «Nessun gioco ancora appreso», «Servizio non avviato», «Errore: vedi prewarm.log»; più «Sta imparando: <gioco>» durante l'apprendimento. Spento: solo titolo e interruttore.

### Backend
- `app.conf`: nuova chiave `prewarm=on|off` (default `on`; accetta anche true/false/1/0). La PATCH di `/api/config` la scrive solo se è un booleano.
- `GET /api/prewarm/status`: legge `prewarm/state.json`, verifica che il demone sia vivo (pid in `/proc/<pid>/cmdline`), riporta gli id degli scope ai titoli del database. Con l'interruttore spento restituisce solo `{ enabled: false }`.

### prewarm.py
- Rilegge `prewarm=` da `app.conf` ogni 5 s. **Spento:** un precarico in corso (o in attesa del disco calmo) si ferma subito, non ne parte un altro, stato `off`; l'apprendimento dei lanci continua come prima. **Riacceso:** un nuovo giro dopo 10 s, sempre dopo la calma del disco (i pezzi già in memoria si saltano). Se si spegne e riaccende mentre un giro si sta chiudendo, quel giro non riprende da solo.
- Scrive il proprio pid in `state.json`. `X_LAUNCHER_PREWARM=0` resta lo spegnimento completo (niente nemmeno apprendimento).

Provato qui: demone partito con `prewarm=off` → stato `off`; acceso → `waiting`, poi giro di precarico dopo la calma del disco; spento di nuovo → `off` entro 5 s. Type-check pulito (resta solo il modulo facoltativo `howlongtobeat` mancante, preesistente); `check-focus-ids`: nessun riferimento nuovo non dichiarato (restano i due `key-sugg-0` preesistenti).

Da verificare su HTPC: Gestore dei Processi → la riga mostra lo stato reale; spegnendo durante un precarico nel log `warm: paused (switched off)` e la riga mostra solo l'interruttore; lanciando un gioco a interruttore spento il manifest viene comunque aggiornato (`python3 prewarm.py --status`); riaccendendo, `preloading switched on` e un nuovo giro dopo la calma del disco.

## v3.4.32-dev.7 — Precarico: aspetta che l'interfaccia sia caricata e cede il disco agli altri

Prova su HTPC della dev.6 (dopo un riavvio, demone avviato dalla Dashboard): precarico completato (5.856 MiB, pronti Bioshock 2 e Death Stranding); **entrambi i giochi arrivano al menu in circa 22 s** cronometrati (Death Stranding: 88 s a freddo e 56 s con il precarico dello script nelle misure di partenza). Problema: all'avvio a freddo il precarico, partito dopo 60 s fissi, si sovrapponeva al primo caricamento di Chromium e l'interfaccia della Dashboard restava incompleta a lungo. Con BFQ la classe idle ottiene il disco appena gli altri si fermano anche per un attimo: Chromium legge a raffiche, e su un disco meccanico ogni lettura del precarico fra una raffica e l'altra sposta la testina e rallenta la raffica successiva.

### prewarm.py
- **Misura delle letture degli altri processi** (`DiskActivity`): letture della partizione della home (`/sys/dev/block/<maj:min>/stat`) meno quelle del demone (`/proc/self/io`, `read_bytes`).
- **Prima di cominciare** (dopo i 60 s dall'avvio o i 30 s dalla chiusura di un gioco): aspetta che gli altri restino sotto 1 MiB/s per 20 s di fila, cioè che Chromium e l'interfaccia abbiano finito di caricare; al massimo 10 minuti, poi parte comunque. Stato `waiting-quiet`; log `warm: disk quiet for 20 s after N s, starting`.
- **Durante il lavoro** (tra un file e l'altro, tra un intervallo e l'altro, nella scansione dei metadati, al massimo ogni mezzo secondo): se gli altri leggono oltre 2 MiB/s (copertine sfogliando la Dashboard, ecc.) si ferma e riprende dopo 3 s di calma, al massimo 30 s per pausa. Il log di ogni gioco riporta quante volte e per quanto ha ceduto il disco.
- `--warm-now` non aspetta la calma (prova).

Provato qui: il misuratore conta le letture di un altro processo (21 MiB/s) e non quelle del demone; con il disco fermo il precarico parte dopo il tempo di calma richiesto.

Da verificare su HTPC (riavvio, Dashboard dalla sessione): l'interfaccia si carica come senza demone; nel log `disk quiet … starting` solo dopo che la Dashboard è completa; sfogliando la libreria durante il precarico l'interfaccia resta reattiva (nel log `yielded the disk N times`); tempi di lancio a precarico finito come nella dev.6 (~22 s al menu).

## v3.4.32-dev.6 — Precarico: niente scadenze per le sessioni brevi, prima i primi 2 minuti di ogni gioco

Prova su HTPC della dev.5 (demone avviato a mano, senza riavvio prima): il piano parte 60 s dopo l'avvio, il precarico si ferma quando parte un gioco e riparte 30 s dopo la chiusura; i lanci successivi sono riconosciuti «caldi» (nessun file aggiunto dalle scansioni); Bioshock 2 dimenticato e imparato da zero a freddo (1.543 MiB, 0′:812 1′:732); piano a due giochi (Bioshock 2 1.543 MiB + Death Stranding 4.312 MiB, budget 6.144 MiB). Due problemi:
- **Scadenze sbagliate con le sessioni brevi:** Death Stranding chiuso dopo 32–44 s, più volte di fila → i pezzi che compaiono al minuto 1–2 contati come «non usati», e al terzo lancio breve 2.102 pezzi (~130 MiB) tolti dal manifest.
- **Il primo gioco del piano prende tutto:** Death Stranding veniva caricato per intero (minuti 0–2) prima di cominciare Bioshock 2; a budget esaurito, al secondo gioco mancava proprio la strada fino al menu.

### Correzioni (prewarm.py)
- **Miss solo se la sessione poteva leggere quel pezzo:** un pezzo fuori memoria all'avvio e non letto prende un miss solo se il suo momento di comparsa è entro la durata della sessione osservata (meno 15 s di margine). Chiudere il gioco dopo 30 s non fa più scadere ciò che serve al minuto 2.
- **Piano in due passate:** prima la parte essenziale di ogni gioco (pezzi comparsi nei primi 120 s), in ordine di punteggio, poi il resto, sempre in ordine di punteggio. L'esecuzione segue le stesse fasi: metadati e parte essenziale gioco per gioco, poi il resto. Un gioco è «pronto» quando la sua parte essenziale è in memoria (log: `warm: <id> ready (first 2 minutes) …`, poi `rest done`).
- **Budget riempito fino in fondo:** l'ultimo intervallo che non ci sta intero viene preso in parte, invece di essere scartato; il log segnala `warm: budget reached …`.

Provato qui: tre sessioni da 3 s dopo un lancio completo non tolgono più il pezzo letto a 9 s; piano con budget stretto (3 MiB) a due giochi → parte essenziale di entrambi, poi il resto del primo fin dove ci sta.

Nota: i pezzi di Death Stranding tolti nella prova della dev.5 tornano al primo lancio a freddo.

Da verificare su HTPC (con il demone avviato dalla Dashboard, dopo un **riavvio**): nel log `warm: plan …`, poi `ready (first 2 minutes)` per ogni gioco; lancio di Death Stranding a precarico finito, cronometrando fino al menu (riferimenti con lo script: menu a 87,6 s a freddo, 55,9 s precaricato nella dev.2).

## v3.4.32-dev.5 — Ottimizzazione del lancio, step 4: il precarico (prewarm.py) e lanci «caldi»

Prova su HTPC della dev.4 (sessione desktop): il demone vede i lanci, impara e salva. `--status`: `epic-Boga` 4.851,9 MiB / 787 file (1 lancio, freddo), `gog-bioshock_2` 2.317,2 MiB / 2.896 file (2 lanci). Due problemi:
- **Secondo lancio di Bioshock 2, 2 minuti dopo il primo, con tutto ancora in memoria** («warm at start 100%»): la scansione degli alberi ha aggiunto 2.258 file solo perché erano in memoria dal lancio precedente (+9.592 pezzi, +550 MiB di rumore). Per i file già nel manifest c'era la fotografia iniziale, per quelli trovati dalla scansione no.
- **Manifest più grandi del necessario per arrivare al menu** (Death Stranding 4,9 GB contro ~1 GB delle misure con lo script): 5 minuti di osservazione comprendono anche l'inizio della partita. Previsto: ogni pezzo ha il suo momento e il precarico legge prima ciò che serve prima, entro il budget.

### Lanci caldi
Un lancio è «caldo» se il gioco è già stato lanciato dopo l'avvio del PC (cronologia + `btime` di `/proc/stat`) o se più del 50% del suo manifest era già in memoria all'avvio. Nei lanci caldi le scansioni degli alberi non aggiungono file nuovi (solo quelli già nel manifest); i file aperti o mappati dai processi del gioco continuano a entrare. Il log lo dice («warm launch (…)»), `--status` lo riporta.

### Precarico
- **Quando:** 60 s dopo l'avvio del demone (la Dashboard intanto finisce di caricare), e 30 s dopo la chiusura dell'ultimo gioco; mai mentre un gioco è aperto o il demone sta imparando. Appena compare uno scope `xlauncher-game-*` si ferma (stato «paused») e riparte dopo.
- **Quali giochi:** punteggio = Σ lanci con dimezzamento ogni 7 giorni × bonus per i lanci di fila più recenti (+50% per lancio, fino a 5) × bonus per l'abitudine oraria (fino a +50%, quota di lanci entro 90 minuti dall'ora attuale). Al massimo 3 giochi, in ordine di punteggio, finché c'è budget.
- **Budget:** 25% della RAM, al massimo 6 GiB, mai oltre la memoria libera meno 2 GiB (`X_LAUNCHER_PREWARM_BUDGET_MB` per fissarlo). I pezzi in comune fra giochi (Proton, runtime di umu, librerie di sistema) si contano una volta. Dentro ogni gioco si prendono i pezzi in ordine di comparsa finché il budget basta: i dati della partita, comparsi dopo il menu, sono i primi a restare fuori.
- **Come:** per ogni gioco prima i metadati degli alberi (directory e inode), poi i pezzi a ondate per minuto di comparsa; ogni ondata in ordine di posizione sul disco (FIEMAP, ripiego sull'inode), intervalli contigui letti in un colpo, pezzi già in memoria saltati (`mincore`). Priorità di I/O idle (BFQ).
- **Stato** in `state.json` (`warm`: waiting/warming/paused/done/idle, gioco in corso, MiB fatti e totali, giochi pronti), base per lo step 5 (interruttore e riga nel Gestore dei processi).

### Comandi
- `--status`: stato del precarico, punteggio di ogni gioco e **MiB per minuto di comparsa** (per vedere quanto del manifest arriva dopo il menu).
- `--forget <id>`: dimentica quanto appreso per un gioco (manifest e riepilogo).
- `--warm-now`: un giro di precarico subito, poi esce.
- `--learn-pid` registra anche il lancio nella cronologia (prove).

Provato qui con il gioco finto: lancio freddo appreso; precarico dopo aver svuotato la cache → i pezzi appresi tornano in memoria, il file mai letto no; secondo lancio riconosciuto caldo, nessun file aggiunto; precarico fermato subito con un gioco attivo; punteggi coerenti (lanci recenti e di fila in testa).

### Da fare su HTPC prima della prova
Il manifest di Bioshock 2 contiene il rumore del secondo lancio: cancellarlo con `python3 prewarm.py --forget gog-bioshock_2` e rilanciare il gioco a freddo (dopo un riavvio) per impararlo di nuovo. Lasciato così, i file in più uscirebbero solo dopo 3 lanci freddi che non li usano.

Da verificare: dopo un riavvio, avvio della Dashboard → dopo ~60 s nel log `warm: plan …`, poi `warm: <gioco> ready in N s`; `--status` → «precarico: done … pronti: …»; lancio del gioco pronto molto più rapido che a freddo (riferimenti: Death Stranding finestra 62,7 s a freddo / 21,9 s precaricato con lo script); il lancio viene riconosciuto «warm» nel log.

## v3.4.32-dev.4 — Ottimizzazione del lancio, step 3: prewarm.py, il demone che impara

Confermata su HTPC la dev.3: BFQ attivo su `sda` anche dopo il riavvio; Dashboard in sessione standalone Openbox come sempre.

### prewarm.py (nuovo, radice del progetto)
Demone Python, solo libreria standard, avviato da `kiosk-launch.sh` dopo `tray.py`. Uno per sessione (`pgrep -f /prewarm.py`, che non confonde `scripts/diag-prewarm.py`). `nice 19` e I/O in classe idle (`ioprio_set`), rispettata da BFQ. In questa versione **impara soltanto**, il precarico arriva con lo step 4.

A ogni nuovo scope `xlauncher-game-<id>-<ms>` (cercato ogni 3 s nel cgroup del servizio utente di systemd; l'avvio si prende dai millisecondi del nome):
1. **Fotografia iniziale** (`mincore`) dei file già nel manifest del gioco. Le pagine già in memoria all'avvio non dicono nulla: potevano esserci per altri motivi o per il precarico stesso. Senza questa regola, un lancio precaricato ritroverebbe in memoria ciò che il demone ha caricato e il manifest non dimenticherebbe mai nulla.
2. **Per 5 minuti dall'avvio** o fino alla chiusura: ogni 2 s i file mappati e aperti dai processi dello scope (`/proc/<pid>/maps` e `fd`; i percorsi visti dentro il container di umu ricondotti all'host per device+inode); ogni 15 s quali pezzi da 64 KiB sono **entrati** in memoria, marcati col momento (dall'avvio) in cui compaiono. Prefix, runner, runtime di umu e cartella del gioco (`~/Games/<store>/<gioco>` dalla cartella di lavoro) letti dai processi stessi.
3. **Scansione degli alberi** a 60 s e alla fine (prefix, runner, cartella del gioco, runtime di umu se usato, `~/.cache/{nvidia,mesa_shader_cache*,fontconfig,radv_builtin_shaders}`): trova i file aperti e chiusi fra due giri. Esclusi `/proc`, `/sys`, `/dev`, `/run`, `/tmp`, i dati di X-Launcher (tranne le prefix dei launcher condivisi), il profilo di Chromium e la cartella `var/tmp-*` che umu ricrea a ogni avvio.
4. **Unione nel manifest** `~/.local/share/x-launcher/prewarm/manifests/<id>.json` (pezzi in corse `[inizio, quanti, momento, hit, miss]`). Un pezzo letto prende un hit e tiene il momento più precoce. Un pezzo fuori memoria all'avvio e non letto prende un miss: dopo 3 miss consecutivi esce. Un file cambiato (dimensione o data, es. aggiornamento del gioco) riparte da zero; un file sparito esce.
5. **Cronologia dei lanci** (ultimi 300) e riepilogo per gioco in `~/.local/share/x-launcher/prewarm/state.json`, base del punteggio dello step 4 e dello stato nel Gestore dei processi (step 5).

Il demone non legge il contenuto dei file del gioco (`mmap` senza accesso + `mincore` non caricano pagine); le uniche letture dal disco sono i metadati delle scansioni, a priorità idle. Giochi già aperti all'avvio del demone, o scope trovati con più di 60 s di ritardo: niente apprendimento (troppo tardi per vedere l'avvio).

Comandi: `python3 prewarm.py --status` (giochi appresi, MiB, lanci, quanto era già in memoria all'avvio); `--learn-pid PID --id NOME` per provarlo su un albero di processi qualsiasi. Spegnerlo: `X_LAUNCHER_PREWARM=0`. Log in `~/.local/share/x-launcher/prewarm.log`.

Provato qui con un "gioco" finto (lettura immediata e ritardata di un file grande, file aperto e chiuso in fretta, 4 lanci): pezzi e momenti registrati, file breve trovato dalla scansione, pezzo non più letto tolto al terzo lancio senza.

### kiosk-launch.sh
Avvio di `prewarm.py` con il Python di sistema (`python3 -I`), log in `~/.local/share/x-launcher/prewarm.log` (sovrascritto a ogni avvio), dopo il blocco del systray.

### INSTALL.md
Paragrafo «Precaricamento dei giochi: prewarm.py» dopo quello di BFQ.

Da verificare su HTPC: avvio della Dashboard → nel log `prewarm … started`; lancio di un gioco Wine/Proton (meglio dopo un riavvio, a cache vuota) → `learning started`, `tree scan at 60 s`, `learning done (closed|cap …)`; `python3 prewarm.py --status` elenca il gioco con i MiB appresi (ordine di grandezza atteso: Death Stranding ~1 GB, Bioshock 2 ~0,9 GB, Syndicate ~2,5 GB); nessun rallentamento percepibile del gioco durante i primi minuti.

## v3.4.32-dev.3 — Ottimizzazione del lancio, step 2: scheduler BFQ per i dischi meccanici (install.sh)

Confermata su HTPC la dev.2 (Death Stranding, sessione desktop con `--local-server`): `.xlauncher-verbs.json` scritto nella prefix; lo scope del gioco nasce a 7,5 s a freddo (era 40,7) e a 2,7 s precaricato (era 18,9); prima finestra a 62,7 s a freddo (era 82,6) e a 21,9 s precaricato (era 29,8). Death Stranding non ha verb nel profilo: i 20–40 s erano tutti di `winetricks list-installed`, che girava e falliva a ogni lancio.

### install.sh
- Nuova funzione `setup_io_scheduler()`: regola udev `/etc/udev/rules.d/60-x-launcher-iosched.rules` (`ATTR{queue/rotational}=="1"` → `ATTR{queue/scheduler}="bfq"`, solo dispositivi di tipo disco) e `/etc/modules-load.d/x-launcher-bfq.conf` (`bfq`). Applicata subito (`modprobe bfq`, `udevadm control --reload-rules`, `udevadm trigger --subsystem-match=block --action=change`), poi mostra lo scheduler di ogni disco rotativo con ✓ o un avviso.
- Nota esplicativa durante l'installazione (perché serve, cosa tocca: tutti i dischi rotativi compreso quello di sistema, SSD/NVMe esclusi; come evitarlo).
- Nuova opzione `--no-bfq`: non installa la regola e toglie quella eventualmente già presente. `--uninstall` la toglie. Senza la regola lo scheduler torna al predefinito al riavvio successivo.
- Vale anche con `--devel` (è una impostazione di sistema, non del pacchetto).

### Perché
Il precarico (step 3–4) leggerà con priorità di I/O "idle" per non rallentare la Dashboard, che sta sullo stesso disco; sullo scheduler mq-deadline (quello attuale dell'HTPC: `none [mq-deadline] kyber bfq`) quella priorità viene ignorata.

### INSTALL.md
Paragrafo «Scheduler BFQ per i dischi meccanici» dopo quello di `--devel`.

Da verificare su HTPC: `sudo ./install.sh --devel` mostra la nota e `sda: none mq-deadline kyber [bfq] ✓`; dopo un riavvio `cat /sys/block/sda/queue/scheduler` dice ancora `[bfq]`; uso normale della Dashboard e dei giochi senza differenze percepibili.

## v3.4.32-dev.2 — Sincronizzazione dei verb da winetricks.log (niente più `winetricks list-installed`)

Prova su HTPC della dev.1 (sessione desktop, `./build.sh start --local-server`, Death Stranding): nessuna impronta `.xlauncher-verbs.json` scritta né dopo la prova 1 né dopo la 4. Il log della Dashboard mostrava a ogni lancio «Rilevamento verb installati manualmente non riuscito (winetricks list-installed): Error: Command failed» con gli avvisi di winetricks «You are using a 64-bit WINEPREFIX» e «You appear to be using Wine's new wow64 mode»: su questa prefix Proton `list-installed` esce con errore. Il problema c'era già prima (la sincronizzazione dei verb installati a mano falliva sempre), ma con la dev.1 bloccava anche l'impronta, che richiedeva la sincronizzazione riuscita.

`list-installed` stampa soltanto il contenuto di `<prefix>/winetricks.log` (vedi Step 19d nel codice): `reconcileWinetricksVerbs()` ora legge il file direttamente. Stesso filtro (`ALL_KNOWN_WINE_VERBS`) e stessa logica dell'ultima versione OS. Nessun processo Wine per la sincronizzazione, nessun errore possibile; nessun `winetricks.log` = nessun verb installato con winetricks, sincronizzazione vuota e riuscita. La verifica dei verb del profilo (`winetricks --unattended <verb>`, solo alla verifica completa) non cambia.

Da verificare su HTPC: stesso test della dev.1 (prova 1 = verifica completa e impronta scritta, prova 4 = «controllo saltato» e scope molto prima dei 18,9 s).

## v3.4.32-dev.1 — Ottimizzazione del lancio, step 1: verifica winetricks con impronta

Primo step del ciclo dedicato alle prestazioni del lancio Wine/Proton a freddo (HTPC con tutto il sistema su HDD 2,5" USB, ST9500325AS via RTL9201/UAS, 32 GB di RAM, scheduler mq-deadline).

### Misure di partenza (scripts/diag-cold-launch.sh, nuovo)
Script di diagnosi in `scripts/` (con l'helper `scripts/diag-prewarm.py`): svuota la page cache, lancia e misura (processo del gioco, prima finestra, menu segnato con INVIO, MiB letti dal disco, tempo di disco occupato, attesa I/O PSI), costruisce il manifest dei file e degli intervalli letti dal lancio (/proc/<pid>/maps e fd, fotografie mincore di file e alberi interi), prova il precarico in ordine fisico (FIEMAP) con i metadati, stima la fine del caricamento dalla curva delle letture. Due modalità: `uri` (launcher condiviso + ricetta URI, lancio diretto con umu-run) e `dashboard` (lancio reale tramite `POST /api/launch`).

Risultati (menu principale, secondi dal lancio):

| Gioco | Lancio | Freddo | Precaricato | Caldo |
|---|---|---|---|---|
| Assassin's Creed Syndicate | umu + Ubisoft Connect | 259,6 | 109,0 | 76,1 |
| Bioshock 2 | Wine-Lutris | 117,7 | 75,8 | — |
| Death Stranding | GE-Proton diretto | 111,1 | 45,8 | — |

- Lancio a freddo quasi tutto attesa del disco (fino al 92% del tempo con il disco occupato).
- Precarico: 0,9–2,7 GB a ~30–36 MiB/s; i file grandi del gioco servono solo in parte (Death Stranding: 195 MiB su 42,7 GB), da qui il precarico per intervalli.
- `UMU_RUNTIME_UPDATE=0` fa risparmiare 3–4 s: deciso di NON usarlo (bloccherebbe gli aggiornamenti del runtime).
- La regola «letture ferme» per capire quando il gioco è al menu non regge (Bioshock 2: i filmati iniziali leggono in continuo); il demone userà fotografie scaglionate con tetto di tempo e budget.
- La preparazione prima che la Dashboard avvii il gioco (verifica dei verb winetricks) costava 34–41 s a freddo e 19–20 s anche con tutto in cache, a ogni lancio dei giochi Wine/Proton senza launcher condiviso.

### Verifica winetricks con impronta (gameManager.ts)
`reconcileWinetricksVerbs()` lanciava a ogni avvio `winetricks --unattended <verb>` per ogni verb del profilo più `winetricks list-installed`. Ora, dopo una verifica completa riuscita, scrive nella prefix un'impronta (`<prefix>/.xlauncher-verbs.json`) di ciò da cui dipende l'esito:
- verb del profilo;
- runner e build di Proton (file `version` della build, quindi anche "Proton - Experimental" aggiornato sul posto);
- dimensione e data di `winetricks.log` della prefix (winetricks lo aggiorna a ogni installazione, anche da terminale: un verb installato a mano fa ripartire la verifica completa, e la sincronizzazione col profilo funziona come prima).

Se al lancio l'impronta coincide, la verifica si salta (log: «Dipendenze winetricks invariate dall'ultima verifica…»). Qualunque cambiamento la fa ripartire completa, identica a prima. L'impronta si scrive solo se ogni verb del profilo risulta a posto (winetricks uscito senza errori o verb presente in `winetricks.log`) e `list-installed` è riuscito: un verb che fallisce viene ritentato al lancio successivo come prima. Prefix nuova (cambio di runner): nessuna impronta finché la prefix non esiste. Per forzare la verifica completa basta cancellare `.xlauncher-verbs.json` dalla prefix. I giochi con launcher condiviso non cambiano (la riconciliazione era già saltata).

Da verificare su HTPC: primo lancio = verifica completa e impronta scritta; dal secondo il log dice «controllo saltato» e lo scope del gioco nasce subito (con `scripts/diag-cold-launch.sh`, riga «scope: … (dopo N s)»: era 19–20 s precaricato).

### Prossimi step (in ordine)
2. Regola udev BFQ per i dischi rotativi in `install.sh`, con nota esplicativa durante l'installazione.
3. `prewarm.py` — apprendimento: osserva gli scope `xlauncher-game-*`, fotografie mincore scaglionate (ogni 15 s dalla finestra, fino a finestra + 150 s o alla chiusura) degli alberi del gioco (prefix, runner, cartella del gioco, runtime di umu, cache di font e shader), manifest per gioco in `~/.local/share/x-launcher/prewarm/`, intervalli uniti a ogni lancio e scadenza di quelli non più usati.
4. Precarico all'avvio della Dashboard (dopo un ritardo): punteggio probabilistico (frequenza con decadimento, lanci consecutivi, fascia oraria), metadati + intervalli in ordine fisico, budget di RAM, pausa quando parte un gioco.
5. Interruttore «Precaricamento giochi» nelle opzioni (IT/EN) e riga di stato nel Gestore dei processi.
