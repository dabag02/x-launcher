# X-Launcher — Installazione

> ⚠️ Non riutilizzare mai `node_modules` o `dist` da versioni precedenti.
> Estrai/clona sempre in una cartella nuova e segui questa procedura dall'inizio.

---

## 1. Dipendenze richieste

X-Launcher è un demone Node.js + una finestra browser + un'icona tray Python, che si appoggia a diversi strumenti di sistema. Alcuni sono necessari solo per **compilare**, altri servono a **runtime** per specifiche funzionalità (uno store, un tipo di gioco, un desktop environment).

> **Nota sulla distribuzione**: da `v1.5.0-Venus`, `setup-linux.sh` rileva automaticamente Arch/derivate (`pacman`), Debian/Ubuntu/derivate (`apt`) e Fedora/RHEL/derivate (`dnf`), installando le dipendenze fondamentali con il nome pacchetto giusto per ciascuna famiglia. **Stato di verifica onestamente dichiarato**: Arch è verificato su hardware reale in tutta la sessione di sviluppo di questo progetto; i nomi pacchetto per Debian/Fedora sono verificati sulla documentazione ufficiale di ciascuna distro (non indovinati) ma non ancora testati su una macchina reale — se qualcosa non funziona lì, segnalalo con l'errore esatto. I comandi manuali qui sotto restano in sintassi `pacman` per Arch; per le altre due famiglie usa `setup-linux.sh` oppure consulta la mappatura pacchetto all'inizio dello script stesso.

### Per compilare (obbligatorie)

```bash
sudo pacman -S nodejs-lts-jod npm base-devel python
```

- **Node.js v22 LTS** e **npm**
- **base-devel** (gcc/make) — necessario per compilare `better-sqlite3`, un modulo nativo
- **python3** — usato sia dal build (verifica/creazione ambiente) sia dalla tray a runtime

### Per la tray dell'icona di sistema (gestita automaticamente da `build.sh`)

Nessuna azione manuale richiesta: `build.sh` crea da solo un virtualenv Python dedicato (`.venv-tray/`) e vi installa `pystray`, `pillow`, `python-xlib`. Serve solo che `python3 -m venv` funzioni sul sistema (pacchetto `python` sopra è sufficiente su Arch; su Debian/Ubuntu potrebbe servire anche `python3-venv`).

### Per la gestione delle finestre (kiosk mode, tutti i desktop environment)

```bash
sudo pacman -S wmctrl xorg-xprop
```

- **wmctrl** — nascondere/mostrare/massimizzare la finestra della Dashboard durante il gioco (protocollo EWMH, funziona su qualunque window manager conforme: xfwm4, Mutter, KWin, Marco)
- **xprop** (pacchetto `xorg-xprop` su Arch, `x11-utils` su Debian/Ubuntu, `xorg-x11-utils` su Fedora) — rimozione della decorazione della finestra via `_MOTIF_WM_HINTS`, il meccanismo cross-desktop usato quando il trucco specifico di XFCE non è disponibile

### Solo su XFCE (opzionale, migliora l'aspetto ma non è essenziale)

`xfconf-query` fa già parte di un'installazione XFCE standard — nessun pacchetto aggiuntivo da installare. Su MATE/GNOME/Plasma questi comandi vengono automaticamente saltati (rilevamento del desktop via `$XDG_CURRENT_DESKTOP`), senza errori.

### Cursore del mouse nascosto (opzionale)

```bash
sudo pacman -S unclutter-xfixes
```

Senza questo pacchetto, il cursore viene comunque nascosto ma solo dopo il primo focus della finestra (fallback JavaScript lato client).

### Browser (almeno uno dei due)

```bash
sudo pacman -S chromium
# oppure
sudo pacman -S firefox
```

Entrambi supportati e testati in modo equivalente (finestra a schermo intero senza decorazione, nessuna barra indirizzi). Scelta a runtime: `./kiosk-launch.sh firefox` o `./build.sh start firefox` per forzare Firefox, altrimenti Chromium ha la priorità di default se entrambi sono installati.

### Store e librerie di gioco — FONDAMENTALI per chi usa quello store

| Store | Pacchetto/strumento | Note |
|---|---|---|
| Steam | `steam` | Lettura libreria via file manifest locali + Steam Web API (opzionale, per il tempo di gioco ufficiale) |
| GOG | [`lgogdownloader`](https://github.com/Sude-/lgogdownloader) | Arch: AUR. Debian/Ubuntu: pacchetto ufficiale. **Fedora: pacchetto ufficiale diretto** (`sudo dnf install lgogdownloader`, verificato — nessun COPR necessario). Scraping libreria, download, dimensione prevista di installazione |
| Epic Games | [`legendary`](https://github.com/derrod/legendary) | `pip install --user legendary-gl` funziona su qualunque distro (via `setup-linux.sh` o a mano) — più affidabile del pacchetto di sistema, che non tutte le distro hanno |
| Amazon Games — **RACCOMANDATO** | [`nile`](https://github.com/imLinguin/nile) | Nessun pacchetto pulito su nessuna distro, nemmeno PyPI (il nome "nile" su PyPI è un progetto Python estraneo, non installarlo). Via cross-distro: `pip install --user git+https://github.com/imLinguin/nile.git`. Su Arch, l'AUR `nile-git` è l'alternativa nativa |
| Classic Console (ROM) | [`RetroArch`](https://www.retroarch.com/) + core libretro necessari, [`ScummVM`](https://www.scummvm.org/) (giochi punta-e-clicca), [`DOSBox Staging`](https://dosbox-staging.github.io/) (giochi DOS) | Nessun account richiesto — legge direttamente `~/Roms/` (percorso configurabile, vedi `.env`). Sistemi CD/DVD (PSX, Saturn, Dreamcast, PS2) supportati come `.zip`/`.7z` (richiede `unzip` e `p7zip`, estrazione automatica persistente al primo avvio) o come cartella già estratta, con qualunque combinazione di `.cue`/`.bin`/`.gdi`/`.chd`/`.iso`. Titoli multi-disco riconosciuti automaticamente (tag `(Disc N)`/`(CD N)` nel nome) e uniti in un `.m3u` generato per il cambio disco da RetroArch |

### Compatibilità Windows (Wine/Proton) — FONDAMENTALE

```bash
sudo pacman -S wine winetricks
```

**`winetricks` non è opzionale**: senza, il widget "Dipendenze Wine" dell'overlay non può installare nessuna delle dipendenze redistribuibili (vcrun, dxvk, corefonts, d3dcompiler, dotnet...) — Wine da solo non basta a far partire molti giochi. Da v4.0.41-Jupiter la verifica dei verb del profilo non si ripete a ogni lancio: dopo una verifica completa riuscita la Dashboard scrive nella prefix l'impronta `.xlauncher-verbs.json` (verb del profilo, runner e build di Proton, dimensione e data di `winetricks.log`) e finché non cambia nulla la salta; i verb installati a mano si leggono direttamente da `<prefix>/winetricks.log`. Per forzare la verifica completa al lancio successivo basta cancellare `.xlauncher-verbs.json` dalla prefix. Proton viene invece rilevato automaticamente se già installato tramite Steam, oppure via GE-Proton — vedi sotto.

### Gestione build Proton-GE — RACCOMANDATO

```bash
pip install --user protonup-ng
# oppure ProtonUp-Qt da Flathub (interfaccia grafica)
```

Alternativa se non disponibili: Steam stesso installato serve anche come fonte per i runner Proton "ufficiali" (non GE), oltre al proprio ruolo di store.

### EasyAntiCheat / BattlEye — RACCOMANDATO (solo se giochi con questi anti-cheat)

```bash
sudo pacman -S lutris   # Debian/Ubuntu/Fedora: vedi lutris.net per repository dedicato
```

### Overlay prestazioni — RACCOMANDATI

```bash
sudo pacman -S mangohud gamemode
```

**FSR non richiede alcuna installazione separata**: è una capacità della versione di Wine installata (>= 7.x, verificato nel codice), non un pacchetto a sé.

### AI Advisor (assistente sperimentale per la risoluzione dei problemi) — RACCOMANDATO

```bash
curl -fsSL -o /tmp/ollama-install.sh https://ollama.com/install.sh
less /tmp/ollama-install.sh      # leggilo prima di eseguirlo
sh /tmp/ollama-install.sh
```

Le schede AI cloud (Gemini/ChatGPT/DeepSeek/Claude) non richiedono nulla da installare, solo una chiave API inserita dall'interfaccia.

### Rilevamento hardware (tab Info Hardware) — FONDAMENTALE

```bash
sudo pacman -S pciutils
```

Serve per `lspci`, usato per identificare la GPU. Se la GPU è NVIDIA, serve anche il driver proprietario NVIDIA (per `nvidia-smi`, controllato per primo se presente).

### Solo per la sessione dedicata (Gamescope) — attualmente incompleta

```bash
sudo pacman -S gamescope
```

La modalità "sessione dedicata senza desktop sotto" è **oggi incompleta e non consigliata** — l'uso previsto e testato è l'installazione entro un desktop environment esistente (XFCE/MATE/GNOME/Plasma).

---

### Solo per la sessione Openbox "Shell" — RACCOMANDATA per la Dashboard in modalità Shell

La sessione standalone **Xorg + Openbox** (Dashboard e giochi in spazi separati, vedi §4.1) richiede, oltre a quanto sopra:

| Strumento | Arch | Debian/Ubuntu |
|---|---|---|
| Window manager | `openbox` | `openbox` |
| Gestione finestre da riga di comando | `wmctrl`, `xdotool` | `wmctrl`, `xdotool` |
| Layout dei monitor | `xorg-xrandr` | `x11-xserver-utils` |

Il gestore degli spazi usa il venv `.venv-tray` creato da `./build.sh compile` (`python-xlib` incluso) e legge il controller da `/dev/input/event*` (accessibile all'utente della sessione grafica, senza permessi particolari).

### Screenshot, clip e Multimedia — FONDAMENTALE (da v3.3.17-Mars; presentazioni da v3.4.27-Mars)

Screenshot e clip dei giochi (sessione Openbox), la sezione Multimedia della Dashboard (miniature, salvataggio in FHD/HD, durata delle clip, presentazioni automatiche degli screenshot), la condivisione su YouTube con la filigrana e la grafica dell'overlay richiedono:

| Strumento | A cosa serve | Arch | Debian/Ubuntu |
|---|---|---|---|
| `gpu-screen-recorder` | cattura della finestra del gioco (screenshot) e clip H.264 su NVENC | `gpu-screen-recorder` (repository extra) | nessun pacchetto ufficiale: dai sorgenti, https://git.dec05eba.com/gpu-screen-recorder |
| `ffmpeg` / `ffprobe` | miniature delle clip, salvataggio in FHD/HD, taglio delle clip, presentazioni (filtri `xfade`, `zoompan`, `drawtext`, `gblur`), filigrana | `ffmpeg` | `ffmpeg` |
| ImageMagick (`magick`, o `convert`/`import` nella versione 6) | conversione degli screenshot in JPEG, miniature, screenshot di ripiego senza gpu-screen-recorder | `imagemagick` | `imagemagick` |
| `xdg-user-dir` (consigliato) | cartella Musica dell'utente per le presentazioni (anche «Musica» in italiano); senza, `~/.config/user-dirs.dirs`, `~/Musica`, `~/Music` | `xdg-user-dirs` | `xdg-user-dirs` |

```bash
sudo pacman -S gpu-screen-recorder ffmpeg imagemagick xdg-user-dirs
```

`setup-linux.sh` le installa con le altre fondamentali; `install.sh` avvisa se mancano (da v3.4.27-Mars controlla anche i quattro filtri di ffmpeg delle presentazioni). Da v3.4.28-dev.3 anche la Dashboard le mostra in Impostazioni → Sistema → Tool di sistema, gruppo **Multimedia** (FFmpeg con l'esito dei filtri delle presentazioni, ImageMagick, GPU Screen Recorder, xdg-user-dirs); le dipendenze fondamentali mancanti sono in giallo. La dipendenza npm `qrcode` (QR dell'accesso a YouTube e dei link condivisi) arriva con `npm install`. Su Fedora il pacchetto ufficiale è `ffmpeg-free`: per la riconversione con NVENC serve l'ffmpeg di RPM Fusion (senza, si ripiega su x264).

---

## 2. Compilazione

```bash
cd x-launcher
mkdir -p ~/.local/share/x-launcher
cp .env.example ~/.local/share/x-launcher/.env      # poi modifica .env con le tue chiavi (vedi sezione 5)
chmod +x build.sh kiosk-launch.sh install.sh
npm install
./build.sh compile
```

`npm install` scarica le dipendenze Node (inclusa la compilazione nativa di `better-sqlite3`, per cui serve `base-devel`/gcc). `./build.sh compile` produce `dist/` (backend) e `dist/assets/` (frontend).

> **npm 12 o superiore**: se dopo `npm install` l'avvio fallisce con un errore tipo `Could not locate the bindings file`, gli script di installazione dei pacchetti nativi sono stati bloccati nonostante siano già autorizzati in `package.json` (`allowScripts`) — capita tipicamente reinstallando su un `node_modules` non vuoto (es. dopo un aggiornamento di npm). Basta lanciare `npm rebuild` una volta. Chi usa `setup-linux.sh` non deve fare nulla: lo script lo esegue già in automatico.

---

## 3. Uso locale (senza installazione di sistema)

Il progetto funziona perfettamente lanciato direttamente dalla propria cartella, senza alcuna installazione:

```bash
./build.sh              # compila E avvia
./build.sh start        # avvia senza ricompilare (demone già compilato)
./build.sh start firefox   # avvia forzando Firefox invece di Chromium
./build.sh dev           # modalità sviluppo, con hot module reload
./build.sh start --local-server   # avvia su una porta dedicata (3001),
                                   # senza toccare un xdash.service già
                                   # attivo in /opt — utile per testare
                                   # modifiche locali in parallelo a
                                   # un'installazione di sistema esistente
```

Con `--local-server` un badge rosso compare sotto il numero di versione
nel quick-menu, per non confondere mai quale istanza si sta guardando.

Le opzioni si possono combinare (`./build.sh start --local-server --spaces-mode`). `--spaces-mode` ha senso nella sessione Openbox "Shell" (§4.1): vedi lì.

Utile durante lo sviluppo attivo o per provare X-Launcher senza impegnarsi in un'installazione permanente.

---

## 4. Installazione di sistema (opzionale)

Per rendere X-Launcher disponibile come **sessione di login dedicata** (selezionabile dalla schermata LightDM) o **raggiungibile da riga di comando** con un nome breve da qualunque cartella:

```bash
sudo ./install.sh
```

Cosa fa, nel dettaglio:
- Copia il progetto (già compilato — esegui prima `./build.sh compile`) in `/opt/x-launcher/` (percorso FHS standard per software non pacchettizzato dalla distro)
- Crea un link `x-launcher` in `/usr/local/bin/`, eseguibile da qualunque cartella
- Installa la sessione LightDM (`xlauncher.desktop`) per l'avvio come sessione di login dedicata
- Installa in `/opt` anche `spaces.py` e la cartella `openbox/` (sessione Openbox "Shell", §4.1), crea il link `x-launcher-spaces` in `/usr/local/bin/` e prepara, **per l'utente che ha lanciato `sudo`**, le cartelle e i symlink di una sessione Openbox pulita (vedi §4.1)
- Registra il protocollo `xlaunch://<id-gioco>` a livello di sistema (per lanciare un gioco da link esterni — script, automazioni, integrazioni di terze parti — senza dover aprire la Dashboard)

Le impostazioni, il database, i log e tutto ciò che è specifico dell'utente restano sempre in `~/.local/share/x-launcher/` (mai in `/opt`), e sopravvivono a reinstallazioni/aggiornamenti.

Per disinstallare:
```bash
sudo ./install.sh --uninstall
```

Rimuove `/opt/x-launcher`, il link e le registrazioni di sistema. **Non tocca** `~/.local/share/x-launcher/` (dati per-utente).

### 4.1 Sessione Openbox "Shell" (Dashboard e giochi in spazi separati)

Seconda sessione standalone, accanto alla Kiosk gamescope (che resta invariata): **Xorg + Openbox**, nessun desktop sotto. La Dashboard sta nello **spazio 0** (desktop 1), ogni gioco lanciato prende uno **spazio** libero (fino a 3, desktop 2-4) e ci passa da solo. Si seleziona come **"Openbox"** dal greeter LightDM (voce fornita dal pacchetto `openbox`).

**Controller** (letto direttamente da `/dev/input`, funziona qualunque finestra sia in primo piano):
- **Select + D-pad destra / sinistra** — spazio successivo / precedente (ciclico sugli spazi occupati)
- **Select + L1 + R1** — torna alla Dashboard

**Tastiera** (scorciatoie di sviluppo): `Ctrl+Alt+Destra` / `Ctrl+Alt+Sinistra` / `Ctrl+Alt+Su` = successivo / precedente / Dashboard; `Ctrl+Alt+Q` = esci dalla sessione.

**Riga di comando**: `x-launcher-spaces state | next | prev | dashboard | switch N | clients | freeze [on|off|status] | thaw [scope] | overlay [open|close|status|on|off|key K]` (`clients` elenca ogni finestra con la classificazione e il desktop reale: utile per diagnosticare un gioco che non compare).

**Cosa prepara `install.sh`** — per l'utente reale (quello che ha lanciato `sudo`, mai per root):

| Percorso | Contenuto |
|---|---|
| `~/.config/openbox/rc.xml` | symlink → `/opt/x-launcher/openbox/rc.xml` |
| `~/.config/openbox/autostart` | symlink → `/opt/x-launcher/openbox/autostart` |
| `~/.config/openbox/spaces-ctl` | symlink → `/opt/x-launcher/openbox/spaces-ctl` |
| `~/.config/x-launcher/shell-display.conf.example` | copia dell'esempio per il layout dei monitor (la `shell-display.conf` attiva non viene mai creata né toccata) |
| `~/.config/x-launcher/spaces-nofreeze.conf.example` | copia dell'esempio dei giochi da non congelare (la `spaces-nofreeze.conf` attiva non viene mai creata né toccata) |
| `~/.local/share/x-launcher/` | log della sessione (`openbox-session.log`, `display.log`, `tray.log`) |

Se esiste già un `rc.xml` o `autostart` personale viene salvato come `*.bak-<data>`, mai cancellato. Un symlink che punta altrove (tipicamente a una copia di sviluppo): da `v3.0.1-Mars`, in un terminale l'installer **chiede** se ripuntarlo a `/opt` (invio = sì); senza terminale lo lascia com'è. Per ripuntarlo sempre, senza domande: `sudo ./install.sh --relink-openbox`. I link `/usr/local/bin/x-launcher` e `/usr/local/bin/x-launcher-spaces` vengono sempre ripuntati a `/opt`. Passaggi per portare una milestone in `/opt` partendo da una copia di sviluppo: `./build.sh compile` (crea/aggiorna `.venv-tray` con pillow e python-xlib), poi `sudo ./install.sh --relink-openbox`, poi riavvia la sessione Openbox. L'installer avvisa se il venv di `/opt` non può importare `overlay.py`. Per non toccare `~/.config` dell'utente: `sudo ./install.sh --no-openbox`. La disinstallazione rimuove solo i symlink che puntano a `/opt/x-launcher/openbox`.

**Cifratura dei segreti e del backup** (da v3.2.5-Mars). Chiavi API dei provider AI, client secret del Cloud Backup e token di Drive sono salvati **cifrati** (AES-256-GCM); la chiave casuale è nel file `~/.local/share/x-launcher/secret.key` (0600, creato al primo uso, **da non perdere né copiare insieme al database**: senza, le chiavi vanno reinserite). I valori vecchi in chiaro vengono cifrati da soli al primo avvio. In *Gestisci account → Cloud Backup* i campi **Passphrase** e **Conferma** (minimo 8 caratteri, da scrivere due volte uguali) cifrano il bundle prima del caricamento su Drive; la passphrase resta cifrata sul tuo disco (`backup-passphrase.enc`), mai su Drive, quindi i backup partono senza chiederla. **Se la perdi il backup non è recuperabile.** Per ripristinare su un'altra macchina imposta prima la stessa passphrase. Senza passphrase il backup parte non cifrato, come prima, e il widget lo segnala. Per toglierla: `curl -X DELETE` su `/api/cloud-backup/passphrase` (con il token) oppure cancella `backup-passphrase.enc`. Il file `.env` locale resta in chiaro (lo modifichi a mano).

**Versioni di sviluppo: `--devel`** (da v3.2.5-Mars). `sudo ./install.sh --devel`, lanciato dalla cartella del pacchetto da provare, installa comunque in `/opt/x-launcher` ma fa puntare al **pacchetto locale** (la cartella da cui lanci l'installer) tutto ciò che si lancia: i symlink `~/.config/openbox/{rc.xml,autostart,spaces-ctl}` (sempre, senza domande), `/usr/local/bin/x-launcher` e `x-launcher-spaces`, e l'`Exec=` della sessione Kiosk e di `xlaunch://`. `autostart` vede una cartella diversa da `/opt` e passa da solo `--local-server`. Dopo ogni `./build.sh compile` basta riavviare la sessione, senza reinstallare. È l'opposto di `--relink-openbox` (riporta a `/opt`) e le due non si combinano; per tornare alla stabile lancia `sudo ./install.sh --relink-openbox` dalla cartella della milestone. Da v3.2.12-Mars il percorso del pacchetto può contenere spazi e caratteri speciali: l'installer crea il collegamento a nome fisso `/opt/x-launcher-devel` → cartella di sviluppo e fa puntare lì sessioni, comandi e symlink, così il percorso reale non finisce mai nei file `.desktop`. La disinstallazione rimuove anche questi symlink di sviluppo e `/opt/x-launcher-devel`.

**Scheduler BFQ per i dischi meccanici** (da v4.0.41-Jupiter). L'installer aggiunge la regola udev `/etc/udev/rules.d/60-x-launcher-iosched.rules`, che mette lo scheduler BFQ su tutti i dischi rotativi (HDD, compreso quello di sistema; SSD e NVMe non cambiano), e `/etc/modules-load.d/x-launcher-bfq.conf` per caricare il modulo `bfq` a ogni avvio. Serve al precaricamento dei giochi: legge con priorità di I/O minima per non rallentare la Dashboard, e Linux rispetta quella priorità solo con BFQ. L'installer la applica subito e mostra lo scheduler di ogni disco rotativo (`[bfq]` = attivo). `sudo ./install.sh --no-bfq` non la installa e toglie quella già presente; anche `--uninstall` la toglie. Tolta la regola, lo scheduler torna al predefinito al riavvio successivo. Verifica a mano: `cat /sys/block/sda/queue/scheduler`.

**Precaricamento dei giochi: `prewarm.py`** (da v4.0.41-Jupiter). Demone Python (solo libreria standard, nessun venv) avviato da `kiosk-launch.sh` insieme alla Dashboard, uno per sessione, a priorità minima di CPU e di I/O (la priorità di I/O vale con lo scheduler BFQ, vedi sopra).
- **Impara** a ogni lancio di un gioco (scope `xlauncher-game-*`): per 5 minuti, o fino alla chiusura, annota quali pezzi di file entrano in memoria e in che momento, e li salva in `~/.local/share/x-launcher/prewarm/manifests/<id-gioco>.json`. I lanci «caldi» (gioco già lanciato dopo l'avvio del PC, o manifest già per metà in memoria) non aggiungono file trovati per caso; ciò che il gioco smette di usare esce dopo 3 lanci a freddo che non lo leggono.
- **Precarica** 60 s dopo l'avvio e 30 s dopo la chiusura di ogni gioco, ma solo quando il disco resta calmo per 20 s (Chromium e l'interfaccia della Dashboard già caricati), e cede il disco a chiunque altro legga. Sceglie i giochi più probabili (lanci recenti, lanci di fila, abitudine oraria; al massimo 3) entro un budget di memoria (25% della RAM, massimo 6 GiB, mai oltre la memoria libera meno 2 GiB; `X_LAUNCHER_PREWARM_BUDGET_MB` per cambiarlo): prima i primi 2 minuti di ogni gioco, poi il resto, in ordine di posizione sul disco. Si ferma appena parte un gioco.
- **Gestore dei Processi**: riga «Precaricamento giochi» con l'interruttore (acceso per default, chiave `prewarm=on|off` in `app.conf`). Acceso mostra lo stato (in attesa del disco, gioco in preparazione con la percentuale, in pausa, giochi pronti, gioco in apprendimento); spento il demone non precarica più, continua ad apprendere in silenzio e la riga non mostra alcuno stato.
- **Comandi** dalla cartella del progetto: `python3 prewarm.py --status` (stato, giochi appresi, MiB per minuto, punteggi), `--forget <id-gioco>` (dimentica un gioco), `--warm-now` (un giro di precarico subito). Log: `~/.local/share/x-launcher/prewarm.log`. Dopo aver aggiornato `prewarm.py`: `pkill -f /prewarm.py` e riavvia la Dashboard.
- **Spegnerlo del tutto**, apprendimento compreso: `X_LAUNCHER_PREWARM=0` in `~/.config/openbox/environment`.
- **Diagnosi**: `scripts/diag-cold-launch.sh` (con `scripts/diag-prewarm.py`) misura un lancio a freddo, caldo e precaricato (processo, prima finestra, menu segnato con Invio, MiB letti, disco occupato); `--help` per le opzioni.

**Monitor**: nella sessione si lavora col **solo monitor principale**, gli altri vengono spenti (a ogni avvio `openbox/display.sh` applica un layout deterministico: l'output principale è primario e sta a `+0+0`). Senza configurazione sceglie da solo (l'output già primario, altrimenti il più grande). Per scegliere esplicitamente: copia `~/.config/x-launcher/shell-display.conf.example` in `shell-display.conf` e imposta `MAIN_OUTPUT`; `SECONDARY="keep"` tiene accesi gli altri monitor (con `XRANDR_ARGS` per il layout; `bash /opt/x-launcher/openbox/display.sh --capture`, lanciato in XFCE col layout desiderato, stampa la riga pronta). Esito e verifica in `~/.local/share/x-launcher/display.log` (`VERIFY=OK solo il monitor principale … è attivo`).

**Modalità spazi** (`kiosk-launch.sh --spaces-mode`, passata di default da `openbox/autostart`): la Dashboard congela l'input solo quando **non** è lo spazio corrente e torna libera quando ci si ritorna (si può lanciare un secondo gioco con il primo in un altro spazio); se un gioco non compare in nessuno spazio entro 45 s la Dashboard viene comunque liberata. Un badge azzurro "Modalità spazi · spazio N · giochi M" sotto il numero di versione nel quick-menu è una nota di sviluppo: da `v3.2.0-Mars` compare solo nella copia di sviluppo (`--localdev`); nella sessione stabile è spento, si riaccende con `X_LAUNCHER_SPACES_BADGE=1` in `~/.config/openbox/environment` (`0` lo spegne anche in sviluppo); `[SPACES-DIAG]` in `daemon.log` registra visibilità, focus e i bottoni che la Dashboard riceve davvero. Si disattiva con `X_LAUNCHER_SPACES_MODE=0` in `~/.config/openbox/environment`. `openbox/autostart` e `kiosk-launch.sh` vanno aggiornati **insieme**: `autostart` passa l'opzione solo se `kiosk-launch.sh` la conosce, e lo script ignora le opzioni `--…` sconosciute.

**Congelamento dei giochi** (da v2.7.1-Mercury): i giochi che non stanno nello spazio corrente vengono **congelati** (`systemctl --user freeze <scope>.scope`): non ricevono input dal controller e non consumano CPU; tornando nel loro spazio vengono scongelati prima di mostrarli. Da v3.2.16-Mars un terzo gioco non parte: la Dashboard mostra un avviso sul limite di 2 giochi contemporanei (esclusi Steam Big Picture e i giochi Steam, sempre nello spazio 3); rilanciare un gioco già aperto non ne apre una seconda istanza e mostra solo un avviso. I giochi Steam girano nello spazio 3 insieme a Steam e si congelano con lui (vedi sotto). Al riavvio del demone e all'uscita gli scope congelati vengono scongelati. Controllo: `X_LAUNCHER_SPACES_FREEZE=0` (in `~/.config/openbox/environment`) lo disattiva; `~/.config/x-launcher/spaces-nofreeze.conf` (uno scope o prefisso per riga, ad es. `xlauncher-game-minecraft`; copia l'esempio `spaces-nofreeze.conf.example` che l'installer mette nella stessa cartella) esclude dei giochi; a runtime `x-launcher-spaces freeze on|off|status` e `x-launcher-spaces thaw [scope]`. In caso di emergenza: `systemctl --user thaw <scope>.scope`.

**Congelamento della Dashboard** (da v3.2.1-Mars): in modalità spazi `kiosk-launch.sh` avvia il browser in uno scope `xlauncher-dashboard-<ts>` e `spaces.py` lo congela quando lo spazio corrente non è lo 0 (con 2 s di ritardo), scongelandolo prima di tornarci, anche dall'overlay. `X_LAUNCHER_SPACES_FREEZE_DASHBOARD=0` lo spegne (il blocco in pagina resta); `x-launcher-spaces freeze off` scongela tutto.

**Overlay degli spazi e dei servizi** (da v2.7.2-dev.1, `kiosk-launch.sh --spaces-overlay`, passata di default da `openbox/autostart`): Select + D-pad destra/sinistra apre una schermata a schermo intero (disegnata da `overlay.py`, nessuna dipendenza oltre a Pillow e python-xlib del venv del tray) con gli spazi aperti e, in alto a destra, i servizi. Dentro: D-pad o levetta sinistra spostano, **A** conferma/attiva, **B** annulla; **su** porta ai servizi (Bluetooth, Wi-Fi, LAN, − volume +), **giù** torna agli spazi; su − e + A cambia il volume (tenuto premuto si ripete). Mentre è aperta, il gioco corrente è congelato e il pad è in esclusiva. Bluetooth, Wi-Fi e LAN sono pulsanti con lo stato in vista (Acceso/Spento, Collegata/Scollegata) e si attivano con **A** (da v3.2.5-Mars): accendere è immediato, **spegnere chiede conferma** come «Esci» nel quick-menu (primo A: il pulsante diventa rosso con «Conferma con A»; secondo A: esegue e torna blu; B, un movimento o 4 s la annullano). Volume −, muto e + restano a selezione normale. Si possono limitare con `X_LAUNCHER_OVERLAY_TOGGLES=wifi` (vuoto = solo stato). Servono, per i servizi, `wpctl` (o `pactl`), `bluetoothctl`, `nmcli` (quelli che mancano risultano "Non disponibile"). Per tornare al cambio diretto: `X_LAUNCHER_SPACES_OVERLAY=0` in `~/.config/openbox/environment`, oppure `x-launcher-spaces overlay off`. Select + L1 + R1 (Dashboard) resta sempre diretto. Le copertine dei giochi sono copie locali in `~/.local/share/x-launcher/covers/` (riempite dal backend; `X_LAUNCHER_OVERLAY_ART=auto|hero|cover|off`). Dopo A/B il gioco resta congelato e il pad in esclusiva per 0,6 s (`X_LAUNCHER_OVERLAY_THAW_DELAY_S`, 0 = subito). `overlay.py` va aggiornato insieme a `spaces.py`, `kiosk-launch.sh` e `openbox/autostart`. Da v3.2.29-dev.6, nella carta dello spazio selezionato, giù porta alla riga dei pulsanti: la X rossa di chiusura al centro e, negli spazi dei giochi (non Steam), **Rec** a destra (sinistra/destra li percorrono tutti, spazio per spazio); le etichette compaiono sotto i pulsanti. A su Rec porta al gioco e avvia la clip appena il gioco è scongelato; su una clip in corso la ferma. Una carta piccola di uno spazio che sta registrando mostra «● REC».

**Screenshot dei giochi** (da v3.2.29-dev.3, sessione Openbox con gli spazi): il tasto **Share** del controller, premuto brevemente (da v3.2.29-dev.5; prima Select + D-pad su, che i giochi intercettavano), cattura la sola finestra del gioco dello spazio corrente (spazi 1 e 2; non la Dashboard e non Steam, che ha i suoi) e la salva in `~/.local/share/x-launcher/multimedia/<Titolo del gioco>/Screenshot/AAAA-MM-GG_hh-mm-ss.jpg`; nella Dashboard compare una notifica per gioco col numero di screenshot nuovi. Servono `gpu-screen-recorder` (consigliato: cattura via GPU) oppure `import` di ImageMagick (ripiego), e ImageMagick per la conversione in JPEG (vedi §1, «Screenshot, clip e Multimedia»):
```bash
sudo pacman -S gpu-screen-recorder imagemagick ffmpeg
```
Share viene letto dal device «Keyboard» che xpadneo crea per il controller (lo manda come F12) o, col driver `xpad`, come `KEY_RECORD` dal pad; tenuto premuto (1 s) avvia e ferma le clip (vedi sotto). La durata della pressione si cambia con `export X_LAUNCHER_SHARE_HOLD_S=2` (0,4–3 s) in `~/.config/openbox/environment`, non nel `.env` (che legge solo il demone), poi nuovo login. Qualità JPEG: `X_LAUNCHER_SCREENSHOT_QUALITY` nel `.env` (1–100, predefinita 85). Senza ImageMagick lo screenshot viene archiviato in PNG. Il file `.x-launcher.json` in ogni cartella la lega all'id del gioco (cambiando il titolo si continua a usare la stessa cartella). Dopo ogni scatto compare per 3 s in alto a destra «Screenshot acquisito» con l'icona della fotocamera (da v3.2.29-dev.4; tema e lingua della Dashboard, mai il focus, non finisce negli screenshot). Font: il monospaziato di sistema (`fc-match monospace`), come i sottotitoli della Dashboard; si cambia con `X_LAUNCHER_OSD_FONT=/percorso.ttf`.

**Clip dei giochi** (da v3.2.29-dev.6, stessa sessione e stessi spazi degli screenshot): **Share tenuto premuto 1 s** avvia la registrazione della sola finestra del gioco (alla risoluzione corrente, H.264 su NVENC, audio di sistema, MP4); **Share premuto di nuovo** la ferma, oppure si ferma da sola dopo 120 s di registrazione effettiva (`X_LAUNCHER_CLIP_MAX_S`, anche questa in `~/.config/openbox/environment`). In alto a destra il pallino rosso con «Premi Share per interrompere la registrazione» compare per 3 s all'avvio e poi per 3 s ogni 30 s di registrazione (da v3.2.29-dev.9: una finestra fissa sopra il gioco causava tearing); alla fine «Registrazione conclusa» per 3 s. Cambiando spazio o aprendo l'overlay la registrazione va in pausa e riprende quando il gioco torna davanti e scongelato (la clip non contiene né la Dashboard né il gioco fermo). Le clip restano **temporanee** in `/tmp/x-launcher-<uid>/clips/` (in RAM, cancellate allo spegnimento), al massimo 3 (la quarta cancella la più vecchia); la Dashboard mostra «Clip da rivedere — <gioco>». Serve `gpu-screen-recorder`.

**Sezione Multimedia** (da v3.2.29-dev.7, quick-menu → Multimedia, oppure «Apri Multimedia» nelle notifiche): schede «Clip da rivedere» e una per gioco, con Screenshot e Clip; miniature come la libreria degli avatar. A apre il visore (immagine o video a tutto schermo): precedente/successivo, riproduci/pausa, −10 s/+10 s; per una clip temporanea **Salva** in Nativa (copia così com'è), FHD 1080p o HD 720p (riconversione con NVENC, ripiego su x264; mai a una risoluzione più alta di quella registrata) oppure **Scarta**; per un file salvato **Elimina** (con «Conferma con A»). B chiude il visore e poi la sezione. Le clip salvate vanno in `multimedia/<gioco>/Clip/`. Servono `ffmpeg` (miniature delle clip e riconversione) e ImageMagick (miniature degli screenshot); miniature in cache in `~/.cache/x-launcher/media-thumbs/`. Da v3.4.28-dev.1 il visore segue il tema della Dashboard (chiaro o scuro). Da v3.4.28-dev.3 la riga sotto il titolo mostra **data · durata (clip) · risoluzione · peso**; la risoluzione degli screenshot si legge dal file, quella delle clip con `ffprobe` una volta sola (cache in `~/.cache/x-launcher/media-dims.json`).

**Presentazioni automatiche** (introdotte nel ciclo v3.3.18, stato di v3.4.31-Mars): dagli screenshot di un gioco una clip con titolo, movimento, transizioni e musica, salvata direttamente fra le **clip salvate** del gioco (`multimedia/<gioco>/Clip/<data_ora>.mp4`; le «Clip da rivedere» restano solo per le registrazioni, al massimo 3); si guarda, si accorcia e si condivide come le altre clip.

- **Dove**: Multimedia → scheda di un gioco → Screenshot → **Crea presentazione**. A destra delle scelte l'**anteprima** della slide del titolo del template, resa sul primo screenshot della sequenza con il formato e il titolo correnti.
- **Scelte**: template; formato **16:9** (1920×1080) o **9:16** (1080×1920, reel e short: screenshot intero su fondo sfocato), 30 fps, H.264 con NVENC (ripiego su x264) e audio AAC; durata **7, 15, 30 o 45 s** per tutta la presentazione, con il piano «N screenshot · X s per slide · M esclusi»; titolo con la tastiera virtuale (predefinito il titolo del gioco); musica — del template, nessuna o un brano della cartella Musica (`xdg-user-dir MUSIC`, sottocartelle comprese) con l'**anteprima dei primi 15 s** quando il focus si ferma su un brano.
- **Sequenza**: il numero sulla miniatura è il posto della slide. All'apertura gli screenshot sono in ordine di scatto; dopo **Nessuno** la sequenza è l'ordine in cui si scelgono (il primo scelto è la slide 1); togliendone uno, quelli dopo salgono; **Tutti** torna all'ordine di scatto.
- **Tempi**: la slide del titolo (titolo e date degli screenshot) dura 1,5 s nella presentazione da 7 s e 3 s nelle altre; il resto si divide fra gli screenshot, almeno 2 s ciascuno (gli ultimi della sequenza che non stanno restano fuori, segnati con «–»); musica tagliata alla durata con dissolvenza, senza musica traccia muta.
- **Avanzamento**: Annulla (con conferma) o «In background»; al termine notifica «Presentazione pronta» e **Guarda** apre la scheda del gioco su Clip e la presentazione nel visore.
- **Template standard** in `assets/slideshow-templates/`: **classico** (dissolvenze, zoom lento, titolo centrato), **dinamico** (scorrimenti e tendine, scorrimento laterale, colori vivi, titolo in un pannello con barra blu), **cinema** (bande 2.39:1, colori caldi, dissolvenze al nero, titolo sottile).
- **Template personalizzati**: una cartella in `~/.local/share/x-launcher/slideshow-templates/<nome>/` con `template.json` e, facoltativi, un font `.ttf/.otf` e un brano. **Gestisci** (nella riga dei template) elenca tutti i template con anteprima, cartella, errori e avvisi, per **Usare**, **Duplicare** (crea `<nome>-copia`) e, per i personalizzati, **Rinominare** ed **Eliminare**. Si sceglie solo da elenchi e intervalli controllati (nessun filtro di ffmpeg dall'esterno); un template non valido non si usa. Formato completo e transizioni ammesse in `assets/slideshow-templates/GUIDA.md`.
- **Brani dei template standard** (scelti dall'utente; licenze in `assets/slideshow-templates/CREDITS.md`): classico «Walking to the Park at 3 A.M.», Purple Cat, CC-BY 4.0; dinamico «Hero Immortal», Trevor Lentz, CC-BY-SA 3.0; cinema «Roaming the Desert with Brendan Fraser», OceanKing, licenza di Pixabay. Non sono nel pacchetto: `install.sh` li cerca nella cartella Musica dell'utente (anche col nome originale, per esempio «Hero Immortal.mp3») e li copia nel progetto, e una reinstallazione non li cancella da `/opt`; senza il file il template va senza musica e lo segnala. I crediti del brano restano accanto alla clip (`.<clip>.mp4.meta.json`) e sono già nel testo proposto quando la si condivide.
- **Dal terminale**: `bash scripts/slideshow.sh` (cartelle dei giochi), `… music` (brani), `… templates` (template, errori e avvisi), `… "<cartella>" 15 9:16 dinamico "Album/brano.mp3" "Titolo"` (brano assente = quello del template, `""` = nessuno); `XL_URL=http://127.0.0.1:3001` con il server locale di una copia di sviluppo.
- **Cache e log**: anteprime dei template in `~/.cache/x-launcher/slideshow-previews/` (al massimo 200); `grep '\[SLIDESHOW\]' ~/.local/share/x-launcher/daemon.log`.

**Durata delle clip** (da v3.3.18-dev.2, nel visore di una clip, da rivedere o salvata): sopra la barra di avanzamento «Durata» con **Originale**, **90 s** e **60 s** (solo le durate più corte della clip). Scelta una durata, si tiene il tratto dall'inizio (la parte in eccesso alla fine si taglia), evidenziato sulla barra; il focus passa alla barra e **sinistra/destra spostano il tratto di 5 s** mantenendo la durata (su/giù escono dalla barra). L'anteprima riproduce solo il tratto, in ciclo; −10 s/+10 s restano dentro il tratto. **Ogni modifica è una clip nuova**: da rivedere, «Salva N s · <risoluzione>» salva il tratto e la clip temporanea resta fra quelle da rivedere; salvata, «Salva tratto di N s» crea accanto all'originale `<nome>-2.mp4`, `-3`… (l'originale non cambia). Il taglio è preciso al fotogramma: il tratto si riconverte (NVENC, ripiego su x264; audio in AAC). Con un tratto scelto «Condividi» non compare: si condivide la clip nuova. Log: `grep '\[MEDIA\]' ~/.local/share/x-launcher/daemon.log` (`Trimmed copy of…`, `… 60 s from 0:15`).

**Sfondo degli spazi dei giochi** (da v3.2.29-dev.17, sessione Openbox): dietro la finestra di un gioco negli spazi 1 e 2 il desktop mostra un'immagine del gioco a schermo intero (si vede al caricamento, coi giochi in finestra, coi popup dei launcher e alla chiusura); Dashboard e Steam restano neri. Il demone la scarica in `~/.local/share/x-launcher/covers/<id>.bg`: artwork 16:9 di IGDB (servono `IGDB_CLIENT_ID`/`IGDB_CLIENT_SECRET`), altrimenti hero di SteamGridDB ad alta risoluzione (`STEAMGRIDDB_API_KEY`); al lancio se manca e in background per i giochi installati. Esclusi giochi Steam e card Web Stream. Si disattiva con `export X_LAUNCHER_SPACE_BG=0` in `~/.config/openbox/environment` (nuovo login). Log: `grep '\[SPACE-BG\]' ~/.local/share/x-launcher/daemon.log` e `grep 'space background' ~/.local/share/x-launcher/tray.log`.

**Condivisione su YouTube** (da v3.2.29-dev.11; la finestra nella Dashboard arriva con la dev.12): si accede col **codice dal telefono**, senza digitare password sull'HTPC. Serve un client OAuth personale su Google Cloud (una volta sola):

1. [console.cloud.google.com](https://console.cloud.google.com): un progetto (va bene quello del Backup su Google Drive) → *API e servizi* → *Libreria* → abilita **YouTube Data API v3**.
2. *Schermata consenso OAuth* (*Google Auth Platform*): tipo utente **Esterno**; poi *Pubblico* → **Pubblica app** («In production»). Con l'app in «Testing» Google fa scadere l'accesso dopo **7 giorni** e va rifatto ogni settimana. Non serve la verifica di Google per un uso personale: al primo accesso Google avvisa che l'app non è verificata, si prosegue con *Avanzate* → *Vai a …*.
3. *Client* → **Crea client** → tipo **TV e dispositivi con input limitato** (non «App desktop»: solo questo tipo accetta l'accesso col codice).
4. ID client e segreto nel `.env` del demone (`~/.local/share/x-launcher/.env`), poi riavvio del demone:
   ```
   X_LAUNCHER_YOUTUBE_CLIENT_ID=…apps.googleusercontent.com
   X_LAUNCHER_YOUTUBE_CLIENT_SECRET=…
   ```

Limite di Google: con un progetto non verificato i video caricati via API restano **privati** (si rendono pubblici a mano da YouTube Studio). Permesso richiesto: «Gestire il tuo account YouTube» (`youtube`): il flusso col codice non accetta il permesso di solo caricamento. Token in `~/.local/share/x-launcher/tokens.json` (0600, cifrati). Dalla Dashboard (da v3.2.29-dev.12/13): visore di una clip → **Condividi** → YouTube → titolo e descrizione → Condividi; il caricamento continua anche chiudendo la finestra («In background») e l'esito arriva come notifica («Mostra QR del link» / «Riprova»). La descrizione di YouTube è limitata a 5000 **byte** (le lettere accentate valgono 2). Da v3.2.29-dev.14: interruttore **Filigrana** nel post («Condiviso con X-Launcher» in basso a destra, carattere Noto Sans Black Italic da `assets/fonts/`, su una copia riconvertita in `~/.cache/x-launcher/share-tmp/` e cancellata a fine invio; l'originale non cambia; serve `ffmpeg` con `drawtext`, presente nel pacchetto di Arch); i contenuti condivisi hanno il badge «Condiviso» nella galleria e nel visore (`~/.local/share/x-launcher/media-shared.json`). Prova dal terminale: `bash scripts/share-login.sh youtube` (indirizzo e codice, poi «Collegato: <canale>»), `… youtube verify`, `… youtube logout`; log con `grep '\[SHARE\]' ~/.local/share/x-launcher/daemon.log`.

**Variabili della sessione** (da v3.3.18-dev.1): `~/.config/openbox/environment` è letto da openbox-session e contiene le opzioni della sessione Shell (spazi, congelamento, overlay, clip, sfondi). L'installer copia sempre l'esempio aggiornato in `~/.config/openbox/environment.example` e crea `environment` dall'esempio solo se non esiste; le righe attive sono i valori predefiniti, quelle commentate sono opzioni facoltative. Un environment esistente non viene toccato: l'installer elenca solo le variabili nuove che non contiene. Le modifiche valgono dal login successivo. Chiavi API e `X_LAUNCHER_SCREENSHOT_QUALITY` vanno invece nel `.env` del demone.

**Copia di sviluppo**: se i symlink puntano a una cartella diversa da `/opt/x-launcher`, la sessione avvia il backend **di quella copia** sulla porta 3001 (serve `./build.sh compile`) e lascia in pace `xdash` di sistema sulla 3000; `X_LAUNCHER_LOCAL_SERVER=1` (sempre) o `=0` (mai) in `~/.config/openbox/environment` per forzarlo. Il log `~/.local/share/x-launcher/openbox-session.log` riporta la scelta fatta.

**Spazi e Steam** (da v3.2.12-Mars): i giochi occupano al massimo gli **spazi 1 e 2** (desktop 2-3 di Openbox); lo **spazio 3** (desktop 4, "Steam") è riservato a Steam Big Picture. Nella sessione Openbox la card "Steam Big Picture" e i giochi Steam della libreria aprono Steam **dentro gamescope annidato** (`gamescope -e -- steam -gamepadui`, scope `xlauncher-steam-session-<ms>`, output in `~/.local/share/x-launcher/steam-gamescope.log`); `spaces.py` riconosce la finestra di gamescope dallo scope, la mette nello spazio 3 e la congela (Steam, Big Picture e il gioco Steam insieme) quando non è lo spazio corrente. Un gioco Steam con Steam chiuso parte in due tempi: prima Big Picture, poi, a Big Picture pronta, `steam://rungameid/<id>`. Se Steam è già aperto fuori dallo spazio dedicato (avviato a mano) la Dashboard lo segnala invece di aprirne un secondo. Nel Gestore dei processi compaiono anche "Steam (spazio 3)", con chiusura ordinata, e la Dashboard, protetta (non terminabile). Opzione: `X_LAUNCHER_STEAM_PRESTART=1` in `~/.config/openbox/environment` apre Steam in background a inizio sessione e lo congela appena Big Picture è pronta (spenta di default; Steam resta in memoria per tutta la sessione). Richiede `gamescope`.

**Ritorno a X-Launcher da Big Picture**: la card "X-Launcher" (collegamento non-Steam creato da `setup-steam-shortcut.cjs`) riesegue `kiosk-launch.sh`, che riconosce il rientro e torna allo spazio 0 (prova il demone sulla 3000 e sulla 3001, poi il socket degli spazi). Nel collegamento lascia **vuote le opzioni di avvio** e nessuno strumento di compatibilità: Steam riscrive le opzioni mettendole davanti al comando e lo script non parte. Ogni esecuzione finisce in `~/.local/share/x-launcher/kiosk-reentry.log`. In alternativa, col controller: Select + L1 + R1 o l'overlay.

**Giochi Steam col runtime `steamrt64`** (da v3.2.28-Mars): le versioni recenti del client Steam avviano il gioco (reaper ed eseguibile) in uno scope systemd proprio, `app-steam-app<AppId>-<pid>.scope`, fuori dalla sessione `xlauncher-steam-session-*`. `spaces.py` lo riconosce dal processo padre (che sta nella sessione Steam) e lo congela insieme allo spazio 3; la copertina nell'overlay viene dall'AppID nel nome dello scope. Il tempo di gioco dei giochi Steam viene da Steam stesso (`userdata/<account>/config/localconfig.vdf`, aggiornato alla chiusura del gioco; la Web API, se configurata, resta come seconda fonte).

**Chiudere uno spazio dall'overlay** (da v3.2.28-Mars): ogni riquadro tranne la Dashboard ha un pulsante rosso con la X. Giù dal riquadro selezionato, A arma la conferma (rossa, scade da sola), A di nuovo chiude: la richiesta passa dal demone come dal Gestore dei processi (scongelamento, chiusura ordinata di Steam nello spazio 3). Chiuso lo spazio da cui si era aperto l'overlay, si torna alla Dashboard.

**Amazon Luna** (da v3.2.28-Mars): card fissa del plugin Amazon Games, sempre la prima in quella libreria e presente anche senza nile. Si lancia come un gioco: un secondo Chromium (`--app`, schermo intero) con un profilo tutto suo in `~/.local/share/x-launcher/web-profiles/amazon-luna/` (login Amazon conservato lì, mai condiviso con la Dashboard), nello scope `xlauncher-game-amazon-luna-<ts>`: spazio 1/2, congelamento, tempo di gioco, cronologia del tray e limite di 2 giochi valgono come per gli altri. Dopo un congelamento lungo lo stream di Luna cade e torna alla home di Luna (comportamento noto). Indirizzo modificabile dalle opzioni della card («Indirizzo del servizio»); browser con `X_LAUNCHER_WEB_BROWSER` (vedi sezione 5). Copertina e hero: da SteamGridDB (solo con nome esatto «Amazon Luna» o col titolo per lo scraping) oppure, con la precedenza, da file propri in `~/.local/share/x-launcher/web-art/amazon-luna/` — `cover.png` (poster verticale) e `hero.png` (banner), anche `.jpg`/`.jpeg`/`.webp`; applicati alla sync successiva o salvando il titolo per lo scraping.

Integrazione Steam opzionale (aggiunge X-Launcher come Non-Steam Game, con artwork dedicata — richiede Steam già autenticato almeno una volta):
```bash
node /opt/x-launcher/scripts/setup-steam-shortcut.cjs
```

---

### 4.2 Temi e font (da v3.2.0-Mars)

**Temi.** I temi della Dashboard sono file indipendenti nella cartella `themes/` (radice del progetto, copiata in `/opt/x-launcher/themes/` da `install.sh`): `dark.json` e `light.json`. Ogni file contiene i colori con nome della Dashboard (`colors`) e la tavolozza dell'overlay degli spazi (`overlay`, colori `#rrggbb`). Il tema scelto dal quick-menu si salva in `app.conf` (`theme=dark` o `theme=light`); l'overlay degli spazi lo rilegge a ogni apertura, insieme alla lingua, quindi Dashboard e overlay hanno sempre lo stesso aspetto e la stessa lingua. Il supporto a temi aggiuntivi è predisposto nel codice ma non è ancora esposto: il quick-menu alterna solo Scuro e Chiaro. Chi modifica i colori può verificare i file con `python3 scripts/check-themes.py` (esce con errore se un colore usato dal frontend manca in un tema).

**Font.** Dashboard e overlay usano lo stesso font, **Noto Sans**, dai file in `assets/fonts/` (nove file: `NotoSans-Regular`, `-Italic`, `-Medium`, `-MediumItalic`, `-Bold`, `-BoldItalic`, `-Black`, `-BlackItalic`, `-LightItalic`, tutti `.ttf`, più la licenza `OFL.txt`). La cartella non è nel pacchetto sorgente: `setup-linux.sh` copia i file mancanti dai font Noto installati nel sistema (pacchetto `noto-fonts` su Arch, `fonts-noto-core` su Debian/Ubuntu, `google-noto-sans-fonts` su Fedora); in alternativa si copiano a mano con gli stessi nomi. `install.sh` controlla che ci siano e avvisa se ne manca qualcuno (non blocca l'installazione). Senza i file la Dashboard ricade sui font di sistema e l'overlay su DejaVu Sans: funziona tutto, cambia solo l'aspetto del testo.

## 5. Variabili d'ambiente (`.env`)

Il file vive in `~/.local/share/x-launcher/.env` — **non** nella cartella del progetto: così è sempre nello stesso posto qualunque sia il modo in cui avvii il daemon (`npm run dev`, `./kiosk-launch.sh`, o il servizio systemd `xdash.service`), sopravvive agli aggiornamenti del progetto, e con un'installazione di sistema (`/opt`) non richiede sudo per essere modificato. `.env.example` resta invece nel repository, solo come template da copiare.

Tutte le variabili sono opzionali — X-Launcher funziona anche senza `.env`, con funzionalità ridotte dove manca una chiave.

| Variabile | Descrizione |
|---|---|
| `STEAM_API_KEY` | Steam Web API key, per il tempo di gioco ufficiale Steam. Ottienila su https://steamcommunity.com/dev/apikey |
| `STEAM_ID` | Il tuo SteamID64 — rilevato automaticamente se vuoto |
| `ROMS_PATH` | Cartella ROM per Classic Console (default `~/Roms/`) — struttura attesa: `~/Roms/SNES/`, `~/Roms/N64/`, `~/Roms/PSX/`, `~/Roms/SATURN/`, `~/Roms/DREAMCAST/`, `~/Roms/PS2/`, ecc. Per i sistemi a cartuccia, file `.zip`; per i sistemi CD/DVD, anche `.7z`, o una cartella già estratta con dentro `.cue`/`.bin`/`.gdi`/`.chd`/`.iso` |
| `STEAMGRIDDB_API_KEY` | Cover art per GOG/Epic/Classic Console. Chiave su https://www.steamgriddb.com/profile/preferences/api |
| `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` | Rating, generi, descrizione, data di uscita. Registra un'app su https://dev.twitch.tv/console |
| `X_LAUNCHER_YOUTUBE_CLIENT_ID` / `X_LAUNCHER_YOUTUBE_CLIENT_SECRET` | (da v3.3.17-Mars) Client OAuth personale «TV e dispositivi con input limitato» per la condivisione su YouTube dalla sezione Multimedia (guida in §4.1, «Condivisione su YouTube») |
| `X_LAUNCHER_SCREENSHOT_QUALITY` | (da v3.3.17-Mars) Qualità JPEG degli screenshot dei giochi, 1–100 (default 85) |
| `X_LAUNCHER_WEB_BROWSER` | (da v3.2.28-Mars) Browser per le card in streaming (Amazon Luna). Vuoto = il primo trovato fra `chromium`, `google-chrome-stable`, `google-chrome` |
| `X_LAUNCHER_LUNA_URL` | (da v3.2.28-Mars) Pagina di Luna usata alla prima comparsa della card (default `https://luna.amazon.it/?g=s`); poi si cambia dalla card |
| `X_LAUNCHER_BIND` | (da v3.0.2-dev.2) Indirizzo su cui il demone ascolta. Default `127.0.0.1`: raggiungibile solo da questo computer. Per usare la Dashboard da un altro dispositivo della rete metti `0.0.0.0` (o l'IP della LAN): da un altro dispositivo servirà anche il token (vedi «Accesso e token» qui sotto); all'avvio scrive un avviso nel log. |
| `X_LAUNCHER_ALLOWED_HOSTS` | (da v3.0.2-dev.2) Nomi host aggiuntivi accettati nell'header `Host`, separati da virgola (es. `htpc.local,192.168.1.50`). Di default sono ammessi solo `localhost`, `127.0.0.1` e `::1`. Serve insieme a `X_LAUNCHER_BIND` per l'accesso da LAN: richieste con altri `Host` ricevono 403. |
| `X_LAUNCHER_AUTH` | (da v3.0.2-dev.3) `off` spegne l'autenticazione con token: solo per diagnosi (il demone torna aperto a qualunque processo che raggiunga la porta; scrive un avviso nel log). Default: attiva. |

---

---

### Accesso e token (da v3.0.2-dev.3)

Le rotte `/api` e `/avatars` del demone richiedono un token segreto, così nessun altro programma o utente può farsi avviare giochi o leggere la libreria.

- Il token è nel file `~/.local/share/x-launcher/api-token` (permessi `0600`), creato dal demone al primo avvio. Non cambia finché non cancelli il file: se lo cancelli, al riavvio ne nasce uno nuovo.
- **Non devi fare nulla** per `kiosk-launch.sh`, `gamescope-session.sh`, `xlaunch-handler.sh`, `test-game.sh`, `tray.py`: leggono il file da soli. Il browser lanciato dagli script riceve un codice monouso (60 secondi) e tiene un cookie di sessione.
- **Dopo l'aggiornamento** riavvia tutto: demone, tray (`pkill -f tray.py`) e la finestra della Dashboard. Una Dashboard rimasta aperta dalla versione precedente, o un tray vecchio, riceveranno errore 401 finché non vengono riavviati.
- **Browser aperto a mano** (Chromium/Firefox normale, o un altro dispositivo della rete con `X_LAUNCHER_BIND`): senza cookie vedrai una pagina «Accesso richiesto». Leggi il token con `cat ~/.local/share/x-launcher/api-token` e apri una volta sola `http://<indirizzo>:3000/?xl_token=<token>`: il browser ricorda l'accesso e ripulisce l'indirizzo.
- **Script tuoi:** `curl -H "X-XLauncher-Token: $(cat ~/.local/share/x-launcher/api-token)" http://localhost:3000/api/...`. Solo `GET /api/status` resta libero (serve a sapere se il demone è acceso).
- Il token non va condiviso né committato; il `.gitignore` non lo riguarda perché sta fuori dal progetto.

### Permessi e Cloud Backup (da v3.0.2-dev.4)

- All'avvio il demone porta `~/.local/share/x-launcher` a `0700` e il database, `.env`, `tokens.json` e `api-token` a `0600`: sono leggibili solo dal tuo utente.
- Il Cloud Backup salva e ripristina del `.env` solo le chiavi `STEAM_API_KEY`, `STEAM_ID`, `ROMS_PATH`, `STEAMGRIDDB_API_KEY`, `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`; il ripristino le unisce al `.env` locale e non tocca le altre righe (`X_LAUNCHER_*` ecc.).
- Nei profili di compatibilità ripristinati, variabili come `LD_PRELOAD`, `PATH`, `NODE_OPTIONS` vengono scartate (riaggiungile a mano dalla card del gioco se servono).
- Il bundle su Drive non è cifrato: contiene le chiavi API. Proteggi l'account Google con la verifica in due passaggi.

---

### Opzioni di X-Launcher per singolo gioco (negli argomenti di lancio)

Si scrivono nel campo **argomenti di lancio** della card del gioco (non nel percorso dell'eseguibile), anche insieme agli argomenti del gioco. X-Launcher le toglie prima di avviare il gioco, che non le riceve.

| Opzione | Effetto |
|---|---|
| `--no-splash` | (da v3.0.2-dev.1) il gioco parte senza splash di lancio e senza rilevamento della finestra né timeout di sicurezza di 10 minuti. Utile con i launcher condivisi (Ubisoft Connect, EA app) quando la splash non riconosce la finestra del gioco e resta aperta. Perdi la barra di avanzamento e l'annullamento dalla splash; un gioco bloccato all'avvio si chiude dal Process Manager. Esempio: `--no-splash -windowed`. |
| `--keep-maximized` | (da v3.2.29-dev.2) solo nella sessione Openbox con gli spazi: se la finestra del gioco si riduce a icona mentre il suo spazio è quello corrente, il gestore degli spazi la riporta in primo piano a schermo intero dopo circa mezzo secondo (al massimo 3 volte in 10 s, poi pausa di 60 s). Per i giochi che si iconificano da soli perdendo il focus, es. Dead Space 2 con EA app. Il gioco non riceve l'opzione. Esempio: `origin2://game/launch?offerIds=<id>&autoDownload=1 --no-splash --keep-maximized`. |

## 6. Log

```bash
tail -f ~/.local/share/x-launcher/daemon.log     # demone Node, in tempo reale
tail -f ~/.local/share/x-launcher/tray.log       # icona tray Python
```

Per condividere un log a supporto di una segnalazione:
```bash
cat ~/.local/share/x-launcher/daemon.log
```

---

## 7. Dati persistiti

```
~/.local/share/x-launcher/
  ├── .env                    # variabili d'ambiente (vedi sezione 5)
  ├── x-launcher.db          # database SQLite (libreria, config di gioco, tempo di gioco,
  │                          #   credenziali provider AI Advisor, ecc.)
  ├── tokens.json             # token OAuth (permessi 600)
  ├── app.conf                # preferenze persistite (display mode, lingua, tema, ecc.)
  ├── daemon.log              # log del demone Node
  ├── tray.log                # log dell'icona tray
  ├── game-logs/               # stdout/stderr dell'ultimo lancio per gioco (diagnosi avvio)
  ├── firefox-profile/        # profilo Firefox dedicato (solo se usi Firefox)
  ├── covers/                 # copertine in cache per l'overlay degli spazi e sfondi degli spazi (<id>.bg)
  ├── multimedia/             # screenshot e clip salvati, una cartella per gioco (Screenshot/, Clip/)
  ├── media-shared.json       # contenuti già condivisi (badge «Condiviso»)
  │                           # (in multimedia/<gioco>/Clip/: .<clip>.mp4.meta.json, crediti del brano delle presentazioni salvate)
  ├── slideshow-templates/    # template personalizzati delle presentazioni, una cartella per template (template.json, font, brano)
  ├── window-rules.json       # giochi con --keep-maximized
  ├── web-profiles/           # profili Chromium delle card in streaming (es. amazon-luna/, login conservato)
  ├── web-art/                # copertine scelte da te per le card in streaming (es. amazon-luna/cover.png)
  └── avatars/                # immagini avatar caricate dall'utente
```

Questi file sopravvivono agli aggiornamenti del pacchetto e non vengono mai toccati da `install.sh --uninstall`.
