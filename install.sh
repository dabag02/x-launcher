#!/usr/bin/env bash
# =============================================================
#  install.sh — Installa X-Launcher in /opt/x-launcher
#
#  /opt è la posizione corretta secondo il Filesystem Hierarchy
#  Standard per "add-on application software packages" non
#  pacchettizzati con il package manager della distribuzione (FHS
#  3.0, §3.13) — il progetto resta un albero auto-contenuto in
#  un'unica directory, leggibile da tutti gli utenti del sistema,
#  scrivibile solo da root. Le impostazioni, la cache, il
#  database e tutto ciò che è specifico di ciascun utente restano
#  in ~/.local/share/x-launcher (già gestito correttamente da
#  tutto il backend tramite homedir() — vedi appConfig.ts,
#  db.ts, logger.ts, ecc. — nessuna modifica necessaria lì).
#
#  v0.99.32 — Questo script è OPZIONALE: il progetto continua a
#  funzionare perfettamente anche lanciato direttamente dalla
#  propria cartella (come già fai oggi con ./kiosk-launch.sh) —
#  serve solo per chi vuole rendere X-Launcher disponibile come
#  sessione di login globale o raggiungibile da riga di comando
#  con un nome breve da qualunque cartella.
#
#  v2.2.19-dev.1 — Aggiunta la sessione di login "X-Launcher Kiosk"
#  (Step 20, gamescope standalone via DRM/KMS, nessun desktop sotto
#  — vedi gamescope-session.sh), sessione Wayland nativa: va in
#  /usr/share/wayland-sessions/, cartella che potrebbe non esistere
#  ancora su un sistema che non ha mai offerto sessioni Wayland —
#  creata esplicitamente con mkdir -p invece di assumerla già
#  presente.
#
#  v2.2.19-dev.15 — Rimossa l'installazione della vecchia sessione
#  X11 (xlauncher.desktop, cartella xsessions/): non è mai stata
#  resa funzionante (diagnosi originale Step 20, causa mai isolata —
#  vedi roadmap) ed è stata sostituita a tutti gli effetti dalla
#  Kiosk, l'unica sessione standalone testata e confermata
#  funzionante. Il file xlauncher.desktop resta nel repository come
#  riferimento storico ma NON viene più installato né rimosso da
#  qui — su un sistema dove un'installazione precedente lo avesse
#  già messo in xsessions/, resta lì finché non lo si rimuove a
#  mano (`sudo rm /usr/share/xsessions/xlauncher.desktop`).
#
#  v2.2.19-dev.15 — Corretto anche un difetto nei permessi
#  post-installazione: `chmod -R go-w` toglie il bit di scrittura a
#  gruppo/altri ma NON garantisce che lettura/esecuzione siano
#  presenti — se i file sorgente avevano permessi già restrittivi
#  (es. umask 077 in fase di sviluppo/clone), il risultato poteva
#  essere una cartella leggibile dal solo root, inutilizzabile dagli
#  altri utenti senza un chmod manuale da terminale (riscontrato
#  dall'utente). Ora i permessi vengono impostati esplicitamente
#  (755 directory, 644 file, poi +x sugli script), indipendentemente
#  da cosa avesse la sorgente.
#
#  v2.6.6-Mercury — sessione Openbox "Shell" (Step 21: Dashboard e giochi in
#  spazi separati, Xorg + Openbox). Oltre a copiare in /opt i file della
#  sessione (openbox/, spaces.py, tray.py), l'installer prepara per l'UTENTE che
#  ha invocato sudo (non per root) le cartelle e i symlink che una sessione
#  Openbox pulita si aspetta — vedi setup_openbox_session() più sotto.
#
#  v2.7.1-Mercury — congelamento dei giochi negli spazi non correnti (spaces.py):
#  l'installer copia nella cartella dell'utente anche l'esempio
#  spaces-nofreeze.conf.example (giochi da escludere dal congelamento); il file
#  attivo spaces-nofreeze.conf non viene mai creato né toccato. Il comando
#  x-launcher-spaces ora accetta anche freeze on|off|status e thaw [scope].
#
#  v3.2.1-Mars — congelamento anche della Dashboard fuori dallo spazio 0: nessun file
#  nuovo da installare (lo scope lo crea kiosk-launch.sh); l'installer non cambia.
#
#  v3.0.1-Mars — overlay degli spazi e dei servizi (overlay.py, copertine in
#  ~/.local/share/x-launcher/covers/ riempite dal backend). L'installer: (1) controlla
#  che il venv di /opt possa importare overlay.py (pillow + python-xlib), solo avviso;
#  (2) se un symlink di ~/.config/openbox punta a una copia di SVILUPPO, in un
#  terminale CHIEDE se ripuntarlo a /opt (prima lo lasciava e basta); senza terminale
#  resta com'è, con --relink-openbox si ripunta sempre senza domande. I link
#  /usr/local/bin/x-launcher e x-launcher-spaces vengono sempre ripuntati a /opt.
#
#  v3.2.0-Mars — temi come file (themes/dark.json, themes/light.json, letti dalla
#  Dashboard in build e da overlay.py a runtime) e font comune Noto Sans in
#  assets/fonts/ (Dashboard e overlay). Entrambe le cartelle arrivano in /opt con la
#  copia del progetto; l'installer controlla solo che ci siano (avviso, mai blocco):
#  senza i temi l'overlay usa la tavolozza interna, senza i font Dashboard e overlay
#  usano i font di sistema. Il tema scelto è in app.conf (theme=), per utente.
#
#  v3.2.5-Mars — (arrivata con le dev.1/dev.2 del ciclo) opzione --devel per le versioni di SVILUPPO: la Dashboard viene
#  installata in /opt come sempre, ma gli script che l'utente e il sistema lanciano
#  (symlink ~/.config/openbox/{rc.xml,autostart,spaces-ctl}, /usr/local/bin/x-launcher
#  e x-launcher-spaces, Exec= delle voci di sessione Kiosk e di xlaunch://) puntano al
#  PACCHETTO LOCALE, cioe' alla cartella da cui lanci l'installer, invece che a /opt.
#  Cosi' si prova la copia di sviluppo (autostart passa da solo --local-server) senza
#  perdere l'installazione di sistema. E' il contrario di --relink-openbox, che riporta
#  i link a /opt; per tornare alla stabile: sudo ./install.sh --relink-openbox
#  v3.2.12-Mars — --devel accetta cartelle con spazi e caratteri speciali nel nome (prima
#  rifiutate): l'installer crea il collegamento a nome fisso /opt/x-launcher-devel -> cartella
#  di sviluppo e fa puntare li' sessioni, comandi e symlink (il nome fisso non ha bisogno di
#  essere codificato nelle righe Exec= dei .desktop ne' nei sed). Gli script risolvono il
#  percorso reale con readlink -f e lo usano sempre tra virgolette.
#  La cifratura dei segreti (secret.key, backup-passphrase.enc) e' creata dal demone al
#  primo avvio con permessi 0600: l'installer non la tocca e non deve farlo.
#  (dalla cartella della versione stabile).
#
#  v4.0.41-Jupiter — lancio a freddo dei giochi Wine/Proton più veloce: regola udev per lo
#  scheduler BFQ sui dischi rotativi (setup_io_scheduler, nota durante l'installazione;
#  --no-bfq per non installarla, tolta anche da --uninstall) e controllo di prewarm.py,
#  il demone del precaricamento avviato da kiosk-launch.sh (solo avviso). --devel e
#  --relink-openbox invariati.
#
#  Uso:
#    sudo ./install.sh                    # installa/aggiorna /opt/x-launcher
#    sudo ./install.sh --relink-openbox   # idem, e riporta a /opt anche i symlink
#                                         # ~/.config/openbox che puntano altrove
#                                         # (es. a una copia di sviluppo)
#    sudo ./install.sh --devel            # SVILUPPO: installa in /opt ma fa puntare
#                                         # script, symlink e sessioni a QUESTA cartella
#                                         # (non combinabile con --relink-openbox)
#    sudo ./install.sh --no-openbox       # idem, senza toccare ~/.config dell'utente
#    sudo ./install.sh --no-bfq           # idem, senza lo scheduler BFQ per i dischi
#                                         # meccanici (e toglie la regola se c'era)
#    sudo ./install.sh --uninstall        # rimuove /opt/x-launcher e i link
# =============================================================
set -e

INSTALL_DIR="/opt/x-launcher"
BIN_LINK="/usr/local/bin/x-launcher"
# v3.2.12-Mars — collegamento a nome fisso verso la cartella di sviluppo (--devel)
DEVEL_ALIAS="/opt/x-launcher-devel"
# v2.2.19-dev.1 — sessione Kiosk (Wayland/gamescope), vedi nota sopra.
# v2.2.19-dev.15 — unica sessione standalone installata: la vecchia
# X11 (xsessions/) non viene più installata né rimossa da qui.
KIOSK_SESSION_DIR="/usr/share/wayland-sessions"
KIOSK_SESSION_FILE="${KIOSK_SESSION_DIR}/xlauncher-kiosk.desktop"
# Step 19a (v1.1.69) — protocollo xlaunch://. Il .desktop del gestore va
# in /usr/share/applications (scoperto da xdg-mime per tutti gli utenti
# del sistema, stessa logica di FHS già seguita per INSTALL_DIR), ma la
# registrazione "questo .desktop gestisce questo scheme" (xdg-mime
# default) è per-utente — non ha senso farla come root, altrimenti
# finirebbe nel mimeapps.list di root, non dell'utente che userà
# davvero X-Launcher. Da qui SUDO_USER più sotto.
XLAUNCH_DESKTOP_FILE="/usr/share/applications/xlaunch-protocol.desktop"
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
# v2.6.6-Mercury — comando di controllo degli spazi, utile anche da riga di comando.
# (v2.7.1-Mercury: accetta anche freeze on|off|status e thaw [scope];
#  v3.0.1-Mars: anche overlay on|off|open|close|status|key K)
SPACES_CTL_LINK="/usr/local/bin/x-launcher-spaces"
# v3.4.32-dev.3 — scheduler BFQ per i dischi meccanici (precaricamento dei giochi, CHANGELOG-22).
IOSCHED_RULE="/etc/udev/rules.d/60-x-launcher-iosched.rules"
IOSCHED_MODLOAD="/etc/modules-load.d/x-launcher-bfq.conf"

UNINSTALL=0
RELINK_OPENBOX=0
SKIP_OPENBOX=0
DEVEL=0
SKIP_BFQ=0
for _arg in "$@"; do
  case "$_arg" in
    --uninstall) UNINSTALL=1 ;;
    --relink-openbox) RELINK_OPENBOX=1 ;;
    --no-openbox) SKIP_OPENBOX=1 ;;
    --devel) DEVEL=1 ;;
    --no-bfq) SKIP_BFQ=1 ;;
    -h|--help) sed -n '/^#  Uso:/,/^# =====/p' "$0"; exit 0 ;;
    *) echo "[INSTALL] Opzione sconosciuta: $_arg (usa --help)"; exit 2 ;;
  esac
done

if [ "$DEVEL" = 1 ] && [ "$RELINK_OPENBOX" = 1 ]; then
  echo "[INSTALL] --devel e --relink-openbox sono opposti (puntare al pacchetto locale / riportare a /opt): usane uno solo."
  exit 2
fi

# v3.2.2-dev.1 — LINK_DIR: la cartella a cui puntano gli script. Di norma /opt (INSTALL_DIR);
# con --devel il pacchetto locale (PROJECT_DIR).
LINK_DIR="$INSTALL_DIR"
if [ "$DEVEL" = 1 ]; then
  if [ "$PROJECT_DIR" = "$INSTALL_DIR" ]; then
    echo "[INSTALL] --devel va lanciato dalla cartella di sviluppo, non da ${INSTALL_DIR}."
    exit 2
  fi
  if [ ! -f "$PROJECT_DIR/kiosk-launch.sh" ]; then
    echo "[INSTALL] --devel: in ${PROJECT_DIR} manca kiosk-launch.sh — non sembra una cartella di X-Launcher."
    exit 2
  fi
  # v3.2.12-Mars — si punta al collegamento a nome fisso, creato piu' sotto (dopo il controllo di sudo):
  # il percorso reale, anche con spazi o simboli (&, ', parentesi...), non finisce mai in un Exec= o in un sed.
  LINK_DIR="$DEVEL_ALIAS"
fi

# -------------------------------------------------------------
# v2.6.6-Mercury — sessione Openbox "Shell" (Step 21).
#
# L'installazione di sistema (rsync in /opt) porta già con sé openbox/, spaces.py
# e tray.py. Qui si prepara la parte PER-UTENTE che la sessione si aspetta, per
# l'utente reale (SUDO_USER), mai per root:
#
#   ~/.config/openbox/            cartella (config dello user, letta da openbox-session)
#     rc.xml        -> /opt/x-launcher/openbox/rc.xml        (symlink)
#     autostart     -> /opt/x-launcher/openbox/autostart     (symlink)
#     spaces-ctl    -> /opt/x-launcher/openbox/spaces-ctl    (symlink)
#     environment.example  copia dell'esempio delle variabili (sempre aggiornata)
#     environment   creato dall'esempio SOLO se manca (righe attive = valori
#                   predefiniti); se esiste non viene mai toccato, si elencano
#                   solo le variabili che non contiene
#   ~/.config/x-launcher/         cartella (layout dei monitor)
#     shell-display.conf.example  copia dell'esempio (sempre aggiornata); la
#                                 shell-display.conf attiva NON viene mai creata
#                                 né toccata: senza, display.sh lavora in
#                                 automatico (output principale = primario o piu'
#                                 grande, gli altri spenti)
#     spaces-nofreeze.conf.example  copia dell'esempio dei giochi da non congelare
#                                 (la spaces-nofreeze.conf attiva NON viene mai
#                                 creata né toccata)
#   ~/.local/share/x-launcher/    cartella dei log della sessione
#
# Prudenza sui file dell'utente:
#   - un FILE normale preesistente (rc.xml/autostart personali) viene spostato in
#     <nome>.bak-<data>, mai cancellato;
#   - un SYMLINK che gia' punta a /opt e' lasciato com'e'; uno che punta ALTROVE
#     (tipicamente una copia di sviluppo) viene lasciato invariato e segnalato,
#     a meno di --relink-openbox — cosi' reinstallare in /opt non rompe un
#     ambiente di sviluppo.
# La sessione in sé è quella fornita dal pacchetto openbox (voce "Openbox" nel
# greeter): qui NON si installa nessun .desktop in xsessions.
# -------------------------------------------------------------
setup_openbox_session() {
  local user="${SUDO_USER:-}" home group
  if [ -z "$user" ] || [ "$user" = "root" ]; then
    echo "[INSTALL] Sessione Openbox: utente reale non determinabile (SUDO_USER) — configurazione utente saltata."
    echo "[INSTALL]   Per farla a mano: mkdir -p ~/.config/openbox && ln -s ${INSTALL_DIR}/openbox/{rc.xml,autostart,spaces-ctl} ~/.config/openbox/"
    return 0
  fi
  home="${INSTALL_USER_HOME:-$(getent passwd "$user" | cut -d: -f6)}"
  if [ -z "$home" ] || [ ! -d "$home" ]; then
    echo "[INSTALL] Sessione Openbox: home di ${user} non trovata — configurazione utente saltata."
    return 0
  fi
  group="$(id -gn "$user" 2>/dev/null || echo "$user")"
  _as_user() { if [ "$(id -u)" = 0 ]; then sudo -u "$user" "$@"; else "$@"; fi; }

  echo "[INSTALL] Sessione Openbox: preparo cartelle e symlink per ${user} (${home})..."
  _as_user mkdir -p "$home/.config/openbox" "$home/.config/x-launcher" "$home/.local/share/x-launcher"

  local name src dst cur bak
  for name in rc.xml autostart spaces-ctl; do
    src="$LINK_DIR/openbox/$name"
    dst="$home/.config/openbox/$name"
    if [ ! -e "$src" ]; then
      echo "[INSTALL]   ⚠ manca $src — ${name} non collegato."
      continue
    fi
    if [ -L "$dst" ]; then
      cur="$(readlink "$dst")"
      if [ "$cur" = "$src" ]; then
        echo "[INSTALL]   ok   $dst -> $src"
      elif [ "$RELINK_OPENBOX" = 1 ] || [ "$DEVEL" = 1 ]; then
        _as_user ln -sfn "$src" "$dst"
        echo "[INSTALL]   ripuntato $dst: $cur -> $src"
      elif [ -t 0 ] && [ -t 1 ]; then
        # v3.0.1-Mars — in un terminale si chiede, invece di lasciare il link alla copia di sviluppo
        local _ans=""
        read -rp "[INSTALL]   $dst punta a $cur (non è /opt: copia di sviluppo?). Ripuntarlo a $src? [S/n] " _ans || _ans=""
        if [[ "$_ans" =~ ^[Nn]$ ]]; then
          echo "[INSTALL]   lasciato $dst -> $cur"
        else
          _as_user ln -sfn "$src" "$dst"
          echo "[INSTALL]   ripuntato $dst: $cur -> $src"
        fi
      else
        echo "[INSTALL]   lasciato $dst -> $cur (non è /opt: copia di sviluppo?). Per ripuntarlo a /opt: sudo ./install.sh --relink-openbox"
      fi
      continue
    fi
    if [ -e "$dst" ]; then
      bak="$dst.bak-$(date +%Y%m%d-%H%M%S)"
      _as_user mv "$dst" "$bak"
      echo "[INSTALL]   backup del file esistente: $bak"
    fi
    _as_user ln -s "$src" "$dst"
    echo "[INSTALL]   creato $dst -> $src"
  done

  if [ -f "$INSTALL_DIR/openbox/shell-display.conf.example" ]; then
    _as_user cp -f "$INSTALL_DIR/openbox/shell-display.conf.example" "$home/.config/x-launcher/shell-display.conf.example"
    if [ -f "$home/.config/x-launcher/shell-display.conf" ]; then
      echo "[INSTALL]   shell-display.conf esistente: non toccato (esempio aggiornato in shell-display.conf.example)"
    else
      echo "[INSTALL]   nessuna shell-display.conf: layout monitor in automatico (esempio in ~/.config/x-launcher/shell-display.conf.example)"
    fi
  fi

  if [ -f "$INSTALL_DIR/openbox/spaces-nofreeze.conf.example" ]; then
    _as_user cp -f "$INSTALL_DIR/openbox/spaces-nofreeze.conf.example" "$home/.config/x-launcher/spaces-nofreeze.conf.example"
    if [ -f "$home/.config/x-launcher/spaces-nofreeze.conf" ]; then
      echo "[INSTALL]   spaces-nofreeze.conf esistente: non toccato (esempio aggiornato in spaces-nofreeze.conf.example)"
    else
      echo "[INSTALL]   congelamento dei giochi attivo per tutti (esclusioni: copia ~/.config/x-launcher/spaces-nofreeze.conf.example in spaces-nofreeze.conf)"
    fi
  fi

  # v3.3.17-Mars — variabili della sessione (~/.config/openbox/environment, letto da openbox-session).
  # L'esempio si aggiorna sempre; il file attivo si crea dall'esempio SOLO se non esiste (le righe
  # attive dell'esempio sono i valori predefiniti, quindi non cambia il comportamento). Un environment
  # esistente non viene mai toccato: si segnalano soltanto le variabili nuove che non contiene.
  local ob_env="$home/.config/openbox/environment" ob_ex="$INSTALL_DIR/openbox/environment.example"
  if [ -f "$ob_ex" ]; then
    _as_user cp -f "$ob_ex" "$home/.config/openbox/environment.example"
    if [ -e "$ob_env" ] || [ -L "$ob_env" ]; then
      local newvars="" v
      for v in $(grep -oE '^#? ?export [A-Z_]+=' "$ob_ex" | sed -E 's/^#? ?export //; s/=$//' | sort -u); do
        grep -qE "^[[:space:]]*#?[[:space:]]*export[[:space:]]+${v}=" "$ob_env" 2>/dev/null || newvars="$newvars $v"
      done
      echo "[INSTALL]   environment esistente: non toccato (esempio aggiornato in ~/.config/openbox/environment.example)"
      if [ -n "$newvars" ]; then
        echo "[INSTALL]   ℹ variabili disponibili non presenti nel tuo environment (default già attivi, servono solo per cambiarli):"
        echo "[INSTALL]    ${newvars}"
      fi
    else
      _as_user cp "$ob_ex" "$ob_env"
      echo "[INSTALL]   creato $ob_env (valori predefiniti; le opzioni facoltative sono commentate)"
    fi
  else
    echo "[INSTALL]   ⚠ manca $ob_ex — environment di Openbox non installato."
  fi

  # Dipendenze della sessione: solo avvisi, mai bloccanti.
  local missing="" t
  for t in openbox wmctrl xdotool xrandr python3; do
    command -v "$t" &>/dev/null || missing="$missing $t"
  done
  if [ -n "$missing" ]; then
    echo "[INSTALL]   ⚠ Mancano per la sessione Openbox:${missing}"
    echo "[INSTALL]     Arch:   sudo pacman -S openbox wmctrl xdotool xorg-xrandr"
    echo "[INSTALL]     Debian: sudo apt install openbox wmctrl xdotool x11-xserver-utils"
  fi
  # v3.3.17-Mars — screenshot, clip, sezione Multimedia e filigrana: solo avvisi, mai bloccanti
  local mmissing=""
  for t in gpu-screen-recorder ffmpeg ffprobe; do
    command -v "$t" &>/dev/null || mmissing="$mmissing $t"
  done
  command -v magick &>/dev/null || command -v convert &>/dev/null || mmissing="$mmissing magick"
  # v3.4.27-Mars — presentazioni: filtri di ffmpeg usati dal generatore e cartella Musica (solo avvisi)
  if command -v ffmpeg &>/dev/null; then
    local ff fmiss=""
    ff="$(ffmpeg -hide_banner -filters 2>/dev/null)"
    for t in xfade zoompan drawtext gblur; do
      printf '%s\n' "$ff" | grep -qE "^ [^ ]+ +${t} " || fmiss="$fmiss $t"
    done
    [ -z "$fmiss" ] || echo "[INSTALL]   ⚠ ffmpeg senza i filtri delle presentazioni:${fmiss} (drawtext richiede ffmpeg con libfreetype; xfade da ffmpeg 4.3)"
  fi
  command -v xdg-user-dir &>/dev/null || echo "[INSTALL]   ℹ xdg-user-dir assente (pacchetto xdg-user-dirs): le presentazioni cercano la musica in ~/.config/user-dirs.dirs, ~/Musica o ~/Music"
  if [ -n "$mmissing" ]; then
    echo "[INSTALL]   ⚠ Mancano per screenshot, clip e Multimedia:${mmissing}"
    echo "[INSTALL]     Arch:   sudo pacman -S gpu-screen-recorder ffmpeg imagemagick"
    echo "[INSTALL]     Debian: sudo apt install ffmpeg imagemagick  (gpu-screen-recorder: dai sorgenti, https://git.dec05eba.com/gpu-screen-recorder)"
  fi
  if [ ! -f /usr/share/xsessions/openbox.desktop ]; then
    echo "[INSTALL]   ⚠ /usr/share/xsessions/openbox.desktop assente: la voce \"Openbox\" non comparirà nel greeter finché non installi il pacchetto openbox."
  fi
  if [ ! -x "$LINK_DIR/.venv-tray/bin/python3" ]; then
    echo "[INSTALL]   ⚠ ${LINK_DIR}/.venv-tray assente: esegui ./build.sh compile prima di installare (tray.py e spaces.py girano con quel python)."
  elif [ -f "$LINK_DIR/overlay.py" ]; then
    # v3.0.1-Mars — overlay degli spazi: solo avviso (senza, Select + D-pad cambia spazio direttamente)
    if (cd "$LINK_DIR" && "$LINK_DIR/.venv-tray/bin/python3" -c 'import overlay; assert overlay.HAVE_PIL and overlay.HAVE_XLIB' &>/dev/null); then
      echo "[INSTALL]   overlay degli spazi: pronto (pillow + python-xlib nel venv)"
    else
      echo "[INSTALL]   ⚠ overlay degli spazi non utilizzabile con il venv di ${INSTALL_DIR} (manca pillow o python-xlib?): esegui ./build.sh compile nella cartella del progetto e reinstalla. Nel frattempo Select + D-pad cambia spazio direttamente."
    fi
  else
    echo "[INSTALL]   ⚠ ${LINK_DIR}/overlay.py assente: nessun overlay degli spazi (cambio diretto)."
  fi
  # v4.0.41-Jupiter — precaricamento dei giochi: prewarm.py gira col python3 di sistema (solo libreria standard).
  if [ ! -f "$LINK_DIR/prewarm.py" ]; then
    echo "[INSTALL]   ⚠ ${LINK_DIR}/prewarm.py assente: nessun precaricamento dei giochi."
  elif ! command -v python3 &>/dev/null; then
    echo "[INSTALL]   ⚠ python3 assente: il precaricamento dei giochi (prewarm.py) non partirà."
  else
    echo "[INSTALL]   precaricamento dei giochi: pronto (prewarm.py, interruttore nel Gestore dei Processi)"
  fi
}

# Disinstallazione: toglie solo i symlink dell'utente che puntano a /opt/x-launcher/openbox.
# File normali, backup e ~/.config/x-launcher (contiene scelte dell'utente) restano.
cleanup_openbox_session() {
  local user="${SUDO_USER:-}" home name dst cur
  [ -n "$user" ] && [ "$user" != "root" ] || return 0
  home="${INSTALL_USER_HOME:-$(getent passwd "$user" | cut -d: -f6)}"
  [ -n "$home" ] && [ -d "$home/.config/openbox" ] || return 0
  for name in rc.xml autostart spaces-ctl; do
    dst="$home/.config/openbox/$name"
    if [ -L "$dst" ]; then
      cur="$(readlink "$dst")"
      case "$cur" in
        "$INSTALL_DIR"/openbox/*) rm -f "$dst"; echo "[INSTALL] Rimosso symlink $dst" ;;
        # v3.2.2-dev.1 — link creati con --devel: puntano a una copia di sviluppo (cartella con kiosk-launch.sh)
        */openbox/"$name") if [ -f "${cur%/openbox/*}/kiosk-launch.sh" ]; then rm -f "$dst"; echo "[INSTALL] Rimosso symlink di sviluppo $dst"; fi ;;
      esac
    fi
  done
}

# -------------------------------------------------------------
# v3.4.32-dev.3 — scheduler BFQ per i dischi meccanici (CHANGELOG-22).
#
# Il precaricamento dei giochi legge in anticipo dal disco i pezzi di file che servono al
# lancio, con priorità di I/O minima (classe "idle") per non rallentare la Dashboard. Linux
# rispetta quella priorità SOLO con lo scheduler BFQ: con mq-deadline (il predefinito per i
# dischi rotativi) viene ignorata. La regola udev mette BFQ su tutti i dischi rotativi
# (ATTR{queue/rotational}=="1"), compreso quello di sistema se è un HDD; SSD e NVMe non cambiano.
# Il modulo bfq viene caricato a ogni avvio (modules-load.d) perché la regola possa applicarsi.
# --no-bfq non la installa e toglie quella eventualmente già presente; --uninstall la toglie.
# Togliendola, lo scheduler torna al predefinito al riavvio successivo.
# -------------------------------------------------------------
setup_io_scheduler() {
  echo ""
  echo "[INSTALL] Scheduler dei dischi meccanici: BFQ"
  echo "[INSTALL]   Il precaricamento dei giochi legge in anticipo dal disco i file che servono al lancio, con la"
  echo "[INSTALL]   priorità più bassa, così non rallenta la Dashboard. Linux rispetta quella priorità solo con lo"
  echo "[INSTALL]   scheduler BFQ, che sui dischi meccanici in genere migliora anche la reattività del sistema."
  echo "[INSTALL]   Vale per TUTTI i dischi rotativi (HDD), compreso quello di sistema; SSD e NVMe non cambiano."
  echo "[INSTALL]   File: ${IOSCHED_RULE} e ${IOSCHED_MODLOAD}"
  echo "[INSTALL]   Per non usarlo: sudo ./install.sh --no-bfq (toglie anche la regola già installata)."
  cat > "$IOSCHED_RULE" <<'RULE'
# X-Launcher (install.sh) — scheduler BFQ per i dischi rotativi: serve al precaricamento dei giochi,
# che legge con priorità di I/O "idle" (rispettata solo da BFQ). Per toglierlo: sudo ./install.sh --no-bfq
ACTION=="add|change", SUBSYSTEM=="block", ENV{DEVTYPE}=="disk", ATTR{queue/rotational}=="1", ATTR{queue/scheduler}="bfq"
RULE
  chmod 644 "$IOSCHED_RULE"
  echo "bfq" > "$IOSCHED_MODLOAD"
  chmod 644 "$IOSCHED_MODLOAD"
  modprobe bfq 2>/dev/null || true
  udevadm control --reload-rules 2>/dev/null || true
  udevadm trigger --subsystem-match=block --action=change 2>/dev/null || true
  udevadm settle 2>/dev/null || true
  local d found=0
  for d in /sys/block/*; do
    [ -r "$d/queue/rotational" ] && [ "$(cat "$d/queue/rotational")" = 1 ] || continue
    found=1
    if grep -q '\[bfq\]' "$d/queue/scheduler" 2>/dev/null; then
      echo "[INSTALL]   $(basename "$d"): $(cat "$d/queue/scheduler")  ✓"
    else
      echo "[INSTALL]   ⚠ $(basename "$d"): $(cat "$d/queue/scheduler" 2>/dev/null) — BFQ non attivo (si applicherà al prossimo avvio; se 'bfq' non compare nell'elenco, il kernel non lo offre)"
    fi
  done
  [ "$found" = 1 ] || echo "[INSTALL]   Nessun disco rotativo collegato adesso: la regola si applicherà quando ce ne sarà uno."
}

remove_io_scheduler() {
  if [ -f "$IOSCHED_RULE" ] || [ -f "$IOSCHED_MODLOAD" ]; then
    rm -f "$IOSCHED_RULE" "$IOSCHED_MODLOAD"
    udevadm control --reload-rules 2>/dev/null || true
    echo "[INSTALL] Regola dello scheduler BFQ rimossa: i dischi tornano allo scheduler predefinito al prossimo riavvio."
  fi
}

if [ "$EUID" -ne 0 ]; then
  echo "[INSTALL] Questo script richiede sudo (scrive in /opt, /usr/local/bin, /usr/share/wayland-sessions)."
  echo "[INSTALL] Riprova con: sudo ./install.sh"
  exit 1
fi

if [ "$UNINSTALL" = 1 ]; then
  echo "[INSTALL] Rimozione di X-Launcher da /opt..."
  cleanup_openbox_session
  rm -rf "$INSTALL_DIR"
  [ -L "$DEVEL_ALIAS" ] && rm -f "$DEVEL_ALIAS"
  rm -f "$BIN_LINK"
  rm -f "$SPACES_CTL_LINK"
  rm -f "$KIOSK_SESSION_FILE"
  rm -f "$XLAUNCH_DESKTOP_FILE"
  update-desktop-database /usr/share/applications 2>/dev/null || true
  remove_io_scheduler
  echo "[INSTALL] Rimosso. Le impostazioni utente in ~/.local/share/x-launcher NON sono state toccate (sono per-utente, non riguardano l'installazione globale)."
  exit 0
fi

# v3.2.12-Mars — --devel: collegamento a nome fisso verso la cartella di sviluppo (vedi intestazione).
# Un collegamento gia' presente viene solo ripuntato; un file o una cartella vera con quel nome no.
if [ "$DEVEL" = 1 ]; then
  if [ -e "$DEVEL_ALIAS" ] && [ ! -L "$DEVEL_ALIAS" ]; then
    echo "[INSTALL] --devel: ${DEVEL_ALIAS} esiste e non è un collegamento — non lo tocco. Rimuovilo a mano e riprova."
    exit 2
  fi
  ln -sfn "$PROJECT_DIR" "$DEVEL_ALIAS"
  echo "[INSTALL] --devel: ${DEVEL_ALIAS} → ${PROJECT_DIR}"
fi

if [ ! -d "$PROJECT_DIR/dist" ]; then
  echo "[INSTALL] dist/ non trovata in ${PROJECT_DIR} — esegui prima ./build.sh compile."
  exit 1
fi

# v3.4.27-Mars — brani dei template standard delle presentazioni (assets/slideshow-templates/<id>/,
# campo "music" di template.json). Non viaggiano nel pacchetto del codice (licenze: vedi CREDITS.md):
#  1. se un brano manca nel progetto, si cerca nella cartella Musica dell'utente (xdg-user-dir MUSIC,
#     poi ~/Musica e ~/Music, sottocartelle comprese) un file il cui nome, ridotto a lettere e cifre,
#     contiene quello atteso («Hero Immortal.mp3» → hero_immortal.mp3) e lo si copia nel progetto;
#  2. rsync non cancella da /opt i brani già presenti (--filter 'P'), anche se il progetto non li ha;
#  3. dopo la copia, avviso per i template rimasti senza brano (funzionano lo stesso, senza musica).
slideshow_music_fill() {
  local user="${SUDO_USER:-}" home mdir
  [ -n "$user" ] && [ "$user" != root ] || return 0
  home="$(getent passwd "$user" | cut -d: -f6)"
  [ -d "$home" ] || return 0
  mdir="$(sudo -u "$user" xdg-user-dir MUSIC 2>/dev/null || true)"
  [ -n "$mdir" ] && [ "$mdir" != "$home" ] && [ -d "$mdir" ] || mdir=""
  [ -n "$mdir" ] || { [ -d "$home/Musica" ] && mdir="$home/Musica"; } || true
  [ -n "$mdir" ] || { [ -d "$home/Music" ] && mdir="$home/Music"; } || true
  [ -n "$mdir" ] || return 0
  command -v python3 &>/dev/null || return 0
  XL_TPL_ROOT="$PROJECT_DIR/assets/slideshow-templates" XL_MUSIC_DIR="$mdir" python3 - <<'PY' | while IFS=$'\t' read -r src dst; do
import json, os, re
root = os.environ["XL_TPL_ROOT"]; mdir = os.environ["XL_MUSIC_DIR"]
norm = lambda s: re.sub(r"[^a-z0-9]", "", os.path.splitext(s)[0].lower())
files = []
for d, subs, names in os.walk(mdir):
    if d[len(mdir):].count(os.sep) >= 4: subs[:] = []
    files += [os.path.join(d, n) for n in names if re.search(r"\.(mp3|ogg|oga|opus|flac|m4a|wav)$", n, re.I)]
for tpl in sorted(os.listdir(root)) if os.path.isdir(root) else []:
    f = os.path.join(root, tpl, "template.json")
    try: music = json.load(open(f)).get("music")
    except Exception: continue
    if not isinstance(music, str) or "/" in music or os.path.exists(os.path.join(root, tpl, music)): continue
    want = norm(music)
    hit = next((p for p in sorted(files) if want and want in norm(os.path.basename(p)) and os.path.splitext(p)[1].lower() == os.path.splitext(music)[1].lower()), None)
    if hit: print(f"{hit}\t{os.path.join(root, tpl, music)}")
PY
    install -m 0644 -o "$user" -g "$(id -gn "$user")" "$src" "$dst" \
      && echo "[INSTALL] Presentazioni: brano «$(basename "$src")» copiato da ${mdir#$home/} in assets/slideshow-templates/$(basename "$(dirname "$dst")")/$(basename "$dst")"
  done
}
slideshow_music_fill

echo "[INSTALL] Copio il progetto in ${INSTALL_DIR}..."
# rsync preserva i permessi eseguibili degli script (.sh) e aggiorna solo i
# file cambiati su una reinstallazione successiva, invece di un cp -r pieno
# ogni volta — più adatto per ri-applicare aggiornamenti del progetto.
#
# v1.1.102-dev.1 — .env non vive più in $PROJECT_DIR (spostato in
# ~/.local/share/x-launcher/.env): l'esclusione resta solo come rete di
# sicurezza per chi avesse ancora un .env residuo nella vecchia posizione.
if command -v rsync &>/dev/null; then
  rsync -a --delete \
    --exclude='.git' \
    --exclude='.env' \
    --filter='P /assets/slideshow-templates/*/*.mp3' --filter='P /assets/slideshow-templates/*/*.ogg' \
    --filter='P /assets/slideshow-templates/*/*.opus' --filter='P /assets/slideshow-templates/*/*.flac' \
    --filter='P /assets/slideshow-templates/*/*.m4a' --filter='P /assets/slideshow-templates/*/*.wav' \
    "$PROJECT_DIR"/ "$INSTALL_DIR"/
else
  # Fallback se rsync non è disponibile: cp -r pieno (più lento, meno
  # incrementale, ma funziona ovunque senza dipendenze aggiuntive).
  cp -r "$PROJECT_DIR"/. "$INSTALL_DIR"/
  rm -rf "$INSTALL_DIR/.git" "$INSTALL_DIR/.env" 2>/dev/null || true
fi

# v3.2.0-Mars — controllo di temi e font (vedi intestazione): solo avvisi.
THEME_FILES_MISSING=""
for _t in dark light; do
  [ -f "$INSTALL_DIR/themes/${_t}.json" ] || THEME_FILES_MISSING="$THEME_FILES_MISSING themes/${_t}.json"
done
if [ -n "$THEME_FILES_MISSING" ]; then
  echo "[INSTALL] ⚠ Mancano i file dei temi:${THEME_FILES_MISSING} — l'overlay degli spazi userà la tavolozza interna (tema scuro)."
else
  echo "[INSTALL] Temi: themes/dark.json, themes/light.json"
fi
FONT_FILES_MISSING=""
for _f in Regular Italic Medium MediumItalic Bold BoldItalic Black BlackItalic LightItalic; do
  [ -f "$INSTALL_DIR/assets/fonts/NotoSans-${_f}.ttf" ] || FONT_FILES_MISSING="$FONT_FILES_MISSING NotoSans-${_f}.ttf"
done
if [ -n "$FONT_FILES_MISSING" ]; then
  echo "[INSTALL] ⚠ Font Noto Sans mancanti in ${PROJECT_DIR}/assets/fonts/:${FONT_FILES_MISSING}"
  echo "[INSTALL]   Dashboard e overlay useranno i font di sistema. Per completarli: ./setup-linux.sh (li copia dal pacchetto"
  echo "[INSTALL]   Noto Sans della distribuzione, su Arch noto-fonts), poi rilancia questo installer."
else
  echo "[INSTALL] Font: Noto Sans (9 file) in ${INSTALL_DIR}/assets/fonts/"
fi

# v3.4.27-Mars — brani dei template delle presentazioni: solo avviso (i template funzionano senza musica)
SS_MISSING=""
for _j in "$INSTALL_DIR"/assets/slideshow-templates/*/template.json; do
  [ -f "$_j" ] || continue
  _m="$(sed -n 's/.*"music"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$_j" | head -1)"
  [ -n "$_m" ] || continue
  [ -f "$(dirname "$_j")/$_m" ] || SS_MISSING="$SS_MISSING $(basename "$(dirname "$_j")")/$_m"
done
if [ -n "$SS_MISSING" ]; then
  echo "[INSTALL] ⚠ Presentazioni: template senza il loro brano (funzionano senza musica):${SS_MISSING}"
  echo "[INSTALL]   Copia i file in ${PROJECT_DIR}/assets/slideshow-templates/<template>/ con quei nomi (fonti e licenze in CREDITS.md)"
  echo "[INSTALL]   oppure mettili nella tua cartella Musica e rilancia: l'installer li trova da solo."
else
  echo "[INSTALL] Presentazioni: template standard con i loro brani"
fi

# Permessi: leggibile/eseguibile da tutti, scrivibile solo da root —
# coerente con "disponibile globalmente, impostazioni per-utente altrove".
#
# v2.2.19-dev.15 — BUG REALE CONFERMATO dall'utente: il vecchio
# `chmod -R go-w` toglie solo il bit di scrittura a gruppo/altri, non
# GARANTISCE che lettura/esecuzione siano presenti — se la sorgente
# aveva già permessi restrittivi (es. umask 077), il risultato restava
# leggibile dal solo root. Permessi ora impostati esplicitamente,
# indipendentemente da cosa avesse la sorgente.
chown -R root:root "$INSTALL_DIR"
find "$INSTALL_DIR" -type d -exec chmod 755 {} +
find "$INSTALL_DIR" -type f -exec chmod 644 {} +
chmod +x "$INSTALL_DIR"/*.sh
# v1.5.0-Venus — scripts/with-env.sh (nuovo, caricamento .env condizionale
# per npm run dev/start) non è coperto dal glob sopra, che guarda solo la
# radice del progetto. Non è strettamente necessario per il funzionamento
# (viene invocato via "bash scripts/with-env.sh ...", bash lo esegue anche
# senza bit +x) ma resta coerente con gli altri script del progetto.
[ -f "$INSTALL_DIR/scripts/with-env.sh" ] && chmod +x "$INSTALL_DIR/scripts/with-env.sh"
# v2.5.1-dev.5 — sessione Openbox "Shell": gli script in openbox/ non sono
# coperti dal glob sopra (solo radice). autostart e spaces-ctl vengono lanciati
# con "sh" e display.sh con "bash", quindi funzionerebbero anche senza, ma il
# bit +x li rende uguali agli altri script del progetto.
for _f in autostart display.sh spaces-ctl; do
  [ -f "$INSTALL_DIR/openbox/$_f" ] && chmod +x "$INSTALL_DIR/openbox/$_f"
done

echo "[INSTALL] Creo il symlink ${BIN_LINK} → ${LINK_DIR}/kiosk-launch.sh..."
ln -sf "$LINK_DIR/kiosk-launch.sh" "$BIN_LINK"
if [ -f "$LINK_DIR/openbox/spaces-ctl" ]; then
  echo "[INSTALL] Creo il symlink ${SPACES_CTL_LINK} → ${LINK_DIR}/openbox/spaces-ctl (controllo degli spazi da riga di comando)..."
  ln -sf "$LINK_DIR/openbox/spaces-ctl" "$SPACES_CTL_LINK"
fi

# v2.2.19-dev.1 — sessione Kiosk (Wayland/gamescope standalone). Il file
# .desktop NON va reso eseguibile (lezione della vecchia diagnosi Step 20:
# il bit eseguibile su xlauncher.desktop fu trovato come anomalia, non
# risolutiva ma comunque da evitare) — solo gamescope-session.sh lo è, già
# garantito dal chmod +x "*.sh" sopra.
echo "[INSTALL] Installo la sessione LightDM (Wayland/gamescope) in ${KIOSK_SESSION_FILE}..."
mkdir -p "$KIOSK_SESSION_DIR"
cp "$INSTALL_DIR/xlauncher-kiosk.desktop" "$KIOSK_SESSION_FILE"
# v3.2.2-dev.1 — --devel: l'Exec= della sessione punta al pacchetto locale
[ "$DEVEL" = 1 ] && sed -i "s|^Exec=${INSTALL_DIR}/|Exec=${LINK_DIR}/|" "$KIOSK_SESSION_FILE"

echo "[INSTALL] Registro il protocollo xlaunch:// in ${XLAUNCH_DESKTOP_FILE}..."
cp "$INSTALL_DIR/xlaunch-protocol.desktop" "$XLAUNCH_DESKTOP_FILE"
[ "$DEVEL" = 1 ] && sed -i "s|^Exec=${INSTALL_DIR}/|Exec=${LINK_DIR}/|" "$XLAUNCH_DESKTOP_FILE"
update-desktop-database /usr/share/applications 2>/dev/null || true

# xdg-mime default va eseguito dall'utente reale, non da root (scrive in
# ~/.config/mimeapps.list DELL'UTENTE CHE LO ESEGUE) — SUDO_USER è
# valorizzato automaticamente da sudo con l'utente che ha invocato lo
# script, non root stesso.
if [ -n "${SUDO_USER:-}" ] && command -v xdg-mime &>/dev/null; then
  echo "[INSTALL] Imposto ${SUDO_USER} come gestore predefinito di xlaunch:// (xdg-mime)..."
  sudo -u "$SUDO_USER" xdg-mime default xlaunch-protocol.desktop x-scheme-handler/xlaunch
elif ! command -v xdg-mime &>/dev/null; then
  echo "[INSTALL] xdg-mime non trovato — installa il pacchetto xdg-utils, poi esegui manualmente:"
  echo "[INSTALL]   xdg-mime default xlaunch-protocol.desktop x-scheme-handler/xlaunch"
else
  echo "[INSTALL] Impossibile determinare l'utente reale (SUDO_USER non impostato) — registra manualmente con:"
  echo "[INSTALL]   xdg-mime default xlaunch-protocol.desktop x-scheme-handler/xlaunch"
fi

# v3.4.32-dev.3 — scheduler BFQ per i dischi meccanici (vedi setup_io_scheduler).
if [ "$SKIP_BFQ" = 1 ]; then
  echo "[INSTALL] Scheduler BFQ: non installato (--no-bfq)."
  remove_io_scheduler
else
  setup_io_scheduler
fi

# v2.6.6-Mercury — cartelle e symlink della sessione Openbox "Shell" per l'utente reale.
if [ "$SKIP_OPENBOX" = 1 ]; then
  echo "[INSTALL] Sessione Openbox: configurazione utente saltata (--no-openbox)."
else
  setup_openbox_session
fi

echo ""
echo "[INSTALL] Completato."
if [ "$DEVEL" = 1 ]; then
  echo "[INSTALL] MODALITA' SVILUPPO (--devel): installato in ${INSTALL_DIR}, ma symlink, comandi e sessioni puntano a ${LINK_DIR} (→ ${PROJECT_DIR})."
  echo "[INSTALL]   Dopo ogni ./build.sh compile basta riavviare la sessione: non serve reinstallare. Per tornare alla stabile:"
  echo "[INSTALL]   dalla cartella della versione stabile: sudo ./install.sh --relink-openbox"
fi
echo "[INSTALL] - Avvio da riga di comando, qualunque cartella: x-launcher"
echo "[INSTALL] - Sessione Kiosk (Wayland/gamescope, senza desktop): selezionabile come 'X-Launcher Kiosk' dal menu sessioni alla schermata di login LightDM."
echo "[INSTALL] - Sessione Openbox 'Shell' (Xorg + Openbox, Dashboard e giochi in spazi separati; Select + D-pad per cambiare spazio): selezionabile come 'Openbox' dal greeter LightDM (richiede il pacchetto openbox). Comando di controllo: x-launcher-spaces state|next|prev|dashboard|switch N|clients|freeze on|off|status|thaw [scope]|overlay on|off|open|close|status. Select + D-pad apre l'overlay degli spazi e dei servizi (spegnerlo: X_LAUNCHER_SPACES_OVERLAY=0 in ~/.config/openbox/environment)."
echo "[INSTALL] - Temi Scuro/Chiaro (quick-menu → Cambia Tema): seguono anche l'overlay degli spazi; la scelta è in ~/.local/share/x-launcher/app.conf (theme=). Badge \"Modalità spazi\" nel quick-menu: solo con la copia di sviluppo (mostrarlo anche qui: X_LAUNCHER_SPACES_BADGE=1 in ~/.config/openbox/environment)."
echo "[INSTALL] - Link xlaunch://<id-gioco> (da browser, script esterni, altre integrazioni) ora avviano il gioco direttamente, aprendo la Dashboard nascosta in background se non è già in esecuzione."
echo "[INSTALL] - Per disinstallare: sudo ${INSTALL_DIR}/install.sh --uninstall (oppure rilancia questo script con --uninstall)"
echo ""
echo "[INSTALL] Integrazione Steam (opzionale, separata — richiede Steam già autenticato almeno una volta):"
echo "[INSTALL]   node ${INSTALL_DIR}/scripts/setup-steam-shortcut.cjs"
echo "[INSTALL]   Aggiunge X-Launcher come Non-Steam Game in Steam, con artwork dedicata."
