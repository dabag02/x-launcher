<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

<p align="center"><a href="#italiano">Italiano</a> · <a href="#english">English</a></p>
<p align="center">🌐 <a href="https://dabag02.github.io/x-launcher/index.html">Pagina web</a> · <a href="https://dabag02.github.io/x-launcher/en.html">Web page</a></p>

<a id="italiano"></a>
<h2>🎮 X-Launcher — Tutti i tuoi giochi. Un solo divano.</h2>
<p><strong>X-Launcher</strong> trasforma il tuo PC Linux da salotto in una vera console: raccoglie i giochi di tutti i tuoi store in un'unica libreria, li lanci con il controller e non devi più aprire cinque programmi diversi per giocare.</p>
<p><em>Versione stabile: <a href="https://github.com/dabag02/x-launcher/releases/tag/v4.0.41-Jupiter">v4.0.41-Jupiter</a> · 22 novembre 2026 · <a href="https://github.com/dabag02/x-launcher/releases/tag/v4.0.41-Jupiter">Scarica il pacchetto</a></em></p>
<h3>Cosa sa fare, in parole semplici</h3>
<ul>
<li><strong>Una libreria sola per tutto</strong> — Steam, GOG, Epic, EA App, Ubisoft Connect, Amazon Games, Amazon Luna, console classiche e altri launcher nella stessa schermata.</li>
<li><strong>Fatto per il controller</strong> — interfaccia in stile Big Picture, navigabile interamente con il gamepad, con tastiera virtuale. Interfaccia in italiano e inglese.</li>
<li><strong>Parte in un lampo, anche su HDD</strong> — precaricamento intelligente che impara da ogni gioco: dal lancio al menu in ~22 secondi, contro i 110–120 a freddo (misurato con Death Stranding e Bioshock 2).</li>
<li><strong>Metti in pausa, non chiudere</strong> — i giochi vengono congelati in spazi separati e riprendono da dove eri.</li>
<li><strong>I tuoi ricordi di gioco</strong> — screenshot e clip raccolti in Multimedia, con presentazioni automatiche e condivisione su YouTube.</li>
<li><strong>AI Advisor (funzione sperimentale)</strong> — assistente per la risoluzione dei problemi: aiuta a diagnosticare perché un gioco non parte o non funziona come dovrebbe. Funziona con Ollama, Claude, Gemini o servizi compatibili OpenAI.</li>
<li><strong>Download e compatibilità senza pensieri</strong> — Wine/Proton, download e processi gestiti in un unico posto, dal controller.</li>
<li><strong>Al sicuro</strong> — accesso con token, cifratura AES-256-GCM e backup cifrato su Google Drive.</li>
<li><strong>Come una console</strong> — avvio diretto in X-Launcher con sessione gamescope o sessione Shell su Openbox.</li>
</ul>
<h3>Da sapere</h3>
<ul>
<li>Grazie all'architettura a plugin non è difficile integrare altri launcher: Battle.net e Rockstar Launcher potrebbero arrivare nel prossimo futuro.</li>
<li>L'autenticazione a GOG, Epic e Amazon avviene dal terminale, perché un frontend grafico non è ancora disponibile.</li>
<li>Alcune funzioni richiedono servizi esterni: per lo scraping di informazioni e copertine dei giochi installati, il backup su Google Drive e l'uso di AI proprietarie devi registrarti ai rispettivi servizi di terzi e ottenere i token di autenticazione per usare le loro API.</li>
<li>Il precaricamento impara dai giochi lanciati dalla Dashboard.</li>
<li>Richiede Linux.</li>
<li>X-Launcher è un progetto open source: chiunque può intervenire per modificarlo o migliorarlo, aggiungendo funzioni, plugin, nuovi temi o traduzioni in altre lingue.</li>
</ul>

---

<a id="english"></a>
<h2>🎮 X-Launcher — All your games. One big screen.</h2>
<p><strong>X-Launcher</strong> turns your Linux living-room PC into a proper console: it gathers the games from all your stores into a single library, you launch them with the controller, and you no longer have to open five different programs to find the game you want.</p>
<p><em>Stable release: <a href="https://github.com/dabag02/x-launcher/releases/tag/v4.0.41-Jupiter">v4.0.41-Jupiter</a> · 22 November 2026 · <a href="https://github.com/dabag02/x-launcher/releases/tag/v4.0.41-Jupiter">Download the package</a></em></p>
<h3>What it does, in plain English</h3>
<ul>
<li><strong>One library for everything</strong> — Steam, GOG, Epic, EA App, Ubisoft Connect, Amazon Games, Amazon Luna, classic consoles and other launchers, all in the same screen.</li>
<li><strong>Built for the controller</strong> — Big Picture-style interface, fully navigable with a gamepad, with a virtual keyboard when you need to type. Interface in English and Italian.</li>
<li><strong>Launches in a flash, even on an HDD</strong> — smart pre-loading that learns from each game: from launch to the main menu in ~22 seconds, versus 110–120 seconds cold (measured with Death Stranding and BioShock 2).</li>
<li><strong>Pause it, don’t close it</strong> — games are frozen in separate spaces and resume right where you left them.</li>
<li><strong>Your gaming memories, sorted</strong> — screenshots and clips gathered in the Multimedia space, with automatic presentations and sharing to YouTube.</li>
<li><strong>AI Advisor (experimental)</strong> — a troubleshooting assistant: it helps diagnose why a game won’t start or isn’t working as it should. Works with Ollama, Claude, Gemini or OpenAI-compatible services.</li>
<li><strong>Downloads and compatibility, handled</strong> — Wine/Proton, downloads and processes managed in one place, from the controller.</li>
<li><strong>Safe and sound</strong> — token-based access, AES-256-GCM encryption and encrypted backup to Google Drive.</li>
<li><strong>Like a console</strong> — boot straight into X-Launcher with a Gamescope session or the “Shell” session on Openbox.</li>
</ul>
<h3>Good to know</h3>
<ul>
<li>Thanks to the plugin architecture, integrating other launchers isn't hard: Battle.net and Rockstar Launcher could arrive in the near future.</li>
<li>Signing in to GOG, Epic and Amazon happens in the terminal, because a graphical frontend isn't available yet.</li>
<li>Some features need external services: for scraping information and cover art for your installed games, Google Drive backups and proprietary AI services, you’ll need to register with the respective third-party services and get authentication tokens to use their APIs.</li>
<li>Pre-loading learns from games launched from the Dashboard.</li>
<li>Requires Linux.</li>
<li>X-Launcher is an open-source project: anyone can step in to modify or improve it, adding features, plugins, new themes or translations into other languages.</li>
</ul>

---

## Dipendenze

> `./setup-linux.sh` rileva Arch/derivate (`pacman`), Debian/Ubuntu/derivate (`apt`) e Fedora/RHEL/derivate (`dnf`): installa le dipendenze **fondamentali** con il nome pacchetto giusto per la tua distro, previa conferma, e si limita a **segnalare** quelle raccomandate/opzionali. Arch è verificato su hardware reale; i nomi pacchetto Debian/Fedora sono verificati sulla documentazione ufficiale ma non ancora testati su macchine reali. Dettagli e comandi manuali in [`INSTALL.md`](INSTALL.md).

### Fondamentali

Senza queste le funzioni principali non partono.

- **Node.js LTS + npm** e strumenti di compilazione (`base-devel` / `build-essential` / `gcc-c++` + `make`) — Dashboard e modulo nativo `better-sqlite3`; le dipendenze npm (React, Express, ecc.) si installano con `npm install`
- **Python 3 + pip** — demoni, tray e strumenti ausiliari
- **Chromium o Firefox** (almeno uno) — finestra della Dashboard in modalità kiosk
- **Wine + winetricks** — giochi Windows e dipendenze redistribuibili
- **RetroArch, ScummVM, DOSBox Staging** — giochi classici, punta-e-clicca e DOS
- **lgogdownloader, legendary** — libreria e download GOG ed Epic Games (`legendary-gl`, installato via pip)
- **unzip, p7zip (7z), git, pciutils** — estrazione archivi, aggiornamenti e rilevamento GPU (`lspci`)
- **gpu-screen-recorder, ffmpeg, ImageMagick, xdg-user-dirs** — screenshot, clip, presentazioni e sezione Multimedia
  - Su Debian/Fedora `gpu-screen-recorder` non ha un pacchetto ufficiale: va compilato dai sorgenti; senza, niente clip (gli screenshot usano ImageMagick). Su Fedora `ffmpeg` è `ffmpeg-free`; per NVENC serve RPM Fusion.
- **wmctrl, xprop** — gestione della finestra della Dashboard in modalità kiosk

### Raccomandate

Funzioni importanti ma non indispensabili per partire; `setup-linux.sh` le segnala soltanto, senza installarle.

- **Steam** — libreria Steam e runner Proton ufficiali
- **ProtonUp** (`protonup-ng` o ProtonUp-Qt) — build GE-Proton
- **Lutris** — giochi con EasyAntiCheat / BattlEye
- **MangoHud, GameMode** — overlay prestazioni e ottimizzazioni di gioco
- **umu-launcher** (`umu-run`) — Compatibility Layer nel container Steam Linux Runtime
- **Zenity o Kdialog** — selezione file per gli installer dei launcher terzi condivisi
- **nile** — Amazon Games
- **Ollama** — AI Advisor (funzione sperimentale) in locale; i servizi AI cloud richiedono solo una chiave API
- **Openbox, xdotool, xrandr** — raccomandati per usare la Dashboard in modalità Shell, con spazi separati (insieme a `wmctrl`, già tra le fondamentali)

### Opzionali

Solo per sessioni o funzioni specifiche.

- **gamescope** — sessione dedicata senza desktop (attualmente incompleta e non consigliata)
- **unclutter-xfixes** — nascondere subito il cursore del mouse
- **Font Noto Sans** (`noto-fonts` / `fonts-noto-core` / `google-noto-sans-fonts`) — altrimenti Dashboard e overlay usano i font di sistema
- **Driver NVIDIA proprietario** — solo con GPU NVIDIA, per `nvidia-smi`

FSR non richiede alcuna installazione separata: è una capacità di Wine >= 7.x.

### Installazione e avvio

```bash
./setup-linux.sh
./build.sh compile
sudo ./install.sh
```

`./setup-linux.sh` prepara il sistema, `./build.sh compile` compila la dashboard e `sudo ./install.sh` la installa sul sistema (è richiesta la password di amministratore). Poi accedi agli store (per il momento solo da terminale) e sincronizza le tue librerie di giochi. Dettagli in [`INSTALL.md`](INSTALL.md).

---

## Dependencies

> `./setup-linux.sh` detects Arch-based (`pacman`), Debian/Ubuntu-based (`apt`) and Fedora/RHEL-based (`dnf`) systems: it installs the **core** dependencies with the right package name for your distro, after confirmation, and only **reports** the recommended/optional ones. Arch is verified on real hardware; Debian/Fedora package names are verified against official documentation but not yet tested on real machines. Details and manual commands are in [`INSTALL.en.md`](INSTALL.en.md).

### Core

Without these, the main features will not start.

- **Node.js LTS + npm** and build tools (`base-devel` / `build-essential` / `gcc-c++` + `make`) — Dashboard and the native `better-sqlite3` module; npm dependencies (React, Express, etc.) are installed with `npm install`
- **Python 3 + pip** — daemons, tray and helper tools
- **Chromium or Firefox** (at least one) — Dashboard window in kiosk mode
- **Wine + winetricks** — Windows games and redistributable dependencies
- **RetroArch, ScummVM, DOSBox Staging** — classic, point-and-click and DOS games
- **lgogdownloader, legendary** — GOG and Epic Games libraries and downloads (`legendary-gl`, installed via pip)
- **unzip, p7zip (7z), git, pciutils** — archive extraction, updates and GPU detection (`lspci`)
- **gpu-screen-recorder, ffmpeg, ImageMagick, xdg-user-dirs** — screenshots, clips, presentations and the Multimedia section
  - On Debian/Fedora, `gpu-screen-recorder` has no official package: build it from source; without it, no clips (screenshots use ImageMagick). On Fedora, `ffmpeg` is `ffmpeg-free`; NVENC requires RPM Fusion.
- **wmctrl, xprop** — Dashboard window management in kiosk mode

### Recommended

Important features that are not required to get started; `setup-linux.sh` only reports them and does not install them.

- **Steam** — Steam library and official Proton runners
- **ProtonUp** (`protonup-ng` or ProtonUp-Qt) — GE-Proton builds
- **Lutris** — games with EasyAntiCheat / BattlEye
- **MangoHud, GameMode** — performance overlay and gaming optimisations
- **umu-launcher** (`umu-run`) — Compatibility Layer in the Steam Linux Runtime container
- **Zenity or Kdialog** — file picker for shared third-party launcher installers
- **nile** — Amazon Games
- **Ollama** — AI Advisor (experimental feature) locally; cloud AI services only need an API key
- **Openbox, xdotool, xrandr** — recommended for using the Dashboard in Shell mode, with separate spaces (together with `wmctrl`, already listed under core dependencies)

### Optional

Only for specific sessions or features.

- **gamescope** — dedicated session with no desktop underneath (currently incomplete and not recommended)
- **unclutter-xfixes** — hide the mouse cursor straight away
- **Noto Sans fonts** (`noto-fonts` / `fonts-noto-core` / `google-noto-sans-fonts`) — otherwise the Dashboard and overlay use system fonts
- **Proprietary NVIDIA driver** — NVIDIA GPUs only, for `nvidia-smi`

FSR needs no separate installation: it is a capability of Wine >= 7.x.

### Install and run

```bash
./setup-linux.sh
./build.sh compile
sudo ./install.sh
```

`./setup-linux.sh` prepares your system, `./build.sh compile` builds the dashboard and `sudo ./install.sh` installs it on your system (administrator password required). Then sign in to your stores (from the terminal only, for now) and sync your game libraries. Details in [`INSTALL.en.md`](INSTALL.en.md).
