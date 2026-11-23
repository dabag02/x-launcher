#!/usr/bin/env python3
"""prewarm.py — demone del precaricamento dei giochi (v3.4.32-dev.5, CHANGELOG-22).

Due lavori: APPRENDIMENTO (dev.4) a ogni lancio, PRECARICO (dev.5) quando non c'è un gioco aperto.

Gira nella sessione dell'utente (lo avvia kiosk-launch.sh, come tray.py), con priorità minima di CPU
(nice 19) e di I/O (classe "idle", rispettata dallo scheduler BFQ installato da install.sh).

Cosa fa a ogni lancio di un gioco Wine/Proton (scope systemd xlauncher-game-<id>-<ms>):
  1. Fotografia iniziale (mincore) dei file già noti per quel gioco: le pagine GIÀ in memoria all'avvio
     non dicono nulla (potevano esserci per altri motivi, o per il precarico stesso).
  2. Per 5 minuti dall'avvio (o fino alla chiusura del gioco): ogni 2 s legge dai processi dello scope
     i file mappati e aperti (/proc/<pid>/maps e fd), ogni 15 s fotografa quali pezzi da 64 KiB di quei
     file sono ENTRATI in memoria e li marca con il momento (dall'avvio) in cui sono comparsi.
  3. A 60 s e alla fine scandisce per intero gli alberi coinvolti (prefix, runner, cartella del gioco,
     runtime di umu, cache di shader e font): trova anche i file aperti e chiusi fra due giri.
  4. Unisce il risultato nel manifest del gioco (~/.local/share/x-launcher/prewarm/manifests/<id>.json):
     un pezzo letto guadagna un "hit" e tiene il momento più precoce; un pezzo che era fuori memoria
     all'avvio e non è stato letto prende un "miss" — dopo 3 miss consecutivi esce dal manifest.
     Un file cambiato (dimensione o data, es. aggiornamento del gioco) riparte da zero.
  5. Annota il lancio nella cronologia (per il punteggio probabilistico del precarico).
  Lancio «caldo» (gioco già lanciato dopo l'avvio del PC, o più di metà del manifest già in memoria
  all'avvio): la scansione degli alberi non aggiunge file nuovi — in memoria c'erano già per altri motivi.

PRECARICO (60 s dopo l'avvio del demone, e 30 s dopo la chiusura di ogni gioco):
  - punteggio di ogni gioco appreso: lanci passati pesati con dimezzamento ogni 7 giorni, per un bonus
    se è stato lanciato più volte di fila per ultimo e per uno se di solito lo lanci a quest'ora;
  - si scelgono i giochi col punteggio più alto finché c'è budget (25% della RAM, al massimo 6 GiB, mai
    oltre la memoria libera meno 2 GiB; X_LAUNCHER_PREWARM_BUDGET_MB per cambiarlo); i pezzi in comune
    (Proton, runtime di umu) si contano una volta;
  - per ogni gioco: metadati degli alberi (directory e inode), poi i pezzi a ondate per minuto di
    comparsa (prima ciò che serve prima), ogni ondata in ordine di posizione sul disco (FIEMAP);
    i pezzi già in memoria si saltano;
  - appena parte un gioco il precarico si ferma, e riparte dopo la chiusura;
  - v3.4.32-dev.7: prima di cominciare aspetta che il disco resti calmo (gli ALTRI processi sotto
    1 MiB/s per 20 s: Chromium e l'interfaccia della Dashboard hanno finito di caricare), e durante il
    lavoro si mette da parte ogni volta che gli altri tornano a leggere oltre 2 MiB/s (copertine, ecc.).

Il demone non legge mai il contenuto dei file del gioco in questa fase: mmap senza accesso + mincore
non caricano pagine. Le uniche letture dal disco sono i metadati (scansione delle directory), a
priorità idle.

Uso:
  python3 -I prewarm.py                      # demone (lo avvia kiosk-launch.sh)
  python3 -I prewarm.py --status             # stato e manifest appresi
  python3 -I prewarm.py --learn-pid PID --id NOME [--cap S]   # prova: impara da un albero di processi
  python3 -I prewarm.py --warm-now           # prova: un giro di precarico subito, poi esce
  python3 -I prewarm.py --forget ID          # dimentica quanto appreso per un gioco
Variabili: X_LAUNCHER_PREWARM=0 → il demone esce subito (spento).
Log (in inglese, come gli altri log di debug): stdout, rediretto da kiosk-launch.sh in
~/.local/share/x-launcher/prewarm.log.
"""

import argparse
import ctypes
import ctypes.util
import json
import mmap
import os
import re
import signal
import sys
import threading
import time

VERSION = "4.0.41-Jupiter"
HOME = os.path.expanduser("~")
DATA = os.path.join(os.environ.get("XDG_DATA_HOME", os.path.join(HOME, ".local/share")), "x-launcher")
PW_DIR = os.path.join(DATA, "prewarm")
MAN_DIR = os.path.join(PW_DIR, "manifests")
STATE_FILE = os.path.join(PW_DIR, "state.json")
APP_CONF = os.environ.get("X_LAUNCHER_APP_CONF") or os.path.join(DATA, "app.conf")   # come overlay.py

PAGE = os.sysconf("SC_PAGE_SIZE")
CHUNK = 64 * 1024                    # granularità degli intervalli appresi
PAGES_PER_CHUNK = CHUNK // PAGE
SCOPE_POLL_S = 3                     # ricerca di nuovi scope di gioco
SAMPLE_S = 2                         # lettura di maps/fd dei processi del gioco
SNAP_S = 15                          # fotografia delle pagine entrate in memoria
CAP_S = 300                          # durata massima dell'apprendimento dall'avvio dello scope
TREE_AT_S = 60                       # prima scansione completa degli alberi
MISS_LIMIT = 3                       # miss consecutivi prima di togliere un pezzo
HISTORY_MAX = 300
WARM_DELAY_S = 60                    # dall'avvio del demone (la Dashboard intanto finisce di caricare)
WARM_AFTER_GAME_S = 30               # dalla chiusura dell'ultimo gioco
WARM_MAX_GAMES = 3
WARM_WAVE_S = 60                     # ondate di precarico per minuto di comparsa
HALF_LIFE_DAYS = 7.0
WARM_COLD_PCT = 50.0                 # oltre questa quota già in memoria all'avvio il lancio è «caldo»
WARM_CORE_S = 120                    # «parte essenziale» di ogni gioco: i pezzi comparsi nei primi 2 minuti
# v3.4.32-dev.7 — il precarico cede il disco agli altri (Chromium al primo avvio, copertine, giochi):
QUIET_MIB_S = 1.0                    # sotto questa velocità di lettura degli ALTRI processi il disco è «calmo»
QUIET_START_S = 20                   # calma continua richiesta prima di cominciare
QUIET_MAX_WAIT_S = 600               # oltre, si parte comunque (e si cede durante il lavoro)
BUSY_MIB_S = 2.0                     # durante il precarico: oltre questa velocità degli altri ci si ferma
BUSY_RESUME_S = 3                    # e si riprende dopo questi secondi di calma
BUSY_MAX_PAUSE_S = 30                # una singola pausa non dura più di così
# v3.4.32-dev.8 — interruttore «Precaricamento giochi» del Gestore dei Processi (app.conf, prewarm=on|off).
# Spento: niente precarico, l'apprendimento continua in silenzio. Riacceso: un precarico dopo questi secondi.
CONF_POLL_S = 5
WARM_AFTER_ENABLE_S = 10
if os.environ.get("X_LAUNCHER_PREWARM_FAST") == "1":   # solo per le prove: tempi accorciati
    SAMPLE_S, SNAP_S, TREE_AT_S, WARM_DELAY_S, WARM_AFTER_GAME_S = 1, 3, 5, 2, 2
    QUIET_START_S = 2

SCOPE_RE = re.compile(r"^xlauncher-game-(.+)-(\d{10,})\.scope$")
MAPS_RE = re.compile(r"^\S+\s+\S+\s+\S+\s+([0-9a-f]+):([0-9a-f]+)\s+(\d+)\s+(/.*)$")
_RUN_RE = re.compile(rb"\x01+")
_RESIDENT = bytes(1 if i & 1 else 0 for i in range(256))

# file che non sono del gioco: sistema virtuale, temporanei, la Dashboard stessa (dati di X-Launcher,
# tranne le prefix dei launcher condivisi che stanno lì sotto, e il profilo del browser)
EXCLUDE_PREFIXES = ("/proc/", "/sys/", "/dev/", "/run/", "/tmp/", "/var/tmp/",
                    os.path.join(HOME, ".config/chromium") + "/")
SHARED_LAUNCHERS = os.path.join(DATA, "shared-launchers") + "/"
UMU_ROOT = os.path.join(HOME, ".local/share/umu")
CACHE_DIRS = [os.path.join(HOME, ".cache", d) for d in
              ("nvidia", "mesa_shader_cache", "mesa_shader_cache_db", "fontconfig", "radv_builtin_shaders")]

_stop = threading.Event()
_disabled = threading.Event()          # interruttore spento nel Gestore dei Processi
_off_count = [0]                       # quante volte è stato spento: un giro interrotto non riparte da solo
_state_lock = threading.Lock()


def conf_enabled():
    """Valore di `prewarm=` in app.conf; acceso se la chiave manca o il file non si legge."""
    try:
        with open(APP_CONF) as f:
            for line in f:
                k, eq, v = line.strip().partition("=")
                if eq and k.strip() == "prewarm":
                    return v.strip().lower() not in ("off", "false", "0", "no")
    except OSError:
        pass
    return True


def log(msg):
    print(f"[prewarm {time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ------------------------------------------------------------------ priorità

def lower_priority():
    try:
        os.nice(19)
    except OSError:
        pass
    try:  # ioprio_set(IOPRIO_WHO_PROCESS, 0, IOPRIO_CLASS_IDLE << 13) — rispettata da BFQ
        libc = ctypes.CDLL(None, use_errno=True)
        nr = {"x86_64": 251, "aarch64": 30}.get(os.uname().machine)
        if nr is not None:
            libc.syscall(nr, 1, 0, 3 << 13)
    except Exception:
        pass


# ------------------------------------------------------------------ mincore

class Mincore:
    def __init__(self):
        self.libc = ctypes.CDLL(ctypes.util.find_library("c"), use_errno=True)
        self.libc.mmap.restype = ctypes.c_void_p
        self.libc.mmap.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int, ctypes.c_int,
                                   ctypes.c_int, ctypes.c_long]
        self.libc.munmap.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
        self.libc.mincore.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p]

    def chunks(self, path):
        """Insieme dei pezzi da 64 KiB del file con almeno una pagina in memoria; None se illeggibile."""
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NOATIME)
        except PermissionError:
            try:
                fd = os.open(path, os.O_RDONLY)
            except OSError:
                return None
        except OSError:
            return None
        try:
            size = os.fstat(fd).st_size
            if size == 0:
                return set()
            addr = self.libc.mmap(None, size, mmap.PROT_READ, mmap.MAP_SHARED, fd, 0)
            if addr in (None, ctypes.c_void_p(-1).value):
                return None
            try:
                npages = (size + PAGE - 1) // PAGE
                vec = (ctypes.c_ubyte * npages)()
                if self.libc.mincore(addr, size, vec) != 0:
                    return None
                r = bytes(vec).translate(_RESIDENT)
            finally:
                self.libc.munmap(addr, size)
        finally:
            os.close(fd)
        out = set()
        for m in _RUN_RE.finditer(r):
            out.update(range(m.start() // PAGES_PER_CHUNK, (m.end() - 1) // PAGES_PER_CHUNK + 1))
        return out


# ------------------------------------------------------------------ manifest

def man_path(gid):
    return os.path.join(MAN_DIR, re.sub(r"[^A-Za-z0-9_.-]", "-", gid) + ".json")


def load_manifest(gid):
    try:
        with open(man_path(gid)) as f:
            m = json.load(f)
        if m.get("format") == 1:
            return m
    except (OSError, ValueError):
        pass
    return {"format": 1, "id": gid, "chunk": CHUNK, "launches_learned": 0, "files": {}}


def runs_to_dict(runs):
    """[[start, n, epoch, hits, misses], ...] → {chunk: [epoch, hits, misses]}"""
    d = {}
    for start, n, ep, hits, miss in runs:
        for c in range(start, start + n):
            d[c] = [ep, hits, miss]
    return d


def dict_to_runs(d):
    runs = []
    for c in sorted(d):
        ep, hits, miss = d[c]
        if runs and runs[-1][0] + runs[-1][1] == c and runs[-1][2:] == [ep, hits, miss]:
            runs[-1][1] += 1
        else:
            runs.append([c, 1, ep, hits, miss])
    return runs


def atomic_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    os.replace(tmp, path)


def save_manifest(m):
    m["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    atomic_json(man_path(m["id"]), m)


def manifest_mib(m):
    n = sum(r[1] for f in m["files"].values() for r in f["runs"])
    return round(n * CHUNK / 2**20, 1)


# ------------------------------------------------------------------ stato

def load_state():
    try:
        with open(STATE_FILE) as f:
            s = json.load(f)
        if isinstance(s, dict):
            s.setdefault("games", {})
            s.setdefault("history", [])
            s.setdefault("learning", {})
            return s
    except (OSError, ValueError):
        pass
    return {"games": {}, "history": [], "learning": {}}


def update_state(fn):
    with _state_lock:
        s = load_state()
        fn(s)
        s["version"] = VERSION
        s["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        atomic_json(STATE_FILE, s)


def boot_time():
    try:
        with open("/proc/stat") as f:
            for line in f:
                if line.startswith("btime "):
                    return int(line.split()[1])
    except (OSError, ValueError):
        pass
    return 0


def launched_since_boot(gid, before):
    bt = boot_time()
    return any(h.get("id") == gid and bt <= h.get("t", 0) < before for h in load_state().get("history", []))


def meminfo_mib(key):
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith(key + ":"):
                    return int(line.split()[1]) // 1024
    except (OSError, ValueError):
        pass
    return 0


class DiskActivity:
    """Velocità di lettura dal disco della home da parte degli ALTRI processi: letture della partizione
    (/sys/dev/block/<maj:min>/stat) meno le letture di questo processo (/proc/self/io, read_bytes)."""

    def __init__(self, path=HOME):
        self.stat = ""
        try:
            dev = os.stat(path).st_dev
            p = f"/sys/dev/block/{os.major(dev)}:{os.minor(dev)}/stat"
            if os.path.exists(p):
                self.stat = p
        except OSError:
            pass
        self.last = self._read()

    def _read(self):
        disk = own = 0
        try:
            with open(self.stat) as f:
                disk = int(f.read().split()[2]) * 512
        except (OSError, ValueError, IndexError):
            pass
        try:
            with open("/proc/self/io") as f:
                for line in f:
                    if line.startswith("read_bytes:"):
                        own = int(line.split()[1])
        except (OSError, ValueError):
            pass
        return time.monotonic(), disk, own

    def others_mib_s(self):
        """MiB/s letti dagli altri dall'ultima chiamata (0 se il disco non si può misurare)."""
        now = self._read()
        t0, d0, o0 = self.last
        self.last = now
        dt = now[0] - t0
        if not self.stat or dt <= 0:
            return 0.0
        return max(0, (now[1] - d0) - (now[2] - o0)) / 2**20 / dt


FS_IOC_FIEMAP = 0xC020660B


def physical_offset(path):
    """Offset fisico del primo extent del file (ioctl FIEMAP), per leggere in ordine di disco."""
    import fcntl
    import struct
    hdr, ext = struct.Struct("=QQLLLL"), struct.Struct("=QQQQQLLLL")
    buf = bytearray(hdr.size + ext.size)
    hdr.pack_into(buf, 0, 0, 0xFFFFFFFFFFFFFFFF, 0, 0, 1, 0)
    try:
        fd = os.open(path, os.O_RDONLY)
    except OSError:
        return None
    try:
        fcntl.ioctl(fd, FS_IOC_FIEMAP, buf, True)
    except OSError:
        return None
    finally:
        os.close(fd)
    if hdr.unpack_from(buf, 0)[3] == 0:
        return None
    return ext.unpack_from(buf, hdr.size)[1]


# ------------------------------------------------------------------ processi e scope

def user_service_cgroup():
    uid = os.getuid()
    p = f"/sys/fs/cgroup/user.slice/user-{uid}.slice/user@{uid}.service"
    return p if os.path.isdir(p) else ""


def find_game_scopes():
    """{nome scope: cartella cgroup} degli scope xlauncher-game-* attivi."""
    root = user_service_cgroup()
    out = {}
    if not root:
        return out
    for dirpath, dirs, _files in os.walk(root):
        for d in list(dirs):
            if SCOPE_RE.match(d):
                out[d] = os.path.join(dirpath, d)
                dirs.remove(d)
    return out


def cgroup_pids(cgdir):
    pids = set()
    for dirpath, _dirs, files in os.walk(cgdir):
        if "cgroup.procs" in files:
            try:
                with open(os.path.join(dirpath, "cgroup.procs")) as f:
                    pids.update(int(x) for x in f.read().split())
            except (OSError, ValueError):
                pass
    return pids


def tree_pids(root_pid):
    """PID del processo e di tutti i discendenti (modalità di prova --learn-pid)."""
    children = {}
    for d in os.listdir("/proc"):
        if not d.isdigit():
            continue
        try:
            with open(f"/proc/{d}/stat") as f:
                ppid = int(f.read().rsplit(")", 1)[1].split()[1])
            children.setdefault(ppid, []).append(int(d))
        except (OSError, ValueError, IndexError):
            pass
    out, todo = set(), [root_pid]
    while todo:
        p = todo.pop()
        if p in out:
            continue
        out.add(p)
        todo.extend(children.get(p, []))
    return {p for p in out if os.path.exists(f"/proc/{p}")}


def excluded(path):
    if path.startswith(EXCLUDE_PREFIXES) or path.endswith(" (deleted)"):
        return True
    if path.startswith(DATA + "/") and not path.startswith(SHARED_LAUNCHERS):
        return True
    if path.startswith(UMU_ROOT + "/") and "/var/tmp-" in path:   # ricreata a ogni avvio da umu
        return True
    return False


# ------------------------------------------------------------------ apprendimento

class Learner(threading.Thread):
    def __init__(self, gid, scope, cgdir=None, t0=None, root_pid=None, cap=CAP_S):
        super().__init__(daemon=True, name=f"learn-{gid}")
        self.cold = True
        self.session_s = 0.0
        self.gid, self.scope, self.cgdir, self.root_pid = gid, scope, cgdir, root_pid
        self.t0 = t0 if t0 is not None else time.time()
        self.cap = cap
        self.mc = Mincore()
        self.man = load_manifest(gid)
        self.known = {}          # percorso host → (dimensione, mtime)
        self.base = {}           # percorso → pezzi già in memoria all'inizio (o alla scoperta)
        self.first = {}          # percorso → {pezzo: secondo dall'avvio in cui è comparso}
        self.roots_prefix, self.roots_runner, self.roots_game = set(), set(), set()
        self.uses_umu = False
        self.env_done = set()
        self.index = None        # (dev, inode) → percorso host, per i file visti dentro il container
        self.unresolved = 0

    # --- tempo
    def elapsed(self):
        return time.time() - self.t0

    def alive(self):
        if self.cgdir is not None:
            return os.path.isdir(self.cgdir) and bool(cgroup_pids(self.cgdir))
        return self.root_pid is not None and os.path.exists(f"/proc/{self.root_pid}")

    def pids(self):
        if self.cgdir is not None:
            return cgroup_pids(self.cgdir) if os.path.isdir(self.cgdir) else set()
        return tree_pids(self.root_pid) if self.root_pid else set()

    # --- file
    def add_file(self, path, baseline_now=True):
        if path in self.known or excluded(path):
            return
        try:
            st = os.stat(path)
        except OSError:
            return
        if not (st.st_mode & 0o170000 == 0o100000) or st.st_size == 0:
            return
        self.known[path] = (st.st_size, int(st.st_mtime))
        old = self.man["files"].get(path)
        if baseline_now:
            # File già nel manifest: la fotografia iniziale è stata fatta all'avvio (start()).
            # File nuovo trovato dai processi: ciò che è già in memoria adesso l'ha letto il gioco,
            # tranne che per i file che stavano nel manifest (già coperti dalla fotografia iniziale).
            if old is None:
                self.base.setdefault(path, set())
        self.first.setdefault(path, {})

    def host_path(self, dev, ino, cpath):
        try:
            st = os.stat(cpath)
            if (st.st_dev, st.st_ino) == (dev, ino):
                return cpath
        except OSError:
            pass
        if self.index is None:
            self.index = {}
            for root in [UMU_ROOT] + sorted(self.roots_runner):
                for dirpath, _d, files in os.walk(root):
                    for n in files:
                        p = os.path.join(dirpath, n)
                        try:
                            s = os.lstat(p)
                        except OSError:
                            continue
                        if s.st_mode & 0o170000 == 0o100000:
                            self.index.setdefault((s.st_dev, s.st_ino), p)
        return self.index.get((dev, ino))

    def sample_processes(self):
        for pid in self.pids():
            if pid not in self.env_done:
                self.env_done.add(pid)
                try:
                    with open(f"/proc/{pid}/environ", "rb") as f:
                        for kv in f.read().split(b"\0"):
                            k, _, v = kv.decode(errors="replace").partition("=")
                            if k in ("WINEPREFIX", "STEAM_COMPAT_DATA_PATH") and v:
                                self.roots_prefix.add(v.rstrip("/"))
                            elif k == "PROTONPATH" and v:
                                self.roots_runner.add(v.rstrip("/"))
                    exe = os.path.realpath(f"/proc/{pid}/exe")
                    if os.path.basename(exe).startswith("wineserver"):
                        r = os.path.dirname(os.path.dirname(exe))
                        if r in ("/usr", "/usr/local"):
                            for c in (r + "/lib/wine", r + "/lib32/wine"):
                                if os.path.isdir(c):
                                    self.roots_runner.add(c)
                        else:
                            self.roots_runner.add(os.path.dirname(r) if os.path.basename(r) == "files" else r)
                    if exe.startswith(UMU_ROOT + "/"):
                        self.uses_umu = True
                    cwd = os.path.realpath(f"/proc/{pid}/cwd")
                    games = os.path.join(HOME, "Games") + "/"
                    if cwd.startswith(games):
                        parts = cwd[len(games):].split("/")
                        if len(parts) >= 2:
                            self.roots_game.add(games + "/".join(parts[:2]))
                except OSError:
                    pass
            try:
                with open(f"/proc/{pid}/maps") as f:
                    lines = f.readlines()
            except OSError:
                lines = []
            for line in lines:
                m = MAPS_RE.match(line.rstrip("\n"))
                if not m:
                    continue
                dev = os.makedev(int(m.group(1), 16), int(m.group(2), 16))
                ino, cpath = int(m.group(3)), m.group(4)
                if ino == 0 or excluded(cpath):
                    continue
                hp = self.host_path(dev, ino, cpath) if cpath not in self.known else cpath
                if hp:
                    if hp.startswith(UMU_ROOT + "/"):
                        self.uses_umu = True
                    self.add_file(hp)
                else:
                    self.unresolved += 1
            try:
                fds = os.listdir(f"/proc/{pid}/fd")
            except OSError:
                fds = []
            for fd in fds:
                try:
                    t = os.readlink(f"/proc/{pid}/fd/{fd}")
                except OSError:
                    continue
                if t.startswith("/") and not excluded(t):
                    self.add_file(t)

    def snapshot(self):
        """Pezzi entrati in memoria dall'ultima volta, marcati col momento attuale."""
        ep = int(self.elapsed() // SNAP_S * SNAP_S)
        for path in list(self.known):
            ch = self.mc.chunks(path)
            if ch is None:
                continue
            base = self.base.get(path, set())
            first = self.first.setdefault(path, {})
            for c in ch - base:
                first.setdefault(c, ep)

    def tree_roots(self):
        roots = set(self.roots_prefix) | set(self.roots_runner) | set(self.roots_game)
        if self.uses_umu:
            roots.add(UMU_ROOT)
        roots.update(d for d in CACHE_DIRS if os.path.isdir(d))
        return sorted(r for r in roots if os.path.isdir(r))

    def tree_scan(self, allow_new=True):
        """File degli alberi del gioco con pagine in memoria che i campionamenti non hanno visto.
        allow_new=False (lancio caldo): solo i file già nel manifest, perché ciò che è in memoria
        poteva esserci da prima e non dice nulla su questo lancio."""
        found = 0
        for root in self.tree_roots():
            for dirpath, dirs, files in os.walk(root):
                if _stop.is_set():
                    return found
                if UMU_ROOT in dirpath and "/var/tmp-" in dirpath:
                    dirs[:] = []
                    continue
                for n in files:
                    p = os.path.join(dirpath, n)
                    if p in self.known or excluded(p):
                        continue
                    try:
                        st = os.lstat(p)
                    except OSError:
                        continue
                    if not (st.st_mode & 0o170000 == 0o100000) or st.st_size == 0:
                        continue
                    if p in self.man["files"]:
                        # nel manifest ma non ancora visto in questo lancio: la fotografia iniziale c'è già
                        self.add_file(p, baseline_now=False)
                        continue
                    if not allow_new:
                        continue
                    ch = self.mc.chunks(p)
                    if ch:
                        self.add_file(p)
                        found += 1
        return found

    # --- ciclo
    def run(self):
        try:
            self._run()
        except Exception as e:  # il demone non deve mai cadere per un gioco
            log(f"{self.gid}: learning failed: {e!r}")
        finally:
            update_state(lambda s: s["learning"].pop(self.gid, None))

    def _run(self):
        log(f"{self.gid}: learning started ({self.scope}), manifest {len(self.man['files'])} files "
            f"{manifest_mib(self.man)} MiB")
        update_state(lambda s: s["learning"].__setitem__(self.gid, {"since": time.strftime("%Y-%m-%dT%H:%M:%S"),
                                                                  "scope": self.scope}))
        # 1) fotografia iniziale dei file già noti (con controllo che non siano cambiati)
        cold_total = cold_res = 0
        for path, rec in list(self.man["files"].items()):
            try:
                st = os.stat(path)
            except OSError:
                continue
            if st.st_size != rec.get("size") or int(st.st_mtime) != rec.get("mtime"):
                continue          # cambiato o sparito: verrà azzerato all'unione
            ch = self.mc.chunks(path)
            if ch is None:
                continue
            self.base[path] = ch
            self.known[path] = (st.st_size, int(st.st_mtime))
            want = set()
            for r in rec["runs"]:
                want.update(range(r[0], r[0] + r[1]))
            cold_total += len(want)
            cold_res += len(want & ch)
        warm_pct = round(100 * cold_res / cold_total, 1) if cold_total else 0.0
        # Lancio caldo: il gioco è già stato lanciato dopo l'avvio del PC, oppure più di metà del suo
        # manifest era già in memoria (precarico o altro). La scansione degli alberi non aggiunge file nuovi.
        earlier = launched_since_boot(self.gid, before=self.t0 - 1)
        self.cold = not earlier and warm_pct < WARM_COLD_PCT
        if not self.cold:
            why = "already launched since boot" if earlier else f"{warm_pct}% of the manifest in memory"
            log(f"{self.gid}: warm launch ({why}): tree scans will not add new files")

        tree_done = False
        last_snap = 0.0
        while not _stop.is_set():
            el = self.elapsed()
            if el > self.cap or not self.alive():
                break
            self.sample_processes()
            if time.monotonic() - last_snap >= SNAP_S:
                self.snapshot()
                last_snap = time.monotonic()
            if not tree_done and el >= TREE_AT_S:
                n = self.tree_scan(allow_new=self.cold)
                tree_done = True
                log(f"{self.gid}: tree scan at {int(el)} s: {n} more files")
            _stop.wait(SAMPLE_S)
        ended = "cap" if self.elapsed() > self.cap else ("stopped" if _stop.is_set() else "closed")
        self.session_s = min(self.elapsed(), self.cap)   # quanto è durato davvero il lancio osservato
        # fine: ultimo giro, scansione degli alberi e ultima fotografia (le pagine restano in memoria
        # anche dopo la chiusura del gioco)
        if ended != "stopped":
            self.sample_processes()
            n = self.tree_scan(allow_new=self.cold)
            self.snapshot()
            log(f"{self.gid}: final tree scan: {n} more files")
        self.merge(warm_pct, ended)

    def merge(self, warm_pct, ended):
        files = self.man["files"]
        new_hits = 0
        new_files = 0
        dropped = 0
        for path, (size, mtime) in self.known.items():
            first = self.first.get(path, {})
            rec = files.get(path)
            if rec is not None and (rec.get("size") != size or rec.get("mtime") != mtime):
                rec = None              # file cambiato: si riparte da zero
            d = runs_to_dict(rec["runs"]) if rec else {}
            for c, ep in first.items():
                if c in d:
                    d[c] = [min(d[c][0], ep), d[c][1] + 1, 0]
                else:
                    d[c] = [ep, 1, 0]
                    new_hits += 1
            # miss: pezzi che erano fuori memoria all'avvio e non sono stati letti in questo lancio,
            # contati solo se la sessione è durata abbastanza da arrivare al momento in cui di solito
            # compaiono (v3.4.32-dev.6: con il gioco chiuso dopo 30-40 s i pezzi del minuto 1-2 venivano
            # dati per inutili e al terzo lancio breve uscivano dal manifest)
            if rec is not None and ended != "stopped":
                ch_now = self.mc.chunks(path) or set()
                base = self.base.get(path, set())
                horizon = self.session_s - SNAP_S
                for c in list(d):
                    if c in first or c in base or c in ch_now or d[c][0] > horizon:
                        continue
                    d[c][2] += 1
                    if d[c][2] >= MISS_LIMIT:
                        del d[c]
                        dropped += 1
            if d:
                if rec is None:
                    new_files += 1
                files[path] = {"size": size, "mtime": mtime, "runs": dict_to_runs(d)}
            elif path in files:
                del files[path]
        # file del manifest spariti dal disco
        for path in [p for p in files if not os.path.exists(p)]:
            del files[path]
        if ended != "stopped":
            self.man["launches_learned"] = self.man.get("launches_learned", 0) + 1
        self.man["last_learned"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        self.man["roots"] = self.tree_roots()
        save_manifest(self.man)
        mib = manifest_mib(self.man)
        log(f"{self.gid}: learning done ({ended}, {int(self.elapsed())} s): +{new_hits} chunks, "
            f"+{new_files} files, -{dropped} chunks expired, {'cold' if self.cold else 'warm'} launch "
            f"({warm_pct}% in memory at start), "
            f"manifest {len(files)} files {mib} MiB, unresolved container paths {self.unresolved}")

        def upd(s):
            g = s["games"].setdefault(self.gid, {})
            g.update({"launches_learned": self.man["launches_learned"], "last_learned": self.man["last_learned"],
                      "mib": mib, "files": len(files), "warm_at_start_pct": warm_pct,
                      "last_launch_cold": self.cold})
        update_state(upd)


# ------------------------------------------------------------------ demone

def record_launch(gid, t0):
    def upd(s):
        s["history"].append({"id": gid, "t": int(t0)})
        s["history"] = s["history"][-HISTORY_MAX:]
    update_state(upd)


def scores(history, now=None):
    """Punteggio dei giochi: lanci passati con dimezzamento ogni HALF_LIFE_DAYS, bonus per i lanci di fila
    più recenti (fino a 5) e per l'abitudine oraria (lanci entro 90 minuti dall'ora attuale)."""
    now = now or time.time()
    out = {}
    lt = time.localtime(now)
    cur_min = lt.tm_hour * 60 + lt.tm_min
    by_game = {}
    for h in history:
        by_game.setdefault(h["id"], []).append(h["t"])
    streak_id, streak = None, 0
    for h in reversed(history):
        if streak_id is None:
            streak_id = h["id"]
        if h["id"] != streak_id:
            break
        streak += 1
    for gid, ts in by_game.items():
        freq = sum(0.5 ** (max(0.0, now - t) / 86400.0 / HALF_LIFE_DAYS) for t in ts)
        near = 0
        for t in ts:
            ltt = time.localtime(t)
            d = abs(ltt.tm_hour * 60 + ltt.tm_min - cur_min)
            if min(d, 1440 - d) <= 90:
                near += 1
        hour_f = 1.0 + 0.5 * near / len(ts)
        streak_f = 1.0 + 0.5 * min(streak, 5) if gid == streak_id else 1.0
        out[gid] = round(freq * hour_f * streak_f, 3)
    return out


def warm_budget_mib():
    env = os.environ.get("X_LAUNCHER_PREWARM_BUDGET_MB", "").strip()
    total = meminfo_mib("MemTotal")
    budget = int(env) if env.isdigit() else min(total // 4, 6144)
    avail = meminfo_mib("MemAvailable")
    if avail:
        budget = min(budget, max(0, avail - 2048))
    return budget


class Warmer(threading.Thread):
    """Un giro di precarico: si ferma appena compare un gioco (game_active) o allo spegnimento."""

    def __init__(self, game_active, wait_quiet=True):
        super().__init__(daemon=True, name="warmer")
        self.game_active = game_active
        self.mc = Mincore()
        self.aborted = False
        self.wait_quiet = wait_quiet
        self.disk = DiskActivity()
        self.last_check = 0.0
        self.yields = 0
        self.yield_s = 0.0
        self.off_count = _off_count[0]

    def wait_for_quiet(self):
        """Prima di cominciare: disco calmo (gli altri sotto QUIET_MIB_S) per QUIET_START_S secondi di fila,
        cioè Chromium e l'interfaccia della Dashboard hanno finito di caricare. Al massimo QUIET_MAX_WAIT_S."""
        if not self.disk.stat:
            log("warm: disk activity not measurable, starting without waiting for quiet")
            return True
        t_start = time.monotonic()
        calm_since = time.monotonic()
        self.disk.others_mib_s()
        self.set_warm_state(status="waiting-quiet")
        while not self.interrupted():
            _stop.wait(1)
            rate = self.disk.others_mib_s()
            now = time.monotonic()
            if rate >= QUIET_MIB_S:
                calm_since = now
            if now - calm_since >= QUIET_START_S:
                log(f"warm: disk quiet for {QUIET_START_S} s after {now - t_start:.0f} s, starting")
                return True
            if now - t_start >= QUIET_MAX_WAIT_S:
                log(f"warm: disk never quiet in {QUIET_MAX_WAIT_S} s, starting anyway (yielding while busy)")
                return True
        return False

    def yield_if_busy(self):
        """Durante il lavoro (al massimo ogni mezzo secondo): se gli altri leggono oltre BUSY_MIB_S ci si
        ferma finché il disco non resta calmo BUSY_RESUME_S secondi (al massimo BUSY_MAX_PAUSE_S)."""
        now = time.monotonic()
        if now - self.last_check < 0.5:
            return
        rate = self.disk.others_mib_s()
        self.last_check = now
        if rate < BUSY_MIB_S:
            return
        self.yields += 1
        t0 = time.monotonic()
        calm_since = None
        while not self.interrupted() and time.monotonic() - t0 < BUSY_MAX_PAUSE_S:
            _stop.wait(0.5)
            r = self.disk.others_mib_s()
            if r < QUIET_MIB_S:
                calm_since = calm_since or time.monotonic()
                if time.monotonic() - calm_since >= BUSY_RESUME_S:
                    break
            else:
                calm_since = None
        self.yield_s += time.monotonic() - t0
        self.disk.others_mib_s()
        self.last_check = time.monotonic()

    def interrupted(self):
        return (_stop.is_set() or _disabled.is_set() or self.off_count != _off_count[0]
                or self.game_active.is_set())

    def switched_off(self):
        return _disabled.is_set() or self.off_count != _off_count[0]

    def pause_status(self):
        # spento e già riacceso mentre questo giro si chiudeva: lo stato lo scrive il demone («waiting»)
        if self.off_count != _off_count[0] and not _disabled.is_set():
            return None
        return "off" if _disabled.is_set() else "paused"

    def set_warm_state(self, **kw):
        def upd(s):
            w = s.setdefault("warm", {})
            w.update(kw)
            w["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        update_state(upd)

    def plan(self):
        st = load_state()
        sc = scores(st.get("history", []))
        budget = warm_budget_mib() * 2**20 // CHUNK          # in pezzi
        # v3.4.32-dev.6 — due passate: prima la parte essenziale di ogni gioco (pezzi comparsi nei primi
        # WARM_CORE_S secondi, cioè la strada fino al menu), in ordine di punteggio; poi il resto, sempre
        # in ordine di punteggio. Così, se il budget non basta, a restare fuori sono i dati della partita
        # del primo gioco e non il menu del secondo.
        games = []
        for gid in sorted(sc, key=lambda g: -sc[g]):
            if len(games) >= WARM_MAX_GAMES:
                break
            m = load_manifest(gid)
            if not m["files"]:
                continue
            items = []     # (momento, percorso, primo pezzo, quanti)
            for path, rec in m["files"].items():
                for start, n, ep, hits, _miss in rec["runs"]:
                    if hits > 0:
                        items.append((ep, path, start, n))
            items.sort()
            games.append({"id": gid, "score": sc[gid], "roots": m.get("roots", []), "all": items,
                          "items": [], "chunks": 0})
        used, planned, full = 0, set(), False
        for core in (True, False):
            for g in games:
                for ep, path, start, n in g["all"]:
                    if (ep < WARM_CORE_S) != core:
                        continue
                    fresh = [c for c in range(start, start + n) if (path, c) not in planned]
                    if not fresh:
                        continue
                    if used + len(fresh) > budget:
                        fresh = fresh[:budget - used]     # quanto ci sta ancora, poi basta
                        full = True
                    if not fresh:
                        break
                    planned.update((path, c) for c in fresh)
                    used += len(fresh)
                    g["items"].append((ep, path, fresh))
                    g["chunks"] += len(fresh)
                    if full:
                        break
        chosen = [g for g in games if g["items"]]
        if full:
            log(f"warm: budget reached, part of the plan left out")
        return chosen, budget

    def run(self):
        try:
            self._run()
        except Exception as e:
            log(f"warm: failed: {e!r}")
            self.set_warm_state(status="error", error=repr(e))

    def _run(self):
        if self.wait_quiet and not self.wait_for_quiet():
            self.aborted = True
            st = self.pause_status()
            if st:
                self.set_warm_state(status=st, game=None)
            log("warm: switched off before starting" if self.switched_off() else
                "warm: paused before starting (a game started)" if self.game_active.is_set() else "warm: stopped")
            return
        plan, budget = self.plan()
        total = sum(g["chunks"] for g in plan)
        if not plan:
            self.set_warm_state(status="idle", plan=[], ready=[], done_mib=0, total_mib=0,
                                budget_mib=round(budget * CHUNK / 2**20))
            log("warm: nothing to preload (no learned games or no memory budget)")
            return
        log("warm: plan " + ", ".join(f"{g['id']} ({g['chunks'] * CHUNK // 2**20} MiB, score {g['score']})"
                                     for g in plan) + f", budget {budget * CHUNK // 2**20} MiB")
        self.set_warm_state(status="warming", plan=[g["id"] for g in plan], ready=[], game=None,
                            done_mib=0, total_mib=round(total * CHUNK / 2**20, 1),
                            budget_mib=round(budget * CHUNK / 2**20))
        done = 0
        ready = []
        buf = bytearray(1 << 20)
        mv = memoryview(buf)
        last_state = 0.0
        # Fasi: prima la parte essenziale di ogni gioco (con i metadati), poi il resto. Un gioco è
        # «pronto» quando la sua parte essenziale è in memoria.
        phases = []
        for core in (True, False):
            for g in plan:
                its = [it for it in g["items"] if (it[0] < WARM_CORE_S) == core]
                if its:
                    phases.append({"id": g["id"], "roots": g["roots"] if core else [], "items": its,
                                   "core": core})
        for g in phases:
            if self.interrupted():
                break
            t0 = time.monotonic()
            self.set_warm_state(game=g["id"])
            # 1) metadati: directory e inode degli alberi del gioco (solo nella fase essenziale)
            entries = 0
            for root in g["roots"]:
                for dirpath, dirs, files in os.walk(root):
                    if self.interrupted():
                        break
                    if UMU_ROOT in dirpath and "/var/tmp-" in dirpath:
                        dirs[:] = []
                        continue
                    self.yield_if_busy()
                    for n in files:
                        try:
                            os.lstat(os.path.join(dirpath, n))
                            entries += 1
                        except OSError:
                            pass
            t_meta = time.monotonic() - t0
            # 2) dati: ondate per minuto di comparsa, ogni ondata in ordine di disco
            waves = {}
            for ep, path, chunks in g["items"]:
                waves.setdefault(int(ep // WARM_WAVE_S), {}).setdefault(path, set()).update(chunks)
            read_b = skipped_b = 0
            offsets = {}
            for w in sorted(waves):
                if self.interrupted():
                    break
                files = []
                for path, chunks in waves[w].items():
                    if path not in offsets:
                        offsets[path] = physical_offset(path)
                        if offsets[path] is None:
                            try:
                                offsets[path] = os.stat(path).st_ino
                            except OSError:
                                offsets[path] = 0
                    files.append((offsets[path], path, sorted(chunks)))
                files.sort()
                for _off, path, chunks in files:
                    if self.interrupted():
                        break
                    self.yield_if_busy()
                    resident = self.mc.chunks(path) or set()
                    todo = [c for c in chunks if c not in resident]
                    skipped_b += (len(chunks) - len(todo)) * CHUNK
                    if todo:
                        try:
                            fd = os.open(path, os.O_RDONLY)
                        except OSError:
                            done += len(chunks)
                            continue
                        try:
                            os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_RANDOM)
                            i = 0
                            while i < len(todo) and not self.interrupted():
                                self.yield_if_busy()
                                j = i
                                while j + 1 < len(todo) and todo[j + 1] == todo[j] + 1:
                                    j += 1
                                off, end = todo[i] * CHUNK, (todo[j] + 1) * CHUNK
                                while off < end:
                                    n = os.preadv(fd, [mv[:min(len(buf), end - off)]], off)
                                    if n <= 0:
                                        break
                                    off += n
                                    read_b += n
                                i = j + 1
                        except OSError:
                            pass
                        finally:
                            os.close(fd)
                    done += len(chunks)
                    if time.monotonic() - last_state > 2:
                        self.set_warm_state(done_mib=round(done * CHUNK / 2**20, 1))
                        last_state = time.monotonic()
            if self.interrupted():
                break
            if g["core"]:
                ready.append(g["id"])
            dt = time.monotonic() - t0
            what = "ready (first 2 minutes)" if g["core"] else "rest done"
            log(f"warm: {g['id']} {what} in {dt:.0f} s (metadata {entries} entries in {t_meta:.0f} s, "
                f"read {read_b / 2**20:.0f} MiB, already in memory {skipped_b / 2**20:.0f} MiB; "
                f"yielded the disk {self.yields} times, {self.yield_s:.0f} s so far)")
            self.set_warm_state(ready=list(ready), done_mib=round(done * CHUNK / 2**20, 1))
        if self.interrupted():
            self.aborted = True
            why = ("switched off" if self.switched_off() else
                   "a game started" if self.game_active.is_set() else "stopping")
            log(f"warm: paused ({why}) after {done * CHUNK / 2**20:.0f} of {total * CHUNK / 2**20:.0f} MiB")
            st = self.pause_status()
            if st:
                self.set_warm_state(status=st, game=None, ready=list(ready))
        else:
            log(f"warm: done, ready: {', '.join(ready)}")
            self.set_warm_state(status="done", game=None, ready=list(ready))


def daemon():
    if os.environ.get("X_LAUNCHER_PREWARM", "1").strip().lower() in ("0", "false", "off", "no"):
        log("disabled (X_LAUNCHER_PREWARM=0)")
        update_state(lambda s: s.__setitem__("warm", {"status": "off"}))
        return
    lower_priority()
    os.makedirs(MAN_DIR, exist_ok=True)
    log(f"prewarm {VERSION} started (pid {os.getpid()}), data {PW_DIR}")
    if not user_service_cgroup():
        log("user systemd cgroup not found: cannot watch game scopes")
    enabled = conf_enabled()
    if not enabled:
        _disabled.set()
        log("preloading switched off in the Process Manager: learning only")
    pid = os.getpid()
    update_state(lambda s: (s.__setitem__("learning", {}), s.__setitem__("pid", pid),
                            s.__setitem__("warm", {"status": "waiting" if enabled else "off"})))
    conf_checked = time.monotonic()
    seen = set(find_game_scopes())      # giochi già aperti all'avvio del demone: troppo tardi per imparare
    learners = {}
    game_active = threading.Event()
    warmer = None
    warm_due = time.time() + WARM_DELAY_S
    while not _stop.is_set():
        if time.monotonic() - conf_checked >= CONF_POLL_S:
            conf_checked = time.monotonic()
            now_enabled = conf_enabled()
            if now_enabled != enabled:
                enabled = now_enabled
                if enabled:
                    _disabled.clear()
                    warm_due = time.time() + WARM_AFTER_ENABLE_S     # sempre dopo la calma del disco
                    log("preloading switched on")
                    update_state(lambda s: s.__setitem__("warm", {"status": "waiting"}))
                else:
                    _disabled.set()                                   # il precarico in corso si ferma
                    _off_count[0] += 1
                    log("preloading switched off: learning only")
                    update_state(lambda s: s.__setitem__("warm", {"status": "off"}))
        scopes = find_game_scopes()
        if scopes:
            game_active.set()
            warm_due = None                         # si riprogramma alla chiusura dell'ultimo gioco
        elif game_active.is_set():
            game_active.clear()
            warm_due = time.time() + WARM_AFTER_GAME_S
        for name, cgdir in scopes.items():
            if name in seen:
                continue
            seen.add(name)
            m = SCOPE_RE.match(name)
            gid, ms = m.group(1), int(m.group(2))
            t0 = ms / 1000.0
            record_launch(gid, t0)
            if gid in learners and learners[gid].is_alive():
                log(f"{gid}: already learning, new scope {name} ignored")
                continue
            if time.time() - t0 > 60:
                log(f"{gid}: scope {name} found {int(time.time() - t0)} s late, not learning")
                continue
            lr = Learner(gid, name, cgdir=cgdir, t0=t0)
            learners[gid] = lr
            lr.start()
        seen &= set(scopes)             # i nomi degli scope sono unici (millisecondi): basta ricordare gli attivi
        learning = any(lr.is_alive() for lr in learners.values())
        if (enabled and warm_due is not None and time.time() >= warm_due and not scopes and not learning
                and (warmer is None or not warmer.is_alive())):
            warm_due = None
            warmer = Warmer(game_active)
            warmer.start()
        _stop.wait(SCOPE_POLL_S)
    for lr in learners.values():
        lr.join(timeout=5)
    if warmer is not None:
        warmer.join(timeout=5)
    log("stopped")


def status():
    s = load_state()
    print(f"prewarm {s.get('version', '?')} — stato aggiornato {s.get('updated', '-')}")
    w = s.get("warm", {})
    if w:
        line = f"  precarico: {w.get('status', '-')}"
        if w.get("total_mib"):
            line += f" — {w.get('done_mib', 0)} di {w.get('total_mib')} MiB (budget {w.get('budget_mib', '?')} MiB)"
        if w.get("game"):
            line += f", in corso: {w['game']}"
        if w.get("ready"):
            line += f", pronti: {', '.join(w['ready'])}"
        print(line)
    if s.get("learning"):
        for gid, l in s["learning"].items():
            print(f"  sta imparando: {gid} (dalle {l.get('since')})")
    games = s.get("games", {})
    if not games:
        print("  nessun gioco appreso")
    sc = scores(s.get("history", []))
    for gid, g in sorted(games.items(), key=lambda kv: -sc.get(kv[0], 0)):
        print(f"  {gid:<32} {g.get('mib', 0):>8.1f} MiB  {g.get('files', 0):>5} file  "
              f"lanci appresi {g.get('launches_learned', 0)}  ultimo {g.get('last_learned', '-')}  "
              f"in memoria all'avvio {g.get('warm_at_start_pct', 0)}%  punteggio {sc.get(gid, 0)}")
        m = load_manifest(gid)
        per_min = {}
        for rec in m["files"].values():
            for _st, n, ep, _h, _mi in rec["runs"]:
                per_min[int(ep // 60)] = per_min.get(int(ep // 60), 0) + n
        if per_min:
            print("      MiB per minuto di comparsa: " +
                  "  ".join(f"{k}′:{v * CHUNK / 2**20:.0f}" for k, v in sorted(per_min.items())))
    h = s.get("history", [])
    if h:
        print(f"  cronologia: {len(h)} lanci, ultimo {h[-1]['id']} "
              f"({time.strftime('%Y-%m-%d %H:%M', time.localtime(h[-1]['t']))})")


def main():
    ap = argparse.ArgumentParser(description="X-Launcher — demone del precaricamento dei giochi")
    ap.add_argument("--status", action="store_true", help="mostra lo stato e i giochi appresi")
    ap.add_argument("--learn-pid", type=int, help="prova: impara dall'albero di processi di PID")
    ap.add_argument("--id", default="test", help="identificativo del gioco per --learn-pid")
    ap.add_argument("--cap", type=float, default=CAP_S, help="durata massima dell'apprendimento (s)")
    ap.add_argument("--warm-now", action="store_true", help="prova: un giro di precarico subito, poi esce")
    ap.add_argument("--forget", metavar="ID", help="dimentica quanto appreso per un gioco (manifest e riepilogo)")
    args = ap.parse_args()
    signal.signal(signal.SIGTERM, lambda *_: _stop.set())
    signal.signal(signal.SIGINT, lambda *_: _stop.set())
    if args.status:
        status()
        return
    if args.forget:
        try:
            os.remove(man_path(args.forget))
            print(f"manifest di {args.forget} cancellato")
        except FileNotFoundError:
            print(f"nessun manifest per {args.forget}")
        update_state(lambda s: s["games"].pop(args.forget, None))
        return
    if args.warm_now:
        lower_priority()
        w = Warmer(threading.Event(), wait_quiet=False)
        w.start()
        while w.is_alive():
            w.join(0.5)
        return
    if args.learn_pid:
        os.makedirs(MAN_DIR, exist_ok=True)
        t0 = time.time()
        record_launch(args.id, t0)
        lr = Learner(args.id, f"pid-{args.learn_pid}", root_pid=args.learn_pid, t0=t0, cap=args.cap)
        lr.start()
        while lr.is_alive():
            lr.join(0.5)
        return
    daemon()


if __name__ == "__main__":
    main()
