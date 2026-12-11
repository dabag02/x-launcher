# X-Launcher — Installation

> ⚠️ Never reuse `node_modules` or `dist` from previous versions.
> Always extract/clone into a new folder and follow this procedure from the beginning.

---

## 1. Required dependencies

X-Launcher is a Node.js daemon + a browser window + a Python tray icon, which relies on several system tools. Some are needed only to **build**, others are needed at **runtime** for specific features (a store, a type of game, a desktop environment).

> **Note on the distribution**: since `v1.5.0-Venus`, `setup-linux.sh` automatically detects Arch/derivatives (`pacman`), Debian/Ubuntu/derivatives (`apt`) and Fedora/RHEL/derivatives (`dnf`), installing the core dependencies with the right package name for each family. **Verification status honestly stated**: Arch is verified on real hardware throughout this project's development session; the package names for Debian/Fedora are verified against each distro's official documentation (not guessed) but not yet tested on a real machine — if something does not work there, report it with the exact error. The manual commands below remain in `pacman` syntax for Arch; for the other two families use `setup-linux.sh` or consult the package mapping at the beginning of the script itself.

### To build (mandatory)

```bash
sudo pacman -S nodejs-lts-jod npm base-devel python
```

- **Node.js v22 LTS** and **npm**
- **base-devel** (gcc/make) — needed to build `better-sqlite3`, a native module
- **python3** — used both by the build (environment check/creation) and by the tray at runtime

### For the system tray icon (handled automatically by `build.sh`)

No manual action required: `build.sh` creates a dedicated Python virtualenv (`.venv-tray/`) on its own and installs `pystray`, `pillow`, `python-xlib` into it. All that is needed is for `python3 -m venv` to work on the system (the `python` package above is sufficient on Arch; on Debian/Ubuntu `python3-venv` may also be needed).

### For window management (kiosk mode, all desktop environments)

```bash
sudo pacman -S wmctrl xorg-xprop
```

- **wmctrl** — hide/show/maximize the Dashboard window during gameplay (EWMH protocol, works on any compliant window manager: xfwm4, Mutter, KWin, Marco)
- **xprop** (package `xorg-xprop` on Arch, `x11-utils` on Debian/Ubuntu, `xorg-x11-utils` on Fedora) — removal of the window decoration via `_MOTIF_WM_HINTS`, the cross-desktop mechanism used when the XFCE-specific trick is not available

### Only on XFCE (optional, improves appearance but is not essential)

`xfconf-query` is already part of a standard XFCE installation — no additional package to install. On MATE/GNOME/Plasma these commands are automatically skipped (desktop detection via `$XDG_CURRENT_DESKTOP`), without errors.

### Hidden mouse cursor (optional)

```bash
sudo pacman -S unclutter-xfixes
```

Without this package, the cursor is still hidden but only after the window's first focus (client-side JavaScript fallback).

### Browser (at least one of the two)

```bash
sudo pacman -S chromium
# or
sudo pacman -S firefox
```

Both supported and tested equivalently (full-screen window without decoration, no address bar). Runtime choice: `./kiosk-launch.sh firefox` or `./build.sh start firefox` to force Firefox, otherwise Chromium has default priority if both are installed.

### Game stores and libraries — CORE for anyone who uses that store

| Store | Package/tool | Notes |
|---|---|---|
| Steam | `steam` | Library reading via local manifest files + Steam Web API (optional, for official playtime) |
| GOG | [`lgogdownloader`](https://github.com/Sude-/lgogdownloader) | Arch: AUR. Debian/Ubuntu: official package. **Fedora: direct official package** (`sudo dnf install lgogdownloader`, verified — no COPR needed). Library scraping, download, expected installation size |
| Epic Games | [`legendary`](https://github.com/derrod/legendary) | `pip install --user legendary-gl` works on any distro (via `setup-linux.sh` or manually) — more reliable than the system package, which not all distros have |
| Amazon Games — **RECOMMENDED** | [`nile`](https://github.com/imLinguin/nile) | No clean package on any distro, not even PyPI (the name "nile" on PyPI is an unrelated Python project, do not install it). Cross-distro route: `pip install --user git+https://github.com/imLinguin/nile.git`. On Arch, the AUR `nile-git` is the native alternative |
| Classic Console (ROM) | [`RetroArch`](https://www.retroarch.com/) + required libretro cores, [`ScummVM`](https://www.scummvm.org/) (point-and-click games), [`DOSBox Staging`](https://dosbox-staging.github.io/) (DOS games) | No account required — reads directly from `~/Roms/` (configurable path, see `.env`). CD/DVD systems (PSX, Saturn, Dreamcast, PS2) supported as `.zip`/`.7z` (requires `unzip` and `p7zip`, persistent automatic extraction on first launch) or as an already-extracted folder, with any combination of `.cue`/`.bin`/`.gdi`/`.chd`/`.iso`. Multi-disc titles automatically recognised (tag `(Disc N)`/`(CD N)` in the name) and merged into a generated `.m3u` for disc swapping from RetroArch |

### Windows compatibility (Wine/Proton) — CORE

```bash
sudo pacman -S wine winetricks
```

**`winetricks` is not optional**: without it, the overlay's "Wine Dependencies" widget cannot install any of the redistributable dependencies (vcrun, dxvk, corefonts, d3dcompiler, dotnet...) — Wine alone is not enough to start many games. Since v4.0.41-Jupiter, verification of the profile verbs is not repeated on every launch: after a successful full verification, the Dashboard writes the `.xlauncher-verbs.json` fingerprint into the prefix (profile verbs, Proton runner and build, size and date of `winetricks.log`) and as long as nothing changes it skips it; verbs installed manually are read directly from `<prefix>/winetricks.log`. To force full verification on the next launch, simply delete `.xlauncher-verbs.json` from the prefix. Proton, on the other hand, is automatically detected if already installed via Steam, or via GE-Proton — see below.

### Proton-GE build management — RECOMMENDED

```bash
pip install --user protonup-ng
# or ProtonUp-Qt from Flathub (graphical interface)
```

Alternative if not available: Steam itself, when installed, also serves as a source for the "official" (non-GE) Proton runners, in addition to its own role as a store.

### EasyAntiCheat / BattlEye — RECOMMENDED (only if you play games with these anti-cheats)

```bash
sudo pacman -S lutris   # Debian/Ubuntu/Fedora: see lutris.net for the dedicated repository
```

### Performance overlay — RECOMMENDED

```bash
sudo pacman -S mangohud gamemode
```

**FSR requires no separate installation**: it is a capability of the installed Wine version (>= 7.x, verified in the code), not a package in its own right.

### AI Advisor (experimental troubleshooting assistant) — RECOMMENDED

```bash
curl -fsSL -o /tmp/ollama-install.sh https://ollama.com/install.sh
less /tmp/ollama-install.sh      # read it before running it
sh /tmp/ollama-install.sh
```

The cloud AI tabs (Gemini/ChatGPT/DeepSeek/Claude) require nothing to be installed, only an API key entered from the interface.

### Hardware detection (Hardware Info tab) — CORE

```bash
sudo pacman -S pciutils
```

Needed for `lspci`, used to identify the GPU. If the GPU is NVIDIA, the proprietary NVIDIA driver is also needed (for `nvidia-smi`, checked first if present).

### Only for the dedicated session (Gamescope) — currently incomplete

```bash
sudo pacman -S gamescope
```

The "dedicated session without a desktop underneath" mode is **currently incomplete and not recommended** — the intended and tested use is installation within an existing desktop environment (XFCE/MATE/GNOME/Plasma).

---

### Only for the Openbox "Shell" session — RECOMMENDED for the Dashboard in Shell mode

The standalone **Xorg + Openbox** session (Dashboard and games in separate spaces, see §4.1) requires, in addition to the above:

| Tool | Arch | Debian/Ubuntu |
|---|---|---|
| Window manager | `openbox` | `openbox` |
| Command-line window management | `wmctrl`, `xdotool` | `wmctrl`, `xdotool` |
| Monitor layout | `xorg-xrandr` | `x11-xserver-utils` |

The spaces manager uses the `.venv-tray` venv created by `./build.sh compile` (`python-xlib` included) and reads the controller from `/dev/input/event*` (accessible to the graphical session user, without special permissions).

### Screenshots, clips and Multimedia — CORE (since v3.3.17-Mars; slideshows since v3.4.27-Mars)

Game screenshots and clips (Openbox session), the Dashboard's Multimedia section (thumbnails, saving in FHD/HD, clip duration, automatic screenshot slideshows), sharing on YouTube with the watermark and the overlay graphics require:

| Tool | What it is for | Arch | Debian/Ubuntu |
|---|---|---|---|
| `gpu-screen-recorder` | game window capture (screenshots) and H.264 clips on NVENC | `gpu-screen-recorder` (extra repository) | no official package: from source, https://git.dec05eba.com/gpu-screen-recorder |
| `ffmpeg` / `ffprobe` | clip thumbnails, saving in FHD/HD, clip trimming, slideshows (`xfade`, `zoompan`, `drawtext`, `gblur` filters), watermark | `ffmpeg` | `ffmpeg` |
| ImageMagick (`magick`, or `convert`/`import` in version 6) | conversion of screenshots to JPEG, thumbnails, fallback screenshots without gpu-screen-recorder | `imagemagick` | `imagemagick` |
| `xdg-user-dir` (recommended) | user's Music folder for slideshows (also «Musica» in Italian); without it, `~/.config/user-dirs.dirs`, `~/Musica`, `~/Music` | `xdg-user-dirs` | `xdg-user-dirs` |

```bash
sudo pacman -S gpu-screen-recorder ffmpeg imagemagick xdg-user-dirs
```

`setup-linux.sh` installs them with the other core dependencies; `install.sh` warns if they are missing (since v3.4.27-Mars it also checks the four ffmpeg slideshow filters). Since v3.4.28-dev.3 the Dashboard also shows them in Settings → System → System tools, **Multimedia** group (FFmpeg with the outcome of the slideshow filters, ImageMagick, GPU Screen Recorder, xdg-user-dirs); missing core dependencies are shown in yellow. The npm `qrcode` dependency (QR code for YouTube access and shared links) arrives with `npm install`. On Fedora the official package is `ffmpeg-free`: for transcoding with NVENC the RPM Fusion ffmpeg is needed (without it, it falls back to x264).

---

## 2. Building

```bash
cd x-launcher
mkdir -p ~/.local/share/x-launcher
cp .env.example ~/.local/share/x-launcher/.env      # then edit .env with your keys (see section 5)
chmod +x build.sh kiosk-launch.sh install.sh
npm install
./build.sh compile
```

`npm install` downloads the Node dependencies (including the native build of `better-sqlite3`, which requires `base-devel`/gcc). `./build.sh compile` produces `dist/` (backend) and `dist/assets/` (frontend).

> **npm 12 or later**: if startup fails after `npm install` with an error such as `Could not locate the bindings file`, the native packages' install scripts were blocked even though they are already authorised in `package.json` (`allowScripts`) — this typically happens when reinstalling over a non-empty `node_modules` (e.g. after an npm update). Just run `npm rebuild` once. Anyone using `setup-linux.sh` does not need to do anything: the script already runs it automatically.

---

## 3. Local use (without a system installation)

The project works perfectly when launched directly from its own folder, with no installation at all:

```bash
./build.sh              # build AND start
./build.sh start        # start without rebuilding (daemon already built)
./build.sh start firefox   # start, forcing Firefox instead of Chromium
./build.sh dev           # development mode, with hot module reload
./build.sh start --local-server   # start on a dedicated port (3001),
                                   # without touching an xdash.service already
                                   # running from /opt — useful for testing
                                   # local changes alongside
                                   # an existing system installation
```

With `--local-server`, a red badge appears below the version number
in the quick menu, so you can never confuse which instance you are looking at.

Options can be combined (`./build.sh start --local-server --spaces-mode`). `--spaces-mode` makes sense in the Openbox "Shell" session (§4.1): see there.

Useful during active development or to try X-Launcher without committing to a permanent installation.

---

## 4. System installation (optional)

To make X-Launcher available as a **dedicated login session** (selectable from the LightDM screen) or **reachable from the command line** under a short name from any folder:

```bash
sudo ./install.sh
```

What it does, in detail:
- Copies the project (already built — run `./build.sh compile` first) to `/opt/x-launcher/` (the standard FHS path for software not packaged by the distro)
- Creates an `x-launcher` link in `/usr/local/bin/`, runnable from any folder
- Installs the LightDM session (`xlauncher.desktop`) for starting as a dedicated login session
- Also installs `spaces.py` and the `openbox/` folder in `/opt` (Openbox "Shell" session, §4.1), creates the `x-launcher-spaces` link in `/usr/local/bin/`, and sets up, **for the user who ran `sudo`**, the folders and symlinks of a clean Openbox session (see §4.1)
- Registers the `xlaunch://<game-id>` protocol system-wide (to launch a game from external links — scripts, automations, third-party integrations — without having to open the Dashboard)

Settings, the database, logs, and everything user-specific always stay in `~/.local/share/x-launcher/` (never in `/opt`), and survive reinstalls/updates.

To uninstall:
```bash
sudo ./install.sh --uninstall
```

It removes `/opt/x-launcher`, the link, and the system registrations. It **does not touch** `~/.local/share/x-launcher/` (per-user data).

### 4.1 Openbox "Shell" session (Dashboard and games in separate spaces)

A second standalone session, alongside the gamescope Kiosk (which remains unchanged): **Xorg + Openbox**, with no desktop underneath. The Dashboard sits in **space 0** (desktop 1), and each game launched takes a free **space** (up to 3, desktops 2-4) and switches to it by itself. It is selected as **"Openbox"** from the LightDM greeter (entry provided by the `openbox` package).

**Controller** (read directly from `/dev/input`, works whichever window is in the foreground):
- **Select + D-pad right / left** — next / previous space (cycling through the occupied spaces)
- **Select + L1 + R1** — back to the Dashboard

**Keyboard** (development shortcuts): `Ctrl+Alt+Right` / `Ctrl+Alt+Left` / `Ctrl+Alt+Up` = next / previous / Dashboard; `Ctrl+Alt+Q` = exit the session.

**Command line**: `x-launcher-spaces state | next | prev | dashboard | switch N | clients | freeze [on|off|status] | thaw [scope] | overlay [open|close|status|on|off|key K]` (`clients` lists every window with its classification and real desktop: useful for diagnosing a game that does not appear).

**What `install.sh` sets up** — for the real user (the one who ran `sudo`, never for root):

| Path | Contents |
|---|---|
| `~/.config/openbox/rc.xml` | symlink → `/opt/x-launcher/openbox/rc.xml` |
| `~/.config/openbox/autostart` | symlink → `/opt/x-launcher/openbox/autostart` |
| `~/.config/openbox/spaces-ctl` | symlink → `/opt/x-launcher/openbox/spaces-ctl` |
| `~/.config/x-launcher/shell-display.conf.example` | copy of the example for the monitor layout (the active `shell-display.conf` is never created or touched) |
| `~/.config/x-launcher/spaces-nofreeze.conf.example` | copy of the example of games not to freeze (the active `spaces-nofreeze.conf` is never created or touched) |
| `~/.local/share/x-launcher/` | session logs (`openbox-session.log`, `display.log`, `tray.log`) |

If a personal `rc.xml` or `autostart` already exists, it is saved as `*.bak-<date>`, never deleted. A symlink pointing elsewhere (typically to a development copy): from `v3.0.1-Mars`, in a terminal the installer **asks** whether to repoint it to `/opt` (Enter = yes); without a terminal it leaves it as it is. To always repoint it, without questions: `sudo ./install.sh --relink-openbox`. The `/usr/local/bin/x-launcher` and `/usr/local/bin/x-launcher-spaces` links are always repointed to `/opt`. Steps to move a milestone into `/opt` starting from a development copy: `./build.sh compile` (creates/updates `.venv-tray` with pillow and python-xlib), then `sudo ./install.sh --relink-openbox`, then restart the Openbox session. The installer warns if the `/opt` venv cannot import `overlay.py`. To avoid touching the user's `~/.config`: `sudo ./install.sh --no-openbox`. Uninstalling removes only the symlinks pointing to `/opt/x-launcher/openbox`.

**Encryption of secrets and of the backup** (from v3.2.5-Mars). AI providers' API keys, the Cloud Backup client secret, and the Drive token are stored **encrypted** (AES-256-GCM); the random key is in the file `~/.local/share/x-launcher/secret.key` (0600, created on first use, **do not lose it or copy it together with the database**: without it, the keys must be re-entered). Old plaintext values are encrypted by themselves on first startup. In *Manage accounts → Cloud Backup*, the **Passphrase** and **Confirm** fields (minimum 8 characters, to be typed twice identically) encrypt the bundle before upload to Drive; the passphrase stays encrypted on your disk (`backup-passphrase.enc`), never on Drive, so backups start without asking for it. **If you lose it, the backup cannot be recovered.** To restore on another machine, first set the same passphrase. Without a passphrase, the backup starts unencrypted, as before, and the widget flags this. To remove it: `curl -X DELETE` on `/api/cloud-backup/passphrase` (with the token), or delete `backup-passphrase.enc`. The local `.env` file stays in plaintext (you edit it by hand).

**Development versions: `--devel`** (from v3.2.5-Mars). `sudo ./install.sh --devel`, run from the folder of the package to be tested, still installs into `/opt/x-launcher` but makes everything that gets launched point to the **local package** (the folder from which you run the installer): the `~/.config/openbox/{rc.xml,autostart,spaces-ctl}` symlinks (always, without questions), `/usr/local/bin/x-launcher` and `x-launcher-spaces`, and the `Exec=` of the Kiosk session and of `xlaunch://`. `autostart` sees a folder other than `/opt` and passes `--local-server` by itself. After each `./build.sh compile`, just restart the session, with no need to reinstall. It is the opposite of `--relink-openbox` (which points back to `/opt`), and the two cannot be combined; to return to the stable version, run `sudo ./install.sh --relink-openbox` from the milestone folder. From v3.2.12-Mars, the package path may contain spaces and special characters: the installer creates the fixed-name link `/opt/x-launcher-devel` → development folder and makes sessions, commands, and symlinks point there, so the real path never ends up in the `.desktop` files. Uninstalling also removes these development symlinks and `/opt/x-launcher-devel`.

**BFQ scheduler for mechanical disks** (from v4.0.41-Jupiter). The installer adds the udev rule `/etc/udev/rules.d/60-x-launcher-iosched.rules`, which puts the BFQ scheduler on all rotational disks (HDDs, including the system disk; SSDs and NVMe drives do not change), and `/etc/modules-load.d/x-launcher-bfq.conf` to load the `bfq` module at every boot. It is needed for game preloading: it reads with minimum I/O priority so as not to slow down the Dashboard, and Linux honours that priority only with BFQ. The installer applies it immediately and shows each rotational disk's scheduler (`[bfq]` = active). `sudo ./install.sh --no-bfq` does not install it and removes any already present; `--uninstall` also removes it. Once the rule is removed, the scheduler returns to the default at the next reboot. Check by hand: `cat /sys/block/sda/queue/scheduler`.

**Game preloading: `prewarm.py`** (from v4.0.41-Jupiter). A Python daemon (standard library only, no venv) started by `kiosk-launch.sh` together with the Dashboard, one per session, at minimum CPU and I/O priority (the I/O priority takes effect with the BFQ scheduler, see above).
- **Learns** at every game launch (scope `xlauncher-game-*`): for 5 minutes, or until it closes, it records which pieces of files enter memory and at what moment, and saves them in `~/.local/share/x-launcher/prewarm/manifests/<game-id>.json`. "Warm" launches (a game already launched since the PC booted, or a manifest already half in memory) do not add files found by chance; whatever the game stops using drops out after 3 cold launches that do not read it.
- **Preloads** 60 s after startup and 30 s after each game closes, but only when the disk stays calm for 20 s (Chromium and the Dashboard interface already loaded), and it yields the disk to anyone else reading. It chooses the most likely games (recent launches, launches in a row, time-of-day habit; at most 3) within a memory budget (25% of RAM, maximum 6 GiB, never more than free memory minus 2 GiB; `X_LAUNCHER_PREWARM_BUDGET_MB` to change it): first the first 2 minutes of each game, then the rest, in order of position on disk. It stops as soon as a game starts.
- **Process Manager**: a "Game preloading" row with the switch (on by default, key `prewarm=on|off` in `app.conf`). When on, it shows the status (waiting for the disk, game being prepared with the percentage, paused, games ready, game being learned); when off, the daemon no longer preloads, keeps learning silently, and the row shows no status.
- **Commands** from the project folder: `python3 prewarm.py --status` (status, learned games, MiB per minute, scores), `--forget <game-id>` (forget a game), `--warm-now` (one preload pass right away). Log: `~/.local/share/x-launcher/prewarm.log`. After updating `prewarm.py`: `pkill -f /prewarm.py` and restart the Dashboard.
- **Turning it off entirely**, learning included: `X_LAUNCHER_PREWARM=0` in `~/.config/openbox/environment`.
- **Diagnostics**: `scripts/diag-cold-launch.sh` (with `scripts/diag-prewarm.py`) measures a cold, warm, and preloaded launch (process, first window, menu marked with Enter, MiB read, disk busy); `--help` for the options.

**Monitors**: in the session you work with the **main monitor only**, and the others are turned off (at every startup `openbox/display.sh` applies a deterministic layout: the main output is primary and sits at `+0+0`). With no configuration it chooses by itself (the output already primary, otherwise the largest). To choose explicitly: copy `~/.config/x-launcher/shell-display.conf.example` to `shell-display.conf` and set `MAIN_OUTPUT`; `SECONDARY="keep"` keeps the other monitors on (with `XRANDR_ARGS` for the layout; `bash /opt/x-launcher/openbox/display.sh --capture`, run in XFCE with the desired layout, prints the ready-made line). Outcome and verification in `~/.local/share/x-launcher/display.log` (`VERIFY=OK only the main monitor … is active`).

**Spaces mode** (`kiosk-launch.sh --spaces-mode`, passed by default by `openbox/autostart`): the Dashboard freezes input only when it is **not** the current space and becomes free again when you return to it (you can launch a second game with the first in another space); if a game does not appear in any space within 45 s, the Dashboard is freed anyway. A light-blue "Spaces mode · space N · games M" badge below the version number in the quick menu is a development note: from `v3.2.0-Mars` it appears only in the development copy (`--localdev`); in the stable session it is off, and it can be turned back on with `X_LAUNCHER_SPACES_BADGE=1` in `~/.config/openbox/environment` (`0` turns it off in development too); `[SPACES-DIAG]` in `daemon.log` records visibility, focus, and the buttons the Dashboard actually receives. It is disabled with `X_LAUNCHER_SPACES_MODE=0` in `~/.config/openbox/environment`. `openbox/autostart` and `kiosk-launch.sh` must be updated **together**: `autostart` passes the option only if `kiosk-launch.sh` knows it, and the script ignores unknown `--…` options.

**Freezing games** (from v2.7.1-Mercury): games that are not in the current space are **frozen** (`systemctl --user freeze <scope>.scope`): they receive no controller input and consume no CPU; when you return to their space, they are thawed before being shown. From v3.2.16-Mars, a third game will not start: the Dashboard shows a warning about the limit of 2 simultaneous games (excluding Steam Big Picture and Steam games, always in space 3); relaunching a game that is already open does not open a second instance and only shows a warning. Steam games run in space 3 together with Steam and freeze with it (see below). When the daemon restarts and on exit, frozen scopes are thawed. Controls: `X_LAUNCHER_SPACES_FREEZE=0` (in `~/.config/openbox/environment`) disables it; `~/.config/x-launcher/spaces-nofreeze.conf` (one scope or prefix per line, e.g. `xlauncher-game-minecraft`; copy the `spaces-nofreeze.conf.example` example that the installer puts in the same folder) excludes some games; at runtime, `x-launcher-spaces freeze on|off|status` and `x-launcher-spaces thaw [scope]`. In an emergency: `systemctl --user thaw <scope>.scope`.

**Freezing the Dashboard** (from v3.2.1-Mars): in spaces mode, `kiosk-launch.sh` starts the browser in an `xlauncher-dashboard-<ts>` scope and `spaces.py` freezes it when the current space is not 0 (with a 2 s delay), thawing it before returning there, including from the overlay. `X_LAUNCHER_SPACES_FREEZE_DASHBOARD=0` turns it off (the in-page block remains); `x-launcher-spaces freeze off` thaws everything.

**Spaces and services overlay** (from v2.7.2-dev.1, `kiosk-launch.sh --spaces-overlay`, passed by default by `openbox/autostart`): Select + D-pad right/left opens a full-screen screen (drawn by `overlay.py`, no dependency beyond Pillow and python-xlib from the tray venv) with the open spaces and, at the top right, the services. Inside: the D-pad or left stick move, **A** confirms/activates, **B** cancels; **up** goes to the services (Bluetooth, Wi-Fi, LAN, − volume +), **down** returns to the spaces; on − and +, A changes the volume (held down, it repeats). While it is open, the current game is frozen and the pad is exclusive to it. Bluetooth, Wi-Fi, and LAN are buttons with their state in view (On/Off, Connected/Disconnected) and are activated with **A** (from v3.2.5-Mars): turning on is immediate, **turning off asks for confirmation** like "Exit" in the quick menu (first A: the button turns red with "Confirm with A"; second A: it executes and turns blue again; B, a movement, or 4 s cancels it). Volume −, mute, and + remain normal selection. They can be limited with `X_LAUNCHER_OVERLAY_TOGGLES=wifi` (empty = status only). For the services, `wpctl` (or `pactl`), `bluetoothctl`, and `nmcli` are needed (any that are missing show as "Not available"). To return to direct switching: `X_LAUNCHER_SPACES_OVERLAY=0` in `~/.config/openbox/environment`, or `x-launcher-spaces overlay off`. Select + L1 + R1 (Dashboard) always stays direct. Game covers are local copies in `~/.local/share/x-launcher/covers/` (filled in by the backend; `X_LAUNCHER_OVERLAY_ART=auto|hero|cover|off`). After A/B, the game stays frozen and the pad exclusive for 0.6 s (`X_LAUNCHER_OVERLAY_THAW_DELAY_S`, 0 = immediately). `overlay.py` must be updated together with `spaces.py`, `kiosk-launch.sh`, and `openbox/autostart`. From v3.2.29-dev.6, in the selected space's card, down goes to the row of buttons: the red close X in the centre and, in game spaces (not Steam), **Rec** on the right (left/right cycle through them all, space by space); labels appear below the buttons. A on Rec goes to the game and starts the clip as soon as the game is thawed; on a clip in progress, it stops it. A small card for a space that is recording shows "● REC".

**Game screenshots** (from v3.2.29-dev.3, Openbox session with spaces): the controller's **Share** button, pressed briefly (from v3.2.29-dev.5; previously Select + D-pad up, which games intercepted), captures only the game window of the current space (spaces 1 and 2; not the Dashboard and not Steam, which has its own) and saves it in `~/.local/share/x-launcher/multimedia/<Game title>/Screenshot/YYYY-MM-DD_hh-mm-ss.jpg`; a per-game notification with the number of new screenshots appears in the Dashboard. `gpu-screen-recorder` is needed (recommended: capture via GPU) or ImageMagick's `import` (fallback), and ImageMagick for conversion to JPEG (see §1, "Screenshots, clips and Multimedia"):
```bash
sudo pacman -S gpu-screen-recorder imagemagick ffmpeg
```
Share is read from the "Keyboard" device that xpadneo creates for the controller (it sends it as F12) or, with the `xpad` driver, as `KEY_RECORD` from the pad; holding it down (1 s) starts and stops clips (see below). The hold duration can be changed with `export X_LAUNCHER_SHARE_HOLD_S=2` (0.4–3 s) in `~/.config/openbox/environment`, not in the `.env` file (which only the daemon reads), then log in again. JPEG quality: `X_LAUNCHER_SCREENSHOT_QUALITY` in the `.env` file (1–100, default 85). Without ImageMagick, the screenshot is stored as PNG. The `.x-launcher.json` file in each folder ties it to the game ID (changing the title keeps using the same folder). After each shot, "Screenshot captured" appears for 3 s at the top right with the camera icon (from v3.2.29-dev.4; Dashboard theme and language, never takes focus, does not end up in screenshots). Font: the system monospace font (`fc-match monospace`), like the Dashboard subtitles; it can be changed with `X_LAUNCHER_OSD_FONT=/percorso.ttf`.

**Game clips** (from v3.2.29-dev.6, same session and same spaces as screenshots): **holding Share for 1 s** starts recording just the game window (at the current resolution, H.264 on NVENC, system audio, MP4); **pressing Share again** stops it, or it stops on its own after 120 s of actual recording (`X_LAUNCHER_CLIP_MAX_S`, also in `~/.config/openbox/environment`). At the top right, the red dot with "Press Share to stop recording" appears for 3 s at the start and then for 3 s every 30 s of recording (from v3.2.29-dev.9: a fixed window over the game caused tearing); at the end, "Recording finished" for 3 s. Changing space or opening the overlay pauses the recording, and it resumes when the game comes back to the front and is unfrozen (the clip contains neither the Dashboard nor the paused game). Clips remain **temporary** in `/tmp/x-launcher-<uid>/clips/` (in RAM, deleted at shutdown), at most 3 (the fourth deletes the oldest); the Dashboard shows "Clips to review — <game>". `gpu-screen-recorder` is required.

**Multimedia section** (from v3.2.29-dev.7, quick menu → Multimedia, or "Open Multimedia" in notifications): "Clips to review" tab and one per game, with Screenshots and Clips; thumbnails like the avatar library. A opens the viewer (full-screen image or video): previous/next, play/pause, −10 s/+10 s; for a temporary clip, **Save** as Native (copied as-is), FHD 1080p or HD 720p (re-encoded with NVENC, fallback to x264; never at a higher resolution than recorded) or **Discard**; for a saved file, **Delete** (with "Confirm with A"). B closes the viewer and then the section. Saved clips go to `multimedia/<game>/Clip/`. `ffmpeg` (clip thumbnails and re-encoding) and ImageMagick (screenshot thumbnails) are required; thumbnails are cached in `~/.cache/x-launcher/media-thumbs/`. From v3.4.28-dev.1, the viewer follows the Dashboard theme (light or dark). From v3.4.28-dev.3, the line under the title shows **date · duration (clips) · resolution · size**; the screenshot resolution is read from the file, the clip resolution with `ffprobe` just once (cache in `~/.cache/x-launcher/media-dims.json`).

**Automatic slideshows** (introduced in the v3.3.18 cycle, state as of v3.4.31-Mars): from a game's screenshots, a clip with title, motion, transitions and music, saved directly among the game's **saved clips** (`multimedia/<game>/Clip/<date_time>.mp4`; "Clips to review" remain only for recordings, at most 3); it can be watched, trimmed and shared like other clips.

- **Where**: Multimedia → a game tab → Screenshots → **Create slideshow**. To the right of the options is the **preview** of the template's title slide, rendered on the first screenshot in the sequence with the current format and title.
- **Options**: template; format **16:9** (1920×1080) or **9:16** (1080×1920, reels and shorts: full screenshot on a blurred background), 30 fps, H.264 with NVENC (fallback to x264) and AAC audio; duration **7, 15, 30 or 45 s** for the whole slideshow, with the plan "N screenshots · X s per slide · M excluded"; title with the virtual keyboard (default: the game title); music — from the template, none, or a track from the Music folder (`xdg-user-dir MUSIC`, subfolders included) with a **preview of the first 15 s** when focus rests on a track.
- **Sequence**: the number on the thumbnail is the slide's position. On opening, the screenshots are in the order they were taken; after **None**, the sequence is the order in which they are selected (the first selected is slide 1); removing one moves those after it up; **All** returns to the order they were taken.
- **Timing**: the title slide (title and screenshot dates) lasts 1.5 s in the 7 s slideshow and 3 s in the others; the rest is divided among the screenshots, at least 2 s each (the last ones in the sequence that do not fit are left out, marked with "–"); music trimmed to the duration with a fade-out, silent track if there is no music.
- **Progress**: Cancel (with confirmation) or "In background"; when finished, a "Slideshow ready" notification, and **Watch** opens the game tab on Clips and the slideshow in the viewer.
- **Standard templates** in `assets/slideshow-templates/`: **classico** (classic: fades, slow zoom, centred title), **dinamico** (dynamic: slides and wipes, lateral scrolling, vivid colours, title in a panel with a blue bar), **cinema** (2.39:1 bars, warm colours, fades to black, thin title).
- **Custom templates**: a folder in `~/.local/share/x-launcher/slideshow-templates/<nome>/` with `template.json` and, optionally, a `.ttf/.otf` font and a track. **Manage** (in the templates row) lists all templates with preview, folder, errors and warnings, to **Use**, **Duplicate** (creates `<nome>-copia`) and, for custom ones, **Rename** and **Delete**. Selection is only from controlled lists and ranges (no external ffmpeg filters); an invalid template is not used. Full format and allowed transitions in `assets/slideshow-templates/GUIDA.md`.
- **Standard template tracks** (chosen by the user; licences in `assets/slideshow-templates/CREDITS.md`): classico "Walking to the Park at 3 A.M.", Purple Cat, CC-BY 4.0; dinamico "Hero Immortal", Trevor Lentz, CC-BY-SA 3.0; cinema "Roaming the Desert with Brendan Fraser", OceanKing, Pixabay licence. They are not in the package: `install.sh` looks for them in the user's Music folder (also under the original name, for example "Hero Immortal.mp3") and copies them into the project, and a reinstall does not delete them from `/opt`; without the file, the template runs without music and reports this. The track credits remain next to the clip (`.<clip>.mp4.meta.json`) and are already in the suggested text when sharing it.
- **From the terminal**: `bash scripts/slideshow.sh` (game folders), `… music` (tracks), `… templates` (templates, errors and warnings), `… "<folder>" 15 9:16 dinamico "Album/track.mp3" "Title"` (missing track = the template's, `""` = none); `XL_URL=http://127.0.0.1:3001` with the local server of a development copy.
- **Cache and logs**: template previews in `~/.cache/x-launcher/slideshow-previews/` (at most 200); `grep '\[SLIDESHOW\]' ~/.local/share/x-launcher/daemon.log`.

**Clip duration** (from v3.3.18-dev.2, in a clip's viewer, whether to review or saved): above the progress bar, "Duration" with **Original**, **90 s** and **60 s** (only durations shorter than the clip). Once a duration is chosen, the segment from the start is kept (the excess at the end is cut), highlighted on the bar; focus moves to the bar and **left/right move the segment by 5 s** while keeping the duration (up/down leave the bar). The preview plays only the segment, in a loop; −10 s/+10 s stay within the segment. **Every edit is a new clip**: for one to review, "Save N s · <resolution>" saves the segment and the temporary clip remains among those to review; for a saved one, "Save N s segment" creates `<nome>-2.mp4`, `-3`… next to the original (the original does not change). The cut is frame-accurate: the segment is re-encoded (NVENC, fallback to x264; audio in AAC). With a segment selected, "Share" does not appear: the new clip is shared instead. Log: `grep '\[MEDIA\]' ~/.local/share/x-launcher/daemon.log` (`Trimmed copy of…`, `… 60 s from 0:15`).

**Game space background** (from v3.2.29-dev.17, Openbox session): behind a game window in spaces 1 and 2, the desktop shows a full-screen image of the game (visible during loading, with windowed games, with launcher popups and on closing); Dashboard and Steam remain black. The daemon downloads it to `~/.local/share/x-launcher/covers/<id>.bg`: 16:9 artwork from IGDB (`IGDB_CLIENT_ID`/`IGDB_CLIENT_SECRET` required), otherwise a high-resolution hero from SteamGridDB (`STEAMGRIDDB_API_KEY`); at launch if missing, and in the background for installed games. Steam games and Web Stream cards are excluded. It can be disabled with `export X_LAUNCHER_SPACE_BG=0` in `~/.config/openbox/environment` (new login). Log: `grep '\[SPACE-BG\]' ~/.local/share/x-launcher/daemon.log` and `grep 'space background' ~/.local/share/x-launcher/tray.log`.

**Sharing on YouTube** (from v3.2.29-dev.11; the window in the Dashboard arrives with dev.12): sign-in is with a **code from your phone**, without typing a password on the HTPC. A personal OAuth client on Google Cloud is required (just once):

1. [console.cloud.google.com](https://console.cloud.google.com): a project (the Google Drive Backup one is fine) → *APIs & Services* → *Library* → enable **YouTube Data API v3**.
2. *OAuth consent screen* (*Google Auth Platform*): user type **External**; then *Audience* → **Publish app** ("In production"). With the app in "Testing", Google expires access after **7 days** and it has to be redone every week. Google verification is not needed for personal use: on first sign-in Google warns that the app is not verified; continue with *Advanced* → *Go to …*.
3. *Clients* → **Create client** → type **TVs and Limited Input devices** (not "Desktop app": only this type accepts sign-in with a code).
4. Client ID and secret in the daemon's `.env` file (`~/.local/share/x-launcher/.env`), then restart the daemon:
   ```
   X_LAUNCHER_YOUTUBE_CLIENT_ID=…apps.googleusercontent.com
   X_LAUNCHER_YOUTUBE_CLIENT_SECRET=…
   ```

Google limit: with an unverified project, videos uploaded via the API remain **private** (they can be made public manually from YouTube Studio). Permission requested: "Manage your YouTube account" (`youtube`): the code flow does not accept the upload-only permission. Tokens in `~/.local/share/x-launcher/tokens.json` (0600, encrypted). From the Dashboard (from v3.2.29-dev.12/13): a clip's viewer → **Share** → YouTube → title and description → Share; the upload continues even if the window is closed ("In background") and the outcome arrives as a notification ("Show link QR" / "Retry"). The YouTube description is limited to 5000 **bytes** (accented letters count as 2). From v3.2.29-dev.14: **Watermark** switch in the post ("Shared with X-Launcher" at the bottom right, Noto Sans Black Italic font from `assets/fonts/`, on a re-encoded copy in `~/.cache/x-launcher/share-tmp/` deleted at the end of sending; the original does not change; `ffmpeg` with `drawtext` is required, present in the Arch package); shared content has the "Shared" badge in the gallery and viewer (`~/.local/share/x-launcher/media-shared.json`). Test from the terminal: `bash scripts/share-login.sh youtube` (address and code, then "Connected: <canale>"), `… youtube verify`, `… youtube logout`; log with `grep '\[SHARE\]' ~/.local/share/x-launcher/daemon.log`.

**Session variables** (from v3.3.18-dev.1): `~/.config/openbox/environment` is read by openbox-session and contains the Shell session options (spaces, freezing, overlay, clips, backgrounds). The installer always copies the updated example to `~/.config/openbox/environment.example` and creates `environment` from the example only if it does not exist; the active lines are the default values, the commented ones are optional settings. An existing environment is not touched: the installer only lists the new variables it does not contain. Changes take effect from the next login. API keys and `X_LAUNCHER_SCREENSHOT_QUALITY` go in the daemon's `.env` file instead.

**Development copy**: if the symlinks point to a folder other than `/opt/x-launcher`, the session starts the backend **of that copy** on port 3001 (`./build.sh compile` is required) and leaves the system `xdash` on 3000 alone; `X_LAUNCHER_LOCAL_SERVER=1` (always) or `=0` (never) in `~/.config/openbox/environment` to force it. The log `~/.local/share/x-launcher/openbox-session.log` reports the choice made.

**Spaces and Steam** (from v3.2.12-Mars): games occupy at most **spaces 1 and 2** (Openbox desktops 2-3); **space 3** (desktop 4, "Steam") is reserved for Steam Big Picture. In the Openbox session, the "Steam Big Picture" card and Steam games in the library open Steam **inside nested gamescope** (`gamescope -e -- steam -gamepadui`, scope `xlauncher-steam-session-<ms>`, output in `~/.local/share/x-launcher/steam-gamescope.log`); `spaces.py` recognises the gamescope window from the scope, puts it in space 3 and freezes it (Steam, Big Picture and the Steam game together) when it is not the current space. A Steam game with Steam closed starts in two stages: first Big Picture, then, once Big Picture is ready, `steam://rungameid/<id>`. If Steam is already open outside the dedicated space (started manually), the Dashboard reports this instead of opening a second one. The Process Manager also shows "Steam (space 3)", with orderly closing, and the Dashboard, protected (cannot be terminated). Option: `X_LAUNCHER_STEAM_PRESTART=1` in `~/.config/openbox/environment` opens Steam in the background at session start and freezes it as soon as Big Picture is ready (off by default; Steam stays in memory for the whole session). Requires `gamescope`.

**Returning to X-Launcher from Big Picture**: the "X-Launcher" card (non-Steam shortcut created by `setup-steam-shortcut.cjs`) re-runs `kiosk-launch.sh`, which recognises the re-entry and returns to space 0 (it tries the daemon on 3000 and 3001, then the spaces socket). In the shortcut, leave the **launch options empty** and no compatibility tool: Steam rewrites the options by putting them in front of the command and the script does not start. Every run ends up in `~/.local/share/x-launcher/kiosk-reentry.log`. Alternatively, with the controller: Select + L1 + R1 or the overlay.

**Steam games with the `steamrt64` runtime** (from v3.2.28-Mars): recent versions of the Steam client start the game (reaper and executable) in their own systemd scope, `app-steam-app<AppId>-<pid>.scope`, outside the `xlauncher-steam-session-*` session. `spaces.py` recognises it from the parent process (which is in the Steam session) and freezes it together with space 3; the cover in the overlay comes from the AppID in the scope name. Steam games' playtime comes from Steam itself (`userdata/<account>/config/localconfig.vdf`, updated when the game closes; the Web API, if configured, remains as a second source).

**Closing a space from the overlay** (from v3.2.28-Mars): every tile except the Dashboard has a red button with an X. Down from the selected tile, A arms the confirmation (red, expires on its own), A again closes: the request goes through the daemon as from the Process Manager (unfreezing, orderly closing of Steam in space 3). Once the space from which the overlay was opened is closed, you return to the Dashboard.

**Amazon Luna** (from v3.2.28-Mars): fixed card of the Amazon Games plugin, always the first in that library and present even without nile. It launches like a game: a second Chromium (`--app`, full screen) with its own profile in `~/.local/share/x-launcher/web-profiles/amazon-luna/` (Amazon login kept there, never shared with the Dashboard), in the scope `xlauncher-game-amazon-luna-<ts>`: space 1/2, freezing, playtime, tray history and the 2-game limit apply as for the others. After a long freeze, the Luna stream drops and returns to the Luna home (known behaviour). Address editable from the card options ("Service address"); browser with `X_LAUNCHER_WEB_BROWSER` (see section 5). Cover and hero: from SteamGridDB (only with the exact name "Amazon Luna" or with the scraping title) or, with precedence, from your own files in `~/.local/share/x-launcher/web-art/amazon-luna/` — `cover.png` (vertical poster) and `hero.png` (banner), also `.jpg`/`.jpeg`/`.webp`; applied at the next sync or by saving the scraping title.

Optional Steam integration (adds X-Launcher as a Non-Steam Game, with dedicated artwork — requires Steam already authenticated at least once):
```bash
node /opt/x-launcher/scripts/setup-steam-shortcut.cjs
```

---

### 4.2 Themes and fonts (from v3.2.0-Mars)

**Themes.** The Dashboard themes are standalone files in the `themes/` folder (project root, copied to `/opt/x-launcher/themes/` by `install.sh`): `dark.json` and `light.json`. Each file contains the Dashboard's named colours (`colors`) and the spaces overlay palette (`overlay`, `#rrggbb` colours). The theme chosen from the quick menu is saved in `app.conf` (`theme=dark` or `theme=light`); the spaces overlay re-reads it at every opening, together with the language, so Dashboard and overlay always have the same appearance and the same language. Support for additional themes is prepared in the code but not yet exposed: the quick menu only toggles Dark and Light. Anyone modifying the colours can check the files with `python3 scripts/check-themes.py` (exits with an error if a colour used by the frontend is missing from a theme).

**Fonts.** Dashboard and overlay use the same font, **Noto Sans**, from the files in `assets/fonts/` (nine files: `NotoSans-Regular`, `-Italic`, `-Medium`, `-MediumItalic`, `-Bold`, `-BoldItalic`, `-Black`, `-BlackItalic`, `-LightItalic`, all `.ttf`, plus the `OFL.txt` licence). The folder is not in the source package: `setup-linux.sh` copies the missing files from the Noto fonts installed on the system (`noto-fonts` package on Arch, `fonts-noto-core` on Debian/Ubuntu, `google-noto-sans-fonts` on Fedora); alternatively, they can be copied manually with the same names. `install.sh` checks that they are there and warns if any are missing (it does not block installation). Without the files, the Dashboard falls back to system fonts and the overlay to DejaVu Sans: everything works, only the text appearance changes.

## 5. Environment variables (`.env`)

The file lives in `~/.local/share/x-launcher/.env` — **not** in the project folder: this way it is always in the same place regardless of how you start the daemon (`npm run dev`, `./kiosk-launch.sh`, or the systemd service `xdash.service`), it survives project updates, and with a system installation (`/opt`) it does not require sudo to be modified. `.env.example`, on the other hand, stays in the repository, only as a template to copy.

All variables are optional — X-Launcher also works without `.env`, with reduced functionality where a key is missing.

| Variable | Description |
|---|---|
| `STEAM_API_KEY` | Steam Web API key, for official Steam playtime. Get it at https://steamcommunity.com/dev/apikey |
| `STEAM_ID` | Your SteamID64 — detected automatically if empty |
| `ROMS_PATH` | ROM folder for Classic Console (default `~/Roms/`) — expected structure: `~/Roms/SNES/`, `~/Roms/N64/`, `~/Roms/PSX/`, `~/Roms/SATURN/`, `~/Roms/DREAMCAST/`, `~/Roms/PS2/`, etc. For cartridge-based systems, `.zip` files; for CD/DVD systems, also `.7z`, or an already-extracted folder containing `.cue`/`.bin`/`.gdi`/`.chd`/`.iso` |
| `STEAMGRIDDB_API_KEY` | Cover art for GOG/Epic/Classic Console. Key at https://www.steamgriddb.com/profile/preferences/api |
| `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` | Rating, genres, description, release date. Register an app at https://dev.twitch.tv/console |
| `X_LAUNCHER_YOUTUBE_CLIENT_ID` / `X_LAUNCHER_YOUTUBE_CLIENT_SECRET` | (since v3.3.17-Mars) Personal OAuth client “TVs and Limited Input devices” for sharing on YouTube from the Multimedia section (guide in §4.1, “Sharing on YouTube”) |
| `X_LAUNCHER_SCREENSHOT_QUALITY` | (since v3.3.17-Mars) JPEG quality of game screenshots, 1–100 (default 85) |
| `X_LAUNCHER_WEB_BROWSER` | (since v3.2.28-Mars) Browser for streaming cards (Amazon Luna). Empty = the first one found among `chromium`, `google-chrome-stable`, `google-chrome` |
| `X_LAUNCHER_LUNA_URL` | (since v3.2.28-Mars) Luna page used when the card first appears (default `https://luna.amazon.it/?g=s`); afterwards it is changed from the card |
| `X_LAUNCHER_BIND` | (since v3.0.2-dev.2) Address on which the daemon listens. Default `127.0.0.1`: reachable only from this computer. To use the Dashboard from another device on the network, set `0.0.0.0` (or the LAN IP): from another device the token will also be required (see “Access and token” below); at startup it writes a warning to the log. |
| `X_LAUNCHER_ALLOWED_HOSTS` | (since v3.0.2-dev.2) Additional host names accepted in the `Host` header, separated by commas (e.g. `htpc.local,192.168.1.50`). By default only `localhost`, `127.0.0.1` and `::1` are allowed. It is needed together with `X_LAUNCHER_BIND` for LAN access: requests with other `Host` values receive 403. |
| `X_LAUNCHER_AUTH` | (since v3.0.2-dev.3) `off` turns off token authentication: only for diagnostics (the daemon becomes open to any process that can reach the port; it writes a warning to the log). Default: enabled. |

---

---

### Access and token (since v3.0.2-dev.3)

The daemon's `/api` and `/avatars` routes require a secret token, so no other program or user can have games launched or read the library.

- The token is in the file `~/.local/share/x-launcher/api-token` (permissions `0600`), created by the daemon at first startup. It does not change until you delete the file: if you delete it, a new one is created on restart.
- **You do not need to do anything** for `kiosk-launch.sh`, `gamescope-session.sh`, `xlaunch-handler.sh`, `test-game.sh`, `tray.py`: they read the file by themselves. The browser launched by the scripts receives a one-time code (60 seconds) and keeps a session cookie.
- **After updating**, restart everything: daemon, tray (`pkill -f tray.py`) and the Dashboard window. A Dashboard left open from the previous version, or an old tray, will receive error 401 until they are restarted.
- **Browser opened manually** (regular Chromium/Firefox, or another device on the network with `X_LAUNCHER_BIND`): without a cookie you will see an “Access required” page. Read the token with `cat ~/.local/share/x-launcher/api-token` and open just once `http://<address>:3000/?xl_token=<token>`: the browser remembers the access and cleans up the address.
- **Your own scripts:** `curl -H "X-XLauncher-Token: $(cat ~/.local/share/x-launcher/api-token)" http://localhost:3000/api/...`. Only `GET /api/status` remains open (it is used to know whether the daemon is on).
- The token must not be shared or committed; `.gitignore` does not apply to it because it is outside the project.

### Permissions and Cloud Backup (since v3.0.2-dev.4)

- At startup the daemon sets `~/.local/share/x-launcher` to `0700` and the database, `.env`, `tokens.json` and `api-token` to `0600`: they are readable only by your user.
- Cloud Backup saves and restores from `.env` only the keys `STEAM_API_KEY`, `STEAM_ID`, `ROMS_PATH`, `STEAMGRIDDB_API_KEY`, `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`; the restore merges them into the local `.env` and does not touch the other lines (`X_LAUNCHER_*`, etc.).
- In restored compatibility profiles, variables such as `LD_PRELOAD`, `PATH`, `NODE_OPTIONS` are discarded (add them back manually from the game card if needed).
- The bundle on Drive is not encrypted: it contains the API keys. Protect your Google account with two-step verification.

---

### Per-game X-Launcher options (in the launch arguments)

They are written in the **launch arguments** field of the game card (not in the executable path), also together with the game's own arguments. X-Launcher removes them before starting the game, which does not receive them.

| Option | Effect |
|---|---|
| `--no-splash` | (since v3.0.2-dev.1) the game starts without a launch splash and without window detection or the 10-minute safety timeout. Useful with shared launchers (Ubisoft Connect, EA app) when the splash does not recognise the game window and stays open. You lose the progress bar and cancellation from the splash; a game stuck at startup is closed from the Process Manager. Example: `--no-splash -windowed`. |
| `--keep-maximized` | (since v3.2.29-dev.2) only in the Openbox session with spaces: if the game window is minimised while its space is the current one, the spaces manager brings it back to the foreground in full screen after about half a second (at most 3 times in 10 s, then a 60 s pause). For games that minimise themselves when they lose focus, e.g. Dead Space 2 with EA app. The game does not receive the option. Example: `origin2://game/launch?offerIds=<id>&autoDownload=1 --no-splash --keep-maximized`. |

## 6. Log

```bash
tail -f ~/.local/share/x-launcher/daemon.log     # Node daemon, in real time
tail -f ~/.local/share/x-launcher/tray.log       # Python tray icon
```

To share a log in support of a report:
```bash
cat ~/.local/share/x-launcher/daemon.log
```

---

## 7. Persisted data

```
~/.local/share/x-launcher/
  ├── .env                    # environment variables (see section 5)
  ├── x-launcher.db          # SQLite database (library, game config, playtime,
  │                          #   AI Advisor provider credentials, etc.)
  ├── tokens.json             # OAuth tokens (permissions 600)
  ├── app.conf                # persisted preferences (display mode, language, theme, etc.)
  ├── daemon.log              # Node daemon log
  ├── tray.log                # tray icon log
  ├── game-logs/               # stdout/stderr of the last launch per game (startup diagnosis)
  ├── firefox-profile/        # dedicated Firefox profile (only if you use Firefox)
  ├── covers/                 # cached covers for the spaces overlay and space backgrounds (<id>.bg)
  ├── multimedia/             # saved screenshots and clips, one folder per game (Screenshot/, Clip/)
  ├── media-shared.json       # already-shared content (“Shared” badge)
  │                           # (in multimedia/<game>/Clip/: .<clip>.mp4.meta.json, track credits for saved slideshows)
  ├── slideshow-templates/    # custom slideshow templates, one folder per template (template.json, fonts, track)
  ├── window-rules.json       # games with --keep-maximized
  ├── web-profiles/           # Chromium profiles for streaming cards (e.g. amazon-luna/, login preserved)
  ├── web-art/                # covers chosen by you for streaming cards (e.g. amazon-luna/cover.png)
  └── avatars/                # user-uploaded avatar images
```

These files survive package updates and are never touched by `install.sh --uninstall`.
