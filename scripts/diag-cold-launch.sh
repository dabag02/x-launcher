#!/usr/bin/env bash
# diag-cold-launch.sh — misura del lancio a freddo di un gioco con launcher condiviso + umu-run,
# per decidere come costruire il demone di precaricamento (ciclo CHANGELOG-22).
# Non tocca la Dashboard né il DB: legge solo la card del gioco dal daemon.
#
# Due modalità, scelte dalla card:
#   uri        gioco con launcher condiviso e ricetta URI (exe del launcher nell'executable path, URI
#              uplay:// o origin2:// negli argomenti): lo script lancia da sé umu-run con lo stesso
#              ambiente del backend, in uno scope xldiag-cold-*.
#   dashboard  ogni altro gioco Wine/Proton (o con --via-dashboard): il lancio lo fa la Dashboard stessa
#              (POST /api/launch), con runner, ambiente e scope xlauncher-game-* reali; lo script osserva.
# Le prove:
#   1 freddo        cache svuotata (drop_caches). Durante questa prova si costruisce anche il
#                   MANIFEST dei file realmente usati da launcher e gioco (diag-prewarm.py sample).
#   2 caldo         subito dopo, senza svuotare: è il tetto massimo di ciò che il precarico può dare.
#   3 caldo-noupd   come 2, con UMU_RUNTIME_UPDATE=0 (solo modalità uri).
#   4 precarico     cache svuotata, poi precarico del manifest ordinato per posizione sul disco,
#                   poi lancio: è quello che farebbe il demone. Se il manifest ha la fotografia delle
#                   pagine (prova 1 di questa versione), legge solo i pezzi di file letti davvero,
#                   anche dentro i file grandi; con un manifest vecchio legge i file interi.
# Fra una prova e l'altra launcher e gioco vengono chiusi (stop dello scope systemd).
#
# Per ogni prova: secondi fino al processo del launcher, al processo del gioco, alla prima finestra
# visibile del gioco e (con --mark) al momento in cui premi INVIO vedendo il menu principale;
# MiB letti dal disco del gioco, tempo di disco occupato e attesa I/O (PSI) durante il lancio.
#
# Uso (da SSH, con la sessione grafica attiva sull'HTPC e NESSUN gioco o launcher aperto):
#   ./scripts/diag-cold-launch.sh                      # Assassin's Creed Syndicate, tutte le prove
#   ./scripts/diag-cold-launch.sh --mark --title "Bioshock 2"   # gioco Wine, via Dashboard (prove 1,4)
#   ./scripts/diag-cold-launch.sh --mark               # + INVIO quando vedi il menu del gioco
#   ./scripts/diag-cold-launch.sh --only 1,2           # solo alcune prove
#   ./scripts/diag-cold-launch.sh --info               # solo informazioni di sistema, nessun lancio
#
# Opzioni:
#   --title TESTO        card del gioco da cercare per titolo (default: Syndicate)
#   --launcher ID        launcher condiviso (default: dalla card, altrimenti ubisoft-connect)
#   --game-exe NOME      processo del gioco (default: ACS.exe in modalità uri, l'exe della card altrimenti)
#   --via-dashboard      forza la modalità dashboard
#   --uri URI --exe PERCORSO --runner BUILD   forzano i valori invece di leggerli dal daemon
#   --watch SECONDI      tempo massimo di ogni prova (default 480: a freddo il menu arriva dopo i 4 minuti,
#                        e nella prova 1 la fotografia delle pagine va scattata AL MENU)
#   --settle SECONDI     senza --mark: attesa dopo la prima finestra prima di chiudere (default 25)
#   --budget-mb N        budget del precarico nella prova 4 (default: 25% della RAM, max 6144)
#   --max-file-mb N      file più grandi di così esclusi dal precarico (default 256)
#   --only LISTA         prove da eseguire, es. 1,4 (default: 1,2,3,4 in modalità uri, 1,4 in modalità
#                        dashboard; la 4 richiede il manifest della 1 di questa
#                        esecuzione o di una precedente: --manifest FILE)
#   --manifest FILE      manifest già costruito da usare per la prova 4
#   --mark               chiede INVIO quando vedi il menu principale (misura percepita)
#   --info               stampa solo le informazioni di sistema
# Variabili: XLAUNCHER_URL (default http://localhost:3000)
#
# Serve sudo (una volta, all'inizio) per svuotare la cache e leggere lo stato di spin-down del disco.
# Log e manifest in ~/.local/share/x-launcher/diag-cold/<data>/ — incolla qui il riepilogo finale.
#
# Ogni prova riporta anche la «fine caricamento stimata»: primo momento, almeno 20 s dopo la finestra,
# in cui il lancio legge dal disco meno di 4 MiB in 10 s. Va confrontata con il menu segnato (INVIO).
#
# Richiede: python3, curl, systemd-run; umu-run (modalità uri); facoltativi: xdotool, hdparm.

set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
HELPER="$HERE/diag-prewarm.py"
DAEMON_URL="${XLAUNCHER_URL:-http://localhost:3000}"
DATA_DIR="$HOME/.local/share/x-launcher"

XL_TOKEN_FILE="$DATA_DIR/api-token"
xl_curl() {
  local t=""
  [ -r "$XL_TOKEN_FILE" ] && t="$(tr -d '[:space:]' < "$XL_TOKEN_FILE" 2>/dev/null)"
  if [ -n "$t" ]; then
    curl -K <(printf 'header = "X-XLauncher-Token: %s"\n' "$t") "$@"
  else
    curl "$@"
  fi
}

TITLE="Syndicate"; LAUNCHER_ID=""; GAME_EXE=""; URI=""; EXE=""; RUNNER=""; VIA_DASH=0
WATCH=480; SETTLE=25; BUDGET_MB=""; MAX_FILE_MB=256; ONLY=""; MANIFEST=""; MARK=0; INFO_ONLY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --title) TITLE="${2:-}"; shift 2 ;;
    --launcher) LAUNCHER_ID="${2:-}"; shift 2 ;;
    --game-exe) GAME_EXE="${2:-}"; shift 2 ;;
    --uri) URI="${2:-}"; shift 2 ;;
    --exe) EXE="${2:-}"; shift 2 ;;
    --runner) RUNNER="${2:-}"; shift 2 ;;
    --watch) WATCH="${2:-480}"; shift 2 ;;
    --settle) SETTLE="${2:-25}"; shift 2 ;;
    --budget-mb) BUDGET_MB="${2:-}"; shift 2 ;;
    --max-file-mb) MAX_FILE_MB="${2:-256}"; shift 2 ;;
    --only) ONLY="${2:-}"; shift 2 ;;
    --manifest) MANIFEST="${2:-}"; shift 2 ;;
    --mark) MARK=1; shift ;;
    --via-dashboard) VIA_DASH=1; shift ;;
    --info) INFO_ONLY=1; shift ;;
    -h|--help) sed -n '2,/^# Richiede/p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opzione sconosciuta: $1 (usa --help)" >&2; exit 2 ;;
  esac
done

die() { echo "Errore: $*" >&2; exit 1; }
want() { case ",$ONLY," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }
now() { date +%s.%N; }
elapsed() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.1f", b-a}'; }

[ -f "$HELPER" ] || die "manca $HELPER (va nella stessa cartella scripts/)"
command -v python3 >/dev/null || die "python3 non trovato"
PY=(python3 -I "$HELPER")

OUT="$DATA_DIR/diag-cold/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
LOG="$OUT/diag.log"
exec > >(tee -a "$LOG") 2>&1

# ------------------------------------------------ ambiente della sessione grafica (anche da SSH)
import_session_env() {
  local pid="" kv name
  for name in openbox xfce4-session xfwm4; do
    pid="$(pgrep -u "$(id -u)" -x "$name" | head -1)"
    [ -n "$pid" ] && break
  done
  if [ -n "$pid" ] && [ -r "/proc/$pid/environ" ]; then
    while IFS= read -r -d '' kv; do
      case "$kv" in
        DISPLAY=*|XAUTHORITY=*|DBUS_SESSION_BUS_ADDRESS=*|XDG_RUNTIME_DIR=*|XDG_CURRENT_DESKTOP=*|XDG_SESSION_TYPE=*) export "${kv?}" ;;
      esac
    done < "/proc/$pid/environ"
    SESSION_NAME="$name (pid $pid)"
  else
    SESSION_NAME="non trovata"
  fi
  export DISPLAY="${DISPLAY:-:0}"
  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}"
}
import_session_env

# ------------------------------------------------ dati del gioco dalla card nel daemon
GAME_ID="diag"
if [ -z "$EXE" ] || [ -z "$URI" ] || [ -z "$RUNNER" ] || [ -z "$LAUNCHER_ID" ]; then
  GJSON="$(xl_curl -sf "${DAEMON_URL}/api/games?store=All" 2>/dev/null)" \
    || die "daemon non raggiungibile su ${DAEMON_URL} (usa --exe, --uri, --runner e --launcher per farne a meno)"
  FIELDS="$(printf '%s' "$GJSON" | python3 -I -c '
import json, re, sys
title = sys.argv[1].lower()
games = json.load(sys.stdin)
g = next((x for x in games if title in (x.get("title") or "").lower() and not (x.get("id") or "").endswith("-launcher")), None)
if not g:
    sys.exit(0)
lid = g.get("requiresLauncher") or ""
la = g.get("launchArgs") or ""
m = re.search(r"(uplay://\S+|origin2://\S+)", la)
lrun = ""
if lid:
    l = next((x for x in games if x.get("id") == lid + "-launcher"), None)
    if l:
        lrun = l.get("runner") or ""
print(g.get("id") or "")
print(g.get("title") or "")
print(g.get("executablePath") or "")
print(m.group(1).strip("\"'\''") if m else "")
print(g.get("runner") or lrun)
print(lid)
print(g.get("prefixPath") or "")
' "$TITLE")"
  [ -n "$FIELDS" ] || die "nessuna card con \"$TITLE\" nel titolo"
  GAME_ID="$(sed -n 1p <<<"$FIELDS")"; GAME_TITLE="$(sed -n 2p <<<"$FIELDS")"
  [ -n "$EXE" ] || EXE="$(sed -n 3p <<<"$FIELDS")"
  [ -n "$URI" ] || URI="$(sed -n 4p <<<"$FIELDS")"
  [ -n "$RUNNER" ] || RUNNER="$(sed -n 5p <<<"$FIELDS")"
  [ -n "$LAUNCHER_ID" ] || LAUNCHER_ID="$(sed -n 6p <<<"$FIELDS")"
  CARD_PREFIX="$(sed -n 7p <<<"$FIELDS")"
fi
GAME_TITLE="${GAME_TITLE:-$TITLE}"
EXE="${EXE/#\~/$HOME}"
[ -n "$EXE" ] || die "executable path della card vuoto (usa --exe)"
UMU_BIN="$(command -v umu-run || true)"
UMU_ROOT="$HOME/.local/share/umu"
PROTON_DIR=""
for d in "$HOME/.steam/steam/steamapps/common/$RUNNER" "$HOME/.local/share/Steam/steamapps/common/$RUNNER" \
         "$HOME/.local/share/Steam/compatibilitytools.d/$RUNNER"; do
  [ -n "$RUNNER" ] && [ -x "$d/proton" ] && { PROTON_DIR="$(realpath "$d")"; break; }
done
if [ "$VIA_DASH" = 0 ] && [ -n "$URI" ]; then MODE=uri; else MODE=dashboard; fi
[ -n "$ONLY" ] || { [ "$MODE" = uri ] && ONLY="1,2,3,4" || ONLY="1,4"; }

if [ "$MODE" = uri ]; then
  LAUNCHER_ID="${LAUNCHER_ID:-ubisoft-connect}"
  GAME_EXE="${GAME_EXE:-ACS.exe}"
  BASE="$DATA_DIR/shared-launchers/$LAUNCHER_ID/prefix"
  PFX="$BASE/pfx"
  [ -d "$PFX" ] || die "prefix condivisa non trovata: $PFX"
  [ -n "$RUNNER" ] || die "build Proton sconosciuta (usa --runner)"
  [ -n "$PROTON_DIR" ] || die "build Proton \"$RUNNER\" non trovata nelle cartelle di Steam"
  GAME_ROOT="$(dirname "$EXE")"
else
  case "$RUNNER" in
    "Steam Native"|"Web Stream") die "runner \"$RUNNER\": il precarico riguarda i giochi Wine/Proton" ;;
  esac
  GAME_EXE="${GAME_EXE:-$(basename "$EXE")}"
  # Prefix solo indicativa (informazioni e alberi): quella vera la legge il campionatore dai processi.
  if [ -n "${CARD_PREFIX:-}" ]; then PFX="${CARD_PREFIX/#\~/$HOME}"
  elif [ -n "$PROTON_DIR" ]; then PFX="$HOME/.local/share/proton-prefixes/$GAME_ID"
  else PFX="$HOME/.local/share/wineprefixes/$GAME_ID"; fi
  [ -d "$PFX/pfx" ] && PFX="$PFX/pfx"
  # Cartella del gioco: ~/Games/<Store>/<gioco> se l'exe sta lì sotto, altrimenti due livelli sopra l'exe.
  case "$EXE" in
    "$HOME/Games/"*) rel="${EXE#"$HOME/Games/"}"; GAME_ROOT="$HOME/Games/$(cut -d/ -f1-2 <<<"$rel")" ;;
    *) GAME_ROOT="$(dirname "$(dirname "$EXE")")" ;;
  esac
  SID="$(sed 's/[^A-Za-z0-9_.-]/-/g' <<<"$GAME_ID")"
fi

# ------------------------------------------------ informazioni di sistema
dev_of() {   # disco fisico (sdX) che contiene il percorso
  local src pk
  src="$(findmnt -n -o SOURCE -T "$1" 2>/dev/null | sed 's/\[.*//')"
  [ -b "$src" ] || { echo ""; return; }
  pk="$(lsblk -no PKNAME "$src" 2>/dev/null | head -1)"
  [ -n "$pk" ] && echo "$pk" || basename "$src"
}
size_of() { du -sh --apparent-size "$1" 2>/dev/null | cut -f1; }
count_of() { find "$1" -type f 2>/dev/null | wc -l; }

echo "=== diag-cold-launch ($(date '+%F %T')) ==="
echo "gioco      : $GAME_TITLE (card $GAME_ID), processo $GAME_EXE"
echo "modalità   : $MODE (prove $ONLY)"
if [ "$MODE" = uri ]; then
  echo "launcher   : $LAUNCHER_ID — $EXE"
  echo "uri        : $URI"
else
  echo "eseguibile : $EXE"
  echo "cartella   : $GAME_ROOT"
fi
echo "runner     : $RUNNER — ${PROTON_DIR:-(non Proton)}"
echo "umu-run    : ${UMU_BIN:-NON TROVATO} $( [ -n "$UMU_BIN" ] && "$UMU_BIN" --version 2>/dev/null | head -1 )"
echo "prefix     : $PFX"
echo "sessione   : $SESSION_NAME, DISPLAY=$DISPLAY"
echo "output     : $OUT"
echo
echo "--- memoria"
grep -E '^(MemTotal|MemAvailable|Cached|SwapTotal|SwapFree):' /proc/meminfo | sed 's/^/  /'
echo
echo "--- dischi"
lsblk -o NAME,TRAN,ROTA,SIZE,FSTYPE,MODEL,MOUNTPOINTS 2>/dev/null | sed 's/^/  /'
echo
echo "--- dove stanno i pezzi del lancio"
declare -A PART=( [home]="$HOME" [progetto]="$HERE/.." [x-launcher-data]="$DATA_DIR" [prefix]="$PFX"
                  [gioco]="$GAME_ROOT" [runner]="${PROTON_DIR:-/nonexistent}" [umu-runtime]="$UMU_ROOT" )
for k in home progetto x-launcher-data prefix gioco runner umu-runtime; do
  p="${PART[$k]}"; [ -e "$p" ] || { printf '  %-16s (assente) %s\n' "$k" "$p"; continue; }
  printf '  %-16s %-6s %-8s disco=%-6s %s\n' "$k" "$(findmnt -n -o FSTYPE -T "$p")" \
    "$( [ "$k" = home ] || [ "$k" = progetto ] || [ "$k" = x-launcher-data ] && echo "" || size_of "$p")" "$(dev_of "$p")" "$(realpath "$p")"
done
for k in runner umu-runtime gioco; do
  p="${PART[$k]}"; [ -d "$p" ] && printf '  file in %-12s %s\n' "$k:" "$(count_of "$p")"
done
printf '  file in %-12s %s\n' "prefix/windows:" "$(count_of "$PFX/drive_c/windows")"
ls -la "$PFX"/*.reg 2>/dev/null | awk '{printf "  registro %-12s %s byte\n", $NF, $5}' | sed "s|$PFX/||"
echo

GDEV="$(dev_of "$EXE")"
echo "--- disco del launcher/gioco: ${GDEV:-?}"
if [ -n "$GDEV" ] && [ -d "/sys/block/$GDEV" ]; then
  echo "  scheduler     : $(cat "/sys/block/$GDEV/queue/scheduler")"
  echo "  rotational    : $(cat "/sys/block/$GDEV/queue/rotational")"
  echo "  read_ahead_kb : $(cat "/sys/block/$GDEV/queue/read_ahead_kb")"
  echo "  max_sectors_kb: $(cat "/sys/block/$GDEV/queue/max_sectors_kb")"
  USBDEV="$(readlink -f "/sys/block/$GDEV/device" | grep -oE '/usb[0-9]+/[0-9]+-[0-9.]+' | tail -1)"
  if [ -n "$USBDEV" ]; then
    UP="/sys/bus/usb/devices/${USBDEV##*/}"
    echo "  USB           : ${USBDEV##*/} $(cat "$UP/product" 2>/dev/null) — velocità $(cat "$UP/speed" 2>/dev/null) Mb/s"
    echo "  autosuspend   : power/control=$(cat "$UP/power/control" 2>/dev/null) delay_ms=$(cat "$UP/power/autosuspend_delay_ms" 2>/dev/null)"
    UIF="$(ls -d "$UP"/*:1.0 2>/dev/null | head -1)"
    echo "  driver        : $(basename "$(readlink -f "$UIF/driver" 2>/dev/null)" 2>/dev/null)  (uas = UAS, usb-storage = BOT)"
  fi
fi
echo

NEED_SUDO=0; { want 1 || want 4; } && [ "$INFO_ONLY" = 0 ] && NEED_SUDO=1
if [ "$NEED_SUDO" = 1 ] || command -v hdparm >/dev/null; then
  echo "(sudo serve per svuotare la cache e leggere lo spin-down del disco)"
  sudo -v || die "sudo necessario"
fi
if command -v hdparm >/dev/null && [ -n "$GDEV" ]; then
  echo "--- spin-down (hdparm, può non passare attraverso il bridge USB)"
  sudo -n hdparm -C "/dev/$GDEV" 2>&1 | sed 's/^/  /' | tail -2
  sudo -n hdparm -B "/dev/$GDEV" 2>&1 | sed 's/^/  /' | tail -1
  echo
fi
[ "$INFO_ONLY" = 1 ] && { echo "Log: $LOG"; exit 0; }

# ------------------------------------------------ controlli prima delle prove
command -v systemd-run >/dev/null || die "systemd-run non trovato"
[ "$MODE" = dashboard ] || [ -n "$UMU_BIN" ] || die "umu-run non trovato"
systemctl --user show-environment >/dev/null 2>&1 || die "systemctl --user non raggiungibile (sessione grafica attiva?)"
HAVE_XDO=0; command -v xdotool >/dev/null && xdotool getmouselocation >/dev/null 2>&1 && HAVE_XDO=1
[ "$HAVE_XDO" = 1 ] || echo "(xdotool assente o senza accesso a DISPLAY=$DISPLAY: niente misura della prima finestra)"

# Processi della prefix: Proton imposta WINEPREFIX con la barra finale (".../pfx/"), umu-run senza —
# vanno accettate entrambe le forme. Gli errori di lettura di environ (processi di root) sono taciuti.
prefix_pids() {
  local p
  for p in /proc/[0-9]*; do
    { tr '\0' '\n' < "$p/environ"; } 2>/dev/null \
      | grep -qxF -e "WINEPREFIX=$PFX" -e "WINEPREFIX=$PFX/" && echo "${p#/proc/}"
  done
}
# Processi dello scope corrente ($CUR_SCOPE, senza suffisso): letti dal cgroup, come fa il backend.
CUR_SCOPE=""
scope_pids() {
  local cg
  [ -n "$CUR_SCOPE" ] || return 0
  cg="$(systemctl --user show -p ControlGroup --value "$CUR_SCOPE.scope" 2>/dev/null)"
  [ -n "$cg" ] && [ -d "/sys/fs/cgroup$cg" ] && find "/sys/fs/cgroup$cg" -name cgroup.procs -exec cat {} + 2>/dev/null
}
# PID il cui eseguibile Windows è $1: nome breve (/proc/pid/comm, max 15 caratteri, come lo imposta
# Wine) oppure primo argomento della riga di comando che finisce con quel nome. Solo fra i processi
# dello scope (ripiego: processi della prefix), mai in tutto il sistema (niente falsi positivi da
# umu-run <exe>). Leggero: il cgroup al posto di una scansione di /proc a ogni giro dell'osservatore.
exe_pids() {
  local name="$1" short pid comm arg0
  short="${name:0:15}"
  local pids; pids="$(scope_pids)"
  [ -n "$pids" ] || pids="$(prefix_pids)"   # ripiego (scansione di /proc, più pesante)
  sort -un <<<"$pids" | while read -r pid; do
    [ -n "$pid" ] || continue
    comm="$(cat "/proc/$pid/comm" 2>/dev/null)" || continue
    if [ "${comm,,}" = "${short,,}" ]; then echo "$pid"; continue; fi
    arg0="$({ tr '\0' '\n' < "/proc/$pid/cmdline"; } 2>/dev/null | head -1)"
    arg0="${arg0//\\//}"
    arg0="${arg0##*/}"
    [ -n "$arg0" ] && [ "${arg0,,}" = "${name,,}" ] && echo "$pid"
  done | sort -un
}
game_pids() { exe_pids "$GAME_EXE"; }
launcher_pids() { [ "$MODE" = uri ] && exe_pids "$(basename "$EXE")"; }

if [ "$MODE" = uri ] && [ -n "$(prefix_pids)" ]; then
  die "ci sono già processi nella prefix di $LAUNCHER_ID ($(prefix_pids | tr '\n' ' ')): chiudi launcher e giochi e riprova"
fi
game_scope() { systemctl --user list-units --plain --no-legend "xlauncher-game-${SID}-*" 2>/dev/null | awk '{print $1}' | head -1 | sed 's/\.scope$//'; }
if [ "$MODE" = dashboard ] && [ -n "$(game_scope)" ]; then
  die "$GAME_TITLE risulta già aperto ($(game_scope)): chiudilo e riprova"
fi
LEFT="$(systemctl --user list-units --plain --no-legend 'xldiag-cold-*' 2>/dev/null | awk '{print $1}')"
[ -z "$LEFT" ] || die "scope di prove precedenti ancora attivi: $LEFT — chiudili con: systemctl --user stop 'xldiag-cold-*'"

[ -n "$BUDGET_MB" ] || BUDGET_MB="$(awk '/^MemTotal:/{b=int($2/1024/4); if (b>6144) b=6144; print b}' /proc/meminfo)"

drop_caches() {
  echo "[$(date +%T)] svuoto la page cache (sync + drop_caches=3)…"
  sync
  echo 3 | sudo tee /proc/sys/vm/drop_caches >/dev/null || die "drop_caches non riuscito"
  sleep 3
}

disk_stat() {   # settori letti, io_ticks(ms)
  [ -n "$GDEV" ] && [ -r "/sys/block/$GDEV/stat" ] && awk '{print $3, $10}' "/sys/block/$GDEV/stat" || echo "0 0"
}
psi_io() { awk '/^some/{for(i=1;i<=NF;i++) if($i ~ /^total=/){sub("total=","",$i); print $i}}' /proc/pressure/io 2>/dev/null || echo 0; }

close_all() {
  local scope="$1" left
  echo "[$(date +%T)] chiudo $( [ "$MODE" = uri ] && echo "launcher e gioco" || echo "il gioco") ($scope.scope)…"
  if [ "$MODE" = dashboard ]; then
    # come il Gestore dei processi della Dashboard (scongela e chiude lo scope)
    xl_curl -s -X POST "${DAEMON_URL}/api/process-manager/${scope}/kill" >/dev/null 2>&1 \
      || systemctl --user stop "$scope.scope" 2>/dev/null
  else
    systemctl --user stop "$scope.scope" 2>&1 | sed 's/^/  /'
  fi
  for _ in $(seq 1 30); do
    if ! systemctl --user is-active -q "$scope.scope" 2>/dev/null; then
      [ "$MODE" = dashboard ] || [ -z "$(prefix_pids)" ] && break
    fi
    sleep 1
  done
  if systemctl --user is-active -q "$scope.scope" 2>/dev/null; then
    echo "  scope ancora attivo: stop e kill dei processi rimasti"
    systemctl --user stop "$scope.scope" 2>/dev/null
    scope_pids | xargs -r kill -9 2>/dev/null
    sleep 2
  fi
  if [ "$MODE" = uri ]; then
    left="$(prefix_pids | tr '\n' ' ')"
    if [ -n "$left" ]; then
      echo "  processi ancora nella prefix: $left — wineserver -k"
      WINEPREFIX="$PFX" "$PROTON_DIR/files/bin/wineserver" -k 2>/dev/null
      sleep 5
      left="$(prefix_pids | tr '\n' ' ')"
      if [ -n "$left" ]; then
        echo "  ancora vivi, kill -9: $left"
        prefix_pids | xargs -r kill -9 2>/dev/null
        sleep 2
      fi
    fi
    left="$(prefix_pids | tr '\n' ' ')"
    [ -z "$left" ] || die "non riesco a chiudere i processi della prefix ($left): fermo le prove"
  fi
  systemctl --user is-active -q "$scope.scope" 2>/dev/null && die "non riesco a chiudere $scope.scope: fermo le prove"
  echo "  tutto chiuso."
  CUR_SCOPE=""
  sleep 5
}

declare -a RESULTS=()
# Alberi fotografati per intero al menu e scanditi per i metadati. Modalità uri: runner, runtime di umu,
# prefix completa (launcher e gioco compresi), ~/.cache. Modalità dashboard: prefix e runner letti dai
# processi del lancio (radici del manifest), cartella del gioco, ~/.cache, runtime di umu se usato.
TREE_ROOTS=(); META_ROOTS=()
set_roots() {   # $1 = manifest (solo modalità dashboard)
  local r
  if [ "$MODE" = uri ]; then
    TREE_ROOTS=(--root "$PROTON_DIR" --root "$UMU_ROOT" --root "$PFX" --root "$HOME/.cache")
    META_ROOTS=(--meta-root "$PROTON_DIR" --meta-root "$UMU_ROOT" --meta-root "$PFX/drive_c/windows" --meta-root "$(dirname "$EXE")")
    return
  fi
  TREE_ROOTS=(--root "$GAME_ROOT" --root "$HOME/.cache"); META_ROOTS=(--meta-root "$GAME_ROOT")
  if [ -n "${1:-}" ] && [ -f "$1" ]; then
    while IFS= read -r r; do
      [ -n "$r" ] || continue
      TREE_ROOTS+=(--root "$r"); META_ROOTS+=(--meta-root "$r")
    done < <("${PY[@]}" roots --manifest "$1")
    grep -qF "\"$UMU_ROOT/" "$1" && { TREE_ROOTS+=(--root "$UMU_ROOT"); META_ROOTS+=(--meta-root "$UMU_ROOT"); }
  fi
  [ -d "$PFX" ] && TREE_ROOTS+=(--root "$PFX")
  return 0
}
set_roots
MAIN_PID=$$
WPID=""; SPID=""
# CTRL+C o uscita: chiude osservatore e campionatore, poi launcher e gioco della prova in corso.
on_exit() {
  trap - EXIT INT TERM
  [ -n "$WPID" ] && kill "$WPID" 2>/dev/null
  [ -n "$SPID" ] && kill "$SPID" 2>/dev/null
  if [ -n "$CUR_SCOPE" ] && systemctl --user is-active -q "$CUR_SCOPE.scope" 2>/dev/null; then
    echo; echo "[$(date +%T)] interrotto: chiudo la prova in corso ($CUR_SCOPE.scope)…"
    systemctl --user stop "$CUR_SCOPE.scope" 2>/dev/null
    [ "$MODE" = uri ] && WINEPREFIX="$PFX" "$PROTON_DIR/files/bin/wineserver" -k 2>/dev/null
  fi
}
trap on_exit EXIT
trap 'exit 130' INT TERM

run_launch() {   # $1 numero prova, $2 nome, $3 1=costruisci manifest, $4.. variabili extra
  local n="$1" name="$2" learn="$3"; shift 3
  local scope; scope="xldiag-cold-$n-$(date +%s%3N)"
  local tfile="$OUT/times-$n.txt" llog="$OUT/launch-$n.log"
  : > "$tfile"
  local d0 i0 p0 d1 i1 p1
  read -r d0 i0 < <(disk_stat); p0="$(psi_io)"

  echo
  echo "=== prova $n: $name ==="
  local T0
  if [ "$MODE" = uri ]; then
    local ENVV=(STEAM_COMPAT_DATA_PATH="$BASE" STEAM_COMPAT_CLIENT_INSTALL_PATH="$HOME/.local/share/Steam"
                DXVK_ASYNC=1 PROTON_USE_XALIA=0 WINEPREFIX="$PFX" PROTONPATH="$PROTON_DIR"
                GAMEID="x-launcher-$GAME_ID" "$@")
    echo "  comando: systemd-run --user --scope --unit $scope env ${ENVV[*]} umu-run $EXE $URI"
    CUR_SCOPE="$scope"
    T0="$(now)"
    ( cd "$(dirname "$EXE")" && exec systemd-run --user --scope --collect --unit "$scope" \
        env "${ENVV[@]}" "$UMU_BIN" "$EXE" "$URI" ) >> "$llog" 2>&1 &
  else
    echo "  lancio tramite la Dashboard: POST /api/launch {\"id\":\"$GAME_ID\"}"
    T0="$(now)"
    xl_curl -s -X POST -H 'Content-Type: application/json' --data "{\"id\":\"$GAME_ID\"}" \
      "${DAEMON_URL}/api/launch" >> "$llog" 2>&1 &
    # lo scope compare dopo la preparazione (verifica dei verb winetricks, ecc.): fa parte del tempo misurato
    local found=""
    for _ in $(seq 1 $(( WATCH * 2 ))); do
      found="$(game_scope)"; [ -n "$found" ] && break
      sleep 0.5
    done
    [ -n "$found" ] || { echo "  lo scope del gioco non è comparso (risposta della Dashboard in $llog)"; return 0; }
    scope="$found"; CUR_SCOPE="$scope"
    echo "  scope: $scope.scope (dopo $(elapsed "$T0" "$(now)") s)"
  fi
  local toff; toff="$(elapsed "$T0" "$(now)")"

  SPID=""
  rm -f "$OUT/stop-sample" "$OUT/io-$n.tsv"
  if [ "$learn" = 1 ]; then
    local pfxarg=""; [ "$MODE" = uri ] && pfxarg="$PFX"
    "${PY[@]}" sample --scope "$scope.scope" --prefix "$pfxarg" --seconds "$WATCH" --interval 1 \
      --stop-file "$OUT/stop-sample" --index-root "$UMU_ROOT" ${PROTON_DIR:+--index-root "$PROTON_DIR"} \
      --extra "$PFX/system.reg" --extra "$PFX/user.reg" --extra "$PFX/userdef.reg" \
      --io-out "$OUT/io-$n.tsv" --t-offset "$toff" --out "$OUT/manifest.json" 2>> "$LOG" &
  else
    "${PY[@]}" sample --scope "$scope.scope" --seconds "$WATCH" --interval 1 --stop-file "$OUT/stop-sample" \
      --io-only --io-out "$OUT/io-$n.tsv" --t-offset "$toff" 2>> "$LOG" &
  fi
  SPID=$!

  # osservatore in background: scrive i tempi in $tfile
  (
    seen_l=0; seen_g=0; seen_w=0
    # Si ferma da solo se lo script principale non c'è più (i processi in background di uno script
    # ignorano CTRL+C: senza questo controllo restavano vivi all'infinito) o dopo WATCH+60 s.
    stop_at=$(( $(date +%s) + WATCH + 60 ))
    while kill -0 "$MAIN_PID" 2>/dev/null && [ "$(date +%s)" -lt "$stop_at" ]; do
      t="$(now)"
      [ "$seen_l" = 0 ] && [ -n "$(launcher_pids)" ] && { echo "launcher $(elapsed "$T0" "$t")" >> "$tfile"; seen_l=1; }
      if [ "$seen_g" = 0 ] && [ -n "$(game_pids)" ]; then echo "gioco $(elapsed "$T0" "$t")" >> "$tfile"; seen_g=1; fi
      if [ "$seen_g" = 1 ] && [ "$seen_w" = 0 ] && [ "$HAVE_XDO" = 1 ]; then
        for gp in $(game_pids); do
          if xdotool search --onlyvisible --pid "$gp" >/dev/null 2>&1; then
            echo "finestra $(elapsed "$T0" "$(now)")" >> "$tfile"; seen_w=1; break
          fi
        done
      fi
      sleep 1
    done
  ) &
  WPID=$!

  local end_reason="timeout"
  if [ "$MARK" = 1 ]; then
    printf '  >>> premi INVIO quando vedi il MENU PRINCIPALE del gioco (max %ss)… ' "$WATCH" > /dev/tty
    local left_s; left_s="$(awk -v w="$WATCH" -v t="$toff" 'BEGIN{x=int(w-t); if (x<30) x=30; print x}')"
    if read -r -t "$left_s" _ < /dev/tty; then echo "menu $(elapsed "$T0" "$(now)")" >> "$tfile"; end_reason="menu"; fi
    echo
  else
    local start; start="$(date +%s)"
    while [ $(( $(date +%s) - start )) -lt "$WATCH" ]; do
      if grep -q '^finestra' "$tfile" 2>/dev/null || { [ "$HAVE_XDO" = 0 ] && grep -q '^gioco' "$tfile"; }; then
        end_reason="finestra"; sleep "$SETTLE"; break
      fi
      sleep 1
    done
  fi
  kill "$WPID" 2>/dev/null; wait "$WPID" 2>/dev/null; WPID=""
  read -r d1 i1 < <(disk_stat); p1="$(psi_io)"
  [ -n "$SPID" ] && { touch "$OUT/stop-sample"; wait "$SPID" 2>/dev/null; SPID=""; }
  [ "$learn" = 1 ] && [ -f "$OUT/manifest.json" ] && set_roots "$OUT/manifest.json"
  # Fotografia delle pagine in cache, con launcher e gioco ancora aperti: dopo lo svuotamento iniziale
  # sono esattamente quelle lette dal lancio. Diventano gli intervalli che la prova 4 precarica.
  if [ "$learn" = 1 ] && [ -f "$OUT/manifest.json" ]; then
    [ "$end_reason" = menu ] || echo "  ATTENZIONE: menu non segnato, la fotografia è parziale (usa --mark e un --watch più lungo)"
    echo "  fotografia delle pagine lette: $("${PY[@]}" snapshot --manifest "$OUT/manifest.json" --max-file-mb "$MAX_FILE_MB")"
    # Anche i file letti e chiusi fra due giri del campionatore: alberi interi, aggiunti al manifest.
    echo "  fotografia degli alberi (file sfuggiti al campionatore, aggiunti al manifest):"
    "${PY[@]}" treesnap --manifest "$OUT/manifest.json" --add "${TREE_ROOTS[@]}" | sed 's/^/    /'
  fi
  # Prova precaricata: cosa è stato letto durante il lancio OLTRE al precaricato (file nuovi o pagine
  # fuori dagli intervalli), con i file più pesanti per nome. Il manifest non viene toccato.
  if [ "$name" = precarico ] && [ -n "${MANIFEST:-}" ]; then
    echo "  letto oltre al precarico:"
    "${PY[@]}" treesnap --manifest "$MANIFEST" "${TREE_ROOTS[@]}" | sed 's/^/    /'
  fi

  local tl tg tw tm mib busy psi
  tl="$(awk '$1=="launcher"{print $2}' "$tfile")"; tg="$(awk '$1=="gioco"{print $2}' "$tfile")"
  tw="$(awk '$1=="finestra"{print $2}' "$tfile")"; tm="$(awk '$1=="menu"{print $2}' "$tfile")"
  mib="$(awk -v a="$d0" -v b="$d1" 'BEGIN{printf "%.0f", (b-a)*512/1048576}')"
  busy="$(awk -v a="$i0" -v b="$i1" 'BEGIN{printf "%.1f", (b-a)/1000}')"
  psi="$(awk -v a="$p0" -v b="$p1" 'BEGIN{printf "%.1f", (b-a)/1000000}')"
  local ts="-" ref="${tw:-${tg:-$toff}}"
  if [ -s "$OUT/io-$n.tsv" ] && [ -n "$ref" ]; then
    local sres; sres="$("${PY[@]}" settle --timeline "$OUT/io-$n.tsv" --after "$ref")"
    ts="$(head -1 <<<"$sres" | python3 -I -c 'import json,sys; v=json.load(sys.stdin)["settle_s"]; print("-" if v is None else v)')"
    echo "  fine caricamento stimata: ${ts} s (menu segnato: ${tm:--} s) — $(head -1 <<<"$sres")"
    tail -n +2 <<<"$sres"
  fi
  echo "  launcher ${tl:--}s · gioco ${tg:--}s · finestra ${tw:--}s · menu ${tm:--}s · fine: $end_reason"
  echo "  disco ${GDEV:-?}: ${mib} MiB letti, ${busy}s occupato · attesa I/O (PSI some) ${psi}s"
  RESULTS+=("$(printf '%-3s %-13s %8s %8s %9s %7s %7s %8s %9s %8s' "$n" "$name" "${tl:--}" "${tg:--}" "${tw:--}" "${tm:--}" "$ts" "$mib" "$busy" "$psi")")
  close_all "$scope"
}

# ------------------------------------------------ prove
if want 1; then
  drop_caches
  run_launch 1 freddo 1
  if [ -f "$OUT/manifest.json" ]; then
    MANIFEST="$OUT/manifest.json"
    echo
    echo "--- manifest della prova 1 ($MANIFEST)"
    "${PY[@]}" summary --manifest "$MANIFEST" --max-file-mb "$MAX_FILE_MB" \
      --cat "runner=$PROTON_DIR" --cat "umu=$UMU_ROOT" --cat "prefix=$PFX/drive_c/windows" \
      --cat "gioco=$GAME_ROOT" --cat "prefix-altro=$PFX" --cat "sistema=/usr"
  fi
fi
want 2 && run_launch 2 caldo 0
if want 3; then
  if [ "$MODE" = uri ]; then run_launch 3 caldo-noupd 0 UMU_RUNTIME_UPDATE=0
  else echo; echo "(prova 3 saltata: riguarda solo umu nella modalità uri)"; fi
fi
if want 4; then
  [ -n "$MANIFEST" ] && [ -f "$MANIFEST" ] || die "la prova 4 richiede un manifest (prova 1 o --manifest FILE)"
  set_roots "$MANIFEST"
  drop_caches
  echo "  in cache prima del precarico: $("${PY[@]}" cached --manifest "$MANIFEST" --max-file-mb "$MAX_FILE_MB")"
  if grep -q '"snapshot"' "$MANIFEST"; then
    echo "[$(date +%T)] precarico degli intervalli letti dal lancio (budget ${BUDGET_MB} MiB, ordine fisico)…"
  else
    echo "[$(date +%T)] precarico dei file interi (manifest senza fotografia; budget ${BUDGET_MB} MiB, file ≤ ${MAX_FILE_MB} MiB)…"
  fi
  # Metadati: alberi interi di runner, runtime di umu, Windows della prefix e launcher; per il resto
  # (gioco, altri file) solo le directory che contengono file del manifest.
  WRES="$("${PY[@]}" warm --manifest "$MANIFEST" --order fiemap --budget-mb "$BUDGET_MB" --max-file-mb "$MAX_FILE_MB" \
          "${META_ROOTS[@]}")"
  echo "  precarico: $WRES"
  echo "  in cache dopo il precarico: $("${PY[@]}" cached --manifest "$MANIFEST" --max-file-mb "$MAX_FILE_MB")"
  run_launch 4 precarico 0
fi

echo
echo "=== RIEPILOGO (secondi dal lancio; disco ${GDEV:-?}) ==="
printf '%-3s %-13s %8s %8s %9s %7s %7s %8s %9s %8s\n' "#" "prova" "launcher" "gioco" "finestra" "menu" "stima" "MiB" "disco(s)" "PSI(s)"
for r in "${RESULTS[@]}"; do echo "$r"; done
[ -n "${WRES:-}" ] && echo "precarico prova 4: $WRES"
echo
echo "Log completo: $LOG"
exit 0
