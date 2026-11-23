#!/usr/bin/env python3
"""diag-prewarm.py — helper di scripts/diag-cold-launch.sh (ciclo CHANGELOG-22, ottimizzazione del lancio).

Prototipo delle tre operazioni su cui si baserà il demone di precaricamento:

  sample   osserva i processi di un lancio (scope systemd + processi con WINEPREFIX) e
           costruisce il MANIFEST dei file realmente usati: librerie mappate (/proc/<pid>/maps)
           e file aperti (/proc/<pid>/fd), con il momento in cui compaiono la prima volta.
           I percorsi visti dentro il container di umu (pressure-vessel) vengono ricondotti
           ai percorsi reali dell'host confrontando device+inode.
  warm     legge in page cache i file del manifest, ordinati per posizione fisica sul disco
           (ioctl FIEMAP; ripiego: numero di inode), entro un budget di MB. Nessun mlock:
           il kernel può riprendersi la memoria quando vuole.
  snapshot a lancio avvenuto, registra quali PAGINE di ogni file sono in cache (mincore): dopo uno
           svuotamento sono quelle lette davvero. Il manifest guadagna gli intervalli da precaricare,
           anche dentro i file grandi che il gioco legge solo in parte.
  warm     (con gli intervalli) legge solo quei pezzi, non i file interi.
  cached   quanta parte del manifest è in page cache adesso (mincore via ctypes).

Nessuna dipendenza oltre a python3. Da eseguire con `python3 -I` (lo fa già lo script .sh).
Log e messaggi in inglese (convenzione del progetto per i log di debug).
"""

import argparse
import ctypes
import ctypes.util
import fcntl
import json
import mmap
import os
import re
import struct
import subprocess
import sys
import time

PAGE = os.sysconf("SC_PAGE_SIZE")
MAPS_RE = re.compile(r"^\S+\s+\S+\s+\S+\s+([0-9a-f]+):([0-9a-f]+)\s+(\d+)\s+(/.*)$")


def log(msg):
    print(f"[prewarm] {msg}", file=sys.stderr, flush=True)


# ---------------------------------------------------------------- sample

_CG_CACHE = {}


def scope_cgroup(scope):
    """Cartella del cgroup v2 dello scope systemd (memorizzata dopo la prima risposta valida)."""
    if not scope:
        return ""
    if scope in _CG_CACHE:
        return _CG_CACHE[scope]
    try:
        cg = subprocess.run(["systemctl", "--user", "show", "-p", "ControlGroup", "--value", scope],
                            capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:
        return ""
    if cg:
        _CG_CACHE[scope] = "/sys/fs/cgroup" + cg
        return _CG_CACHE[scope]
    return ""


def scope_pids(scope):
    """PID nello scope systemd (cgroup v2) e in tutti i suoi sotto-cgroup."""
    cgdir = scope_cgroup(scope)
    if not cgdir or not os.path.isdir(cgdir):
        return set()
    pids = set()
    for root, _dirs, files in os.walk(cgdir):
        if "cgroup.procs" in files:
            try:
                with open(os.path.join(root, "cgroup.procs")) as f:
                    pids.update(int(x) for x in f.read().split())
            except OSError:
                pass
    return pids


def env_pids(markers):
    """PID dell'utente il cui environ contiene una delle stringhe indicate (es. WINEPREFIX=...)."""
    uid = os.getuid()
    out = set()
    wanted = [m.encode() for m in markers if m]
    for d in os.listdir("/proc"):
        if not d.isdigit():
            continue
        try:
            if os.stat(f"/proc/{d}").st_uid != uid:
                continue
            with open(f"/proc/{d}/environ", "rb") as f:
                env = f.read().split(b"\0")
        except OSError:
            continue
        if any(w in env for w in wanted):
            out.add(int(d))
    return out


def sample(args):
    seen = {}          # (dev, ino) -> record
    t0 = time.monotonic()
    # Proton imposta WINEPREFIX con la barra finale (".../pfx/"), umu-run senza: entrambe le forme.
    pfx = args.prefix.rstrip("/")
    markers = [f"WINEPREFIX={pfx}", f"WINEPREFIX={pfx}/"] if pfx else []
    deadline = t0 + args.seconds
    stop_file = args.stop_file
    rounds = 0
    # Curva delle letture dal disco del lancio (per stimare quando il caricamento è finito): io.stat del
    # cgroup se il controller io è attivo per lo scope, altrimenti somma di /proc/<pid>/io (read_bytes).
    io_last, io_total, io_src = {}, 0, ""
    io_f = open(args.io_out, "a") if args.io_out else None
    env_done, roots_prefix, roots_runner = set(), set(), set()
    while time.monotonic() < deadline:
        if stop_file and os.path.exists(stop_file):
            break
        now = round(time.monotonic() - t0, 1)
        pids = scope_pids(args.scope) | env_pids(markers)
        # prefix e runner effettivi, letti dai processi stessi (servono per gli alberi da fotografare)
        for pid in pids - env_done:
            env_done.add(pid)
            try:
                with open(f"/proc/{pid}/environ", "rb") as f:
                    for kv in f.read().split(b"\0"):
                        k, _, v = kv.decode(errors="replace").partition("=")
                        if k == "WINEPREFIX" and v:
                            roots_prefix.add(v.rstrip("/"))
                        elif k == "STEAM_COMPAT_DATA_PATH" and v:
                            roots_prefix.add(v.rstrip("/"))
                exe = os.path.realpath(f"/proc/{pid}/exe")
                if os.path.basename(exe).startswith("wineserver"):
                    root = os.path.dirname(os.path.dirname(exe))
                    if root in ("/usr", "/usr/local", "/"):
                        for cand in (root.rstrip("/") + "/lib/wine", root.rstrip("/") + "/lib32/wine"):
                            if os.path.isdir(cand):
                                roots_runner.add(cand)
                    else:
                        roots_runner.add(os.path.dirname(root) if os.path.basename(root) == "files" else root)
            except OSError:
                pass
        if io_f:
            total = None
            cgdir = scope_cgroup(args.scope)
            try:
                with open(os.path.join(cgdir, "io.stat")) as f:
                    txt = f.read()
                if txt.strip():
                    total = sum(int(x.split("=")[1]) for x in txt.split() if x.startswith("rbytes="))
                    io_src = "cgroup"
            except (OSError, ValueError, IndexError):
                pass
            if total is None:
                for pid in pids:
                    try:
                        with open(f"/proc/{pid}/io") as f:
                            rb = next(int(l.split()[1]) for l in f if l.startswith("read_bytes:"))
                    except (OSError, StopIteration, ValueError):
                        continue
                    io_total += max(0, rb - io_last.get(pid, 0))
                    io_last[pid] = rb
                total = io_total
                io_src = io_src or "proc"
            io_f.write(f"{args.t_offset + now:.1f}\t{total}\n")
            io_f.flush()
        if args.io_only:
            rounds += 1
            time.sleep(args.interval)
            continue
        for pid in pids:
            # librerie / file mappati
            try:
                with open(f"/proc/{pid}/maps") as f:
                    lines = f.readlines()
            except OSError:
                lines = []
            for line in lines:
                m = MAPS_RE.match(line.rstrip("\n"))
                if not m:
                    continue
                major, minor, ino, path = int(m.group(1), 16), int(m.group(2), 16), int(m.group(3)), m.group(4)
                if ino == 0 or path.endswith(" (deleted)") or path.startswith(("/dev/", "/memfd:", "/SYSV")):
                    continue
                key = (os.makedev(major, minor), ino)
                if key not in seen:
                    seen[key] = {"cpath": path, "pid": pid, "t": now, "how": "map"}
            # file aperti
            try:
                fds = os.listdir(f"/proc/{pid}/fd")
            except OSError:
                fds = []
            for fd in fds:
                try:
                    st = os.stat(f"/proc/{pid}/fd/{fd}")
                    if not (st.st_mode & 0o170000 == 0o100000):   # solo file regolari
                        continue
                    target = os.readlink(f"/proc/{pid}/fd/{fd}")
                except OSError:
                    continue
                if not target.startswith("/") or target.endswith(" (deleted)"):
                    continue
                key = (st.st_dev, st.st_ino)
                if key not in seen:
                    seen[key] = {"cpath": target, "pid": pid, "t": now, "how": "fd"}
        rounds += 1
        time.sleep(args.interval)

    if io_f:
        io_f.close()
    if args.io_only:
        log(f"io timeline only: source {io_src or '-'}, rounds {rounds}")
        return
    # --- percorsi container -> host (device+inode)
    index = None

    def host_index():
        nonlocal index
        if index is None:
            index = {}
            for root_dir in args.index_root or []:
                for root, _dirs, files in os.walk(root_dir):
                    for n in files:
                        p = os.path.join(root, n)
                        try:
                            st = os.lstat(p)
                        except OSError:
                            continue
                        if st.st_mode & 0o170000 == 0o100000:
                            index.setdefault((st.st_dev, st.st_ino), p)
            log(f"inode index built: {len(index)} files")
        return index

    files, unresolved = [], []
    for (dev, ino), rec in seen.items():
        host = None
        try:
            st = os.stat(rec["cpath"])
            if (st.st_dev, st.st_ino) == (dev, ino):
                host = rec["cpath"]
        except OSError:
            pass
        if host is None:
            host = host_index().get((dev, ino))
        if host is None:
            unresolved.append(rec["cpath"])
            continue
        try:
            size = os.stat(host).st_size
        except OSError:
            continue
        files.append({"path": host, "size": size, "t": rec["t"], "how": rec["how"],
                      "container": host != rec["cpath"]})
    files.sort(key=lambda x: x["t"])
    for extra in args.extra or []:          # file fissi (registro della prefix, ecc.)
        if os.path.isfile(extra) and not any(f["path"] == extra for f in files):
            files.insert(0, {"path": extra, "size": os.stat(extra).st_size, "t": 0, "how": "extra",
                             "container": False})
    man = {"created": time.strftime("%Y-%m-%dT%H:%M:%S"), "scope": args.scope, "prefix": args.prefix,
           "rounds": rounds, "files": files, "unresolved": sorted(set(unresolved)),
           "roots": {"prefix": sorted(roots_prefix), "runner": sorted(roots_runner)}, "io_source": io_src}
    with open(args.out, "w") as f:
        json.dump(man, f, indent=1)
    total = sum(x["size"] for x in files)
    log(f"manifest: {len(files)} files, {total / 2**20:.0f} MiB, unresolved {len(man['unresolved'])}, rounds {rounds}")


# ---------------------------------------------------------------- warm

FS_IOC_FIEMAP = 0xC020660B
FIEMAP_HDR = struct.Struct("=QQLLLL")           # fm_start, fm_length, flags, mapped, count, reserved
FIEMAP_EXT = struct.Struct("=QQQQQLLLL")        # logical, physical, length, res64[2], flags, res32[3]


def physical_offset(path):
    """Offset fisico del primo extent (FIEMAP), o None se il filesystem non lo supporta."""
    buf = bytearray(FIEMAP_HDR.size + FIEMAP_EXT.size)
    FIEMAP_HDR.pack_into(buf, 0, 0, 0xFFFFFFFFFFFFFFFF, 0, 0, 1, 0)
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOATIME)
    except PermissionError:
        fd = os.open(path, os.O_RDONLY)
    try:
        fcntl.ioctl(fd, FS_IOC_FIEMAP, buf, True)
    except OSError:
        return None
    finally:
        os.close(fd)
    mapped = FIEMAP_HDR.unpack_from(buf, 0)[3]
    if mapped == 0:
        return None
    return FIEMAP_EXT.unpack_from(buf, FIEMAP_HDR.size)[1]


def load_manifest(path):
    with open(path) as f:
        return json.load(f)


def wanted_bytes(rec):
    """Byte da leggere per un file: gli intervalli registrati dalla fotografia, o il file intero."""
    if rec.get("ranges") is not None:
        return sum(n for _o, n in rec["ranges"])
    return rec["size"]


def warm(args):
    man = load_manifest(args.manifest)
    limit = args.max_file_mb * 2**20
    chosen, skipped_big, budget = [], 0, args.budget_mb * 2**20
    used = 0
    has_ranges = any(r.get("ranges") is not None for r in man["files"])
    for rec in man["files"]:                    # in ordine di comparsa: prima ciò che serve prima
        want = wanted_bytes(rec)
        if rec.get("ranges") is None and rec["size"] > limit:
            skipped_big += rec["size"]          # file grande senza intervalli: escluso
            continue
        if want == 0 or used + want > budget:
            continue
        chosen.append(rec)
        used += want

    t_sort = time.monotonic()
    order = args.order
    keyed, nofiemap = [], 0
    for rec in chosen:
        p = rec["path"]
        try:
            st = os.stat(p)
        except OSError:
            continue
        k = None
        if order == "fiemap":
            k = physical_offset(p)
            if k is None:
                nofiemap += 1
        if k is None and order in ("fiemap", "inode"):
            k = st.st_ino
        keyed.append((st.st_dev, k if k is not None else 0, p, rec.get("ranges")))
    if order != "none":
        keyed.sort(key=lambda x: (x[0], x[1], x[2]))
    t_sort = time.monotonic() - t_sort

    # Metadati (directory e inode): lo svuotamento della cache, come un riavvio, butta via anche quelli, e
    # su un HDD ogni ricerca di file è uno spostamento della testina. Si scandiscono le directory dei file
    # del manifest e le radici indicate (runner, runtime di umu, prefix), con lstat di ogni voce.
    t_meta = time.monotonic()
    meta_entries = 0
    dirs = sorted({os.path.dirname(r["path"]) for r in man["files"]})
    seen_dirs = set()

    def scan(d, recursive):
        nonlocal meta_entries
        if d in seen_dirs:
            return
        seen_dirs.add(d)
        try:
            with os.scandir(d) as it:
                for e in it:
                    try:
                        st = e.stat(follow_symlinks=False)
                    except OSError:
                        continue
                    meta_entries += 1
                    if recursive and (st.st_mode & 0o170000 == 0o040000):
                        scan(e.path, True)
        except OSError:
            pass

    if not args.no_meta:
        for root in args.meta_root or []:
            scan(os.path.realpath(root), True)
        for d in dirs:
            scan(d, False)
    t_meta = time.monotonic() - t_meta

    t0 = time.monotonic()
    buf = bytearray(1 << 20)
    mv = memoryview(buf)
    nbytes = nfiles = errors = 0
    for _dev, _k, p, ranges in keyed:
        try:
            fd = os.open(p, os.O_RDONLY)
        except OSError:
            errors += 1
            continue
        try:
            if ranges is None:
                os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_SEQUENTIAL)
                ranges = [[0, os.fstat(fd).st_size]]
            for off, length in ranges:           # solo i pezzi che il lancio ha letto davvero
                end = off + length
                while off < end:
                    n = os.preadv(fd, [mv[:min(len(buf), end - off)]], off)
                    if n <= 0:
                        break
                    off += n
                    nbytes += n
            nfiles += 1
        except OSError:
            errors += 1
        finally:
            os.close(fd)
    dt = time.monotonic() - t0
    res = {"order": order, "ranges": has_ranges, "files": nfiles, "mib": round(nbytes / 2**20, 1),
           "seconds": round(dt, 1), "mib_s": round(nbytes / 2**20 / dt, 1) if dt > 0 else None,
           "sort_seconds": round(t_sort, 1), "meta_entries": meta_entries, "meta_seconds": round(t_meta, 1),
           "fiemap_unsupported": nofiemap,
           "skipped_big_mib": round(skipped_big / 2**20, 1), "errors": errors, "budget_mib": args.budget_mb}
    print(json.dumps(res))


# ---------------------------------------------------------------- cached / snapshot

_RESIDENT = bytes(1 if i & 1 else 0 for i in range(256))   # bit 0 di mincore = pagina in cache
_RUN_RE = re.compile(rb"\x01+")


def open_libc():
    libc = ctypes.CDLL(ctypes.util.find_library("c"), use_errno=True)
    libc.mmap.restype = ctypes.c_void_p
    libc.mmap.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_long]
    libc.munmap.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
    libc.mincore.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p]
    return libc


def residency(libc, path):
    """Mappa delle pagine del file in page cache: bytes con 1 (in cache) o 0 per pagina; None se illeggibile."""
    try:
        fd = os.open(path, os.O_RDONLY)
    except OSError:
        return None
    try:
        size = os.fstat(fd).st_size
        if size == 0:
            return b""
        addr = libc.mmap(None, size, mmap.PROT_READ, mmap.MAP_SHARED, fd, 0)
        if addr in (None, ctypes.c_void_p(-1).value):
            return None
        try:
            npages = (size + PAGE - 1) // PAGE
            vec = (ctypes.c_ubyte * npages)()
            if libc.mincore(addr, size, vec) != 0:
                return None
            return bytes(vec).translate(_RESIDENT)
        finally:
            libc.munmap(addr, size)
    finally:
        os.close(fd)


def cached(args):
    libc = open_libc()
    man = load_manifest(args.manifest)
    limit = args.max_file_mb * 2**20 if args.max_file_mb else None
    res_p = tot_p = 0
    for rec in man["files"]:
        ranges = rec.get("ranges")
        if ranges is None and limit and rec["size"] > limit:
            continue
        r = residency(libc, rec["path"])
        if r is None:
            continue
        if ranges is None:
            res_p += r.count(1)
            tot_p += len(r)
        else:                                    # solo le pagine degli intervalli registrati
            for off, length in ranges:
                seg = r[off // PAGE:(off + length + PAGE - 1) // PAGE]
                res_p += seg.count(1)
                tot_p += len(seg)
    pct = round(100 * res_p / tot_p, 1) if tot_p else 0.0
    print(json.dumps({"cached_mib": round(res_p * PAGE / 2**20, 1), "total_mib": round(tot_p * PAGE / 2**20, 1),
                      "pct": pct}))


def snapshot(args):
    """Fotografia, a lancio avvenuto, delle pagine in cache di ogni file del manifest: dopo uno svuotamento
    della cache sono quelle che launcher e gioco hanno letto davvero. Diventano gli intervalli da precaricare
    (riscrive il manifest). Buchi fino a --merge-kb fra due intervalli vengono riempiti: su un disco
    meccanico leggere poco in più costa meno di un salto della testina."""
    libc = open_libc()
    man = load_manifest(args.manifest)
    gap_pages = max(0, args.merge_kb * 1024 // PAGE)
    tot_res = tot_want = nfiles = 0
    for rec in man["files"]:
        r = residency(libc, rec["path"])
        if r is None:
            rec["ranges"] = None                  # illeggibile: al precarico vale il file intero
            continue
        runs = [[m.start(), m.end()] for m in _RUN_RE.finditer(r)]
        merged = []
        for st, en in runs:
            if merged and st - merged[-1][1] <= gap_pages:
                merged[-1][1] = en
            else:
                merged.append([st, en])
        size = rec["size"]
        rec["ranges"] = [[st * PAGE, min(en * PAGE, size) - st * PAGE] for st, en in merged]
        rec["resident"] = r.count(1) * PAGE
        tot_res += rec["resident"]
        tot_want += sum(n for _o, n in rec["ranges"])
        nfiles += 1 if merged else 0
    man["snapshot"] = {"taken": time.strftime("%Y-%m-%dT%H:%M:%S"), "merge_kb": args.merge_kb}
    with open(args.manifest, "w") as f:
        json.dump(man, f, indent=1)
    big = [r for r in man["files"] if r["size"] > args.max_file_mb * 2**20]
    big_want = sum(wanted_bytes(r) for r in big)
    print(json.dumps({"files_with_pages": nfiles, "resident_mib": round(tot_res / 2**20, 1),
                      "to_warm_mib": round(tot_want / 2**20, 1), "big_files": len(big),
                      "big_files_mib": round(sum(r["size"] for r in big) / 2**20, 1),
                      "big_files_to_warm_mib": round(big_want / 2**20, 1)}))


def _ranges_from(r, size, gap_pages):
    merged = []
    for m in _RUN_RE.finditer(r):
        st, en = m.start(), m.end()
        if merged and st - merged[-1][1] <= gap_pages:
            merged[-1][1] = en
        else:
            merged.append([st, en])
    return [[st * PAGE, min(en * PAGE, size) - st * PAGE] for st, en in merged]


def treesnap(args):
    """Fotografia di INTERI alberi di directory (non solo dei file del manifest): trova anche i file aperti,
    letti e chiusi fra due giri del campionatore. Con --add li aggiunge al manifest (prova 1); senza, fa
    solo il resoconto di cosa è in cache oltre agli intervalli registrati (prova 4: cosa è stato letto
    durante il lancio nonostante il precarico)."""
    libc = open_libc()
    man = load_manifest(args.manifest)
    gap_pages = max(0, args.merge_kb * 1024 // PAGE)
    by_path = {os.path.realpath(r["path"]): r for r in man["files"]}
    report = []                                   # (mib, tipo, percorso)
    scanned = new_files = 0
    new_bytes = extra_bytes = 0
    seen = set()

    # 1) file del manifest: pagine in cache fuori dagli intervalli registrati
    for rp, rec in by_path.items():
        seen.add(rp)
        r = residency(libc, rec["path"])
        if r is None:
            continue
        if rec.get("ranges") is None:
            continue
        inside = 0
        for off, length in rec["ranges"]:          # intervalli disgiunti: si sommano senza doppi conteggi
            inside += r[off // PAGE:(off + length + PAGE - 1) // PAGE].count(1)
        extra = r.count(1) - inside
        if extra:
            extra_bytes += extra * PAGE
            report.append((extra * PAGE / 2**20, "fuori-intervalli", rec["path"]))
            if args.add:
                rec["ranges"] = _ranges_from(r, rec["size"], gap_pages)

    # 2) file degli alberi che non sono nel manifest
    for root in args.root or []:
        for dirpath, _dirs, files in os.walk(os.path.realpath(root)):
            for n in files:
                p = os.path.join(dirpath, n)
                if p in seen:
                    continue
                seen.add(p)
                try:
                    st = os.lstat(p)
                except OSError:
                    continue
                if not (st.st_mode & 0o170000 == 0o100000) or st.st_size == 0:
                    continue
                scanned += 1
                r = residency(libc, p)
                if not r:
                    continue
                res = r.count(1)
                if not res:
                    continue
                new_files += 1
                new_bytes += res * PAGE
                report.append((res * PAGE / 2**20, "nuovo", p))
                if args.add:
                    man["files"].append({"path": p, "size": st.st_size, "t": None, "how": "tree",
                                         "container": False, "ranges": _ranges_from(r, st.st_size, gap_pages),
                                         "resident": res * PAGE})
    if args.add:
        with open(args.manifest, "w") as f:
            json.dump(man, f, indent=1)
    report.sort(reverse=True)
    print(json.dumps({"tree_files_scanned": scanned, "new_files": new_files, "new_mib": round(new_bytes / 2**20, 1),
                      "extra_in_manifest_mib": round(extra_bytes / 2**20, 1), "added": bool(args.add)}))
    for mib, kind, p in report[:args.top]:
        print(f"    {mib:8.1f} MiB  {kind:<16} {p}")


def settle(args):
    """Stima della fine del caricamento: primo istante, almeno --min s dopo la finestra (--after), in cui
    nelle ultime --win s il lancio ha letto dal disco meno di --thr-mb MiB. Stampa anche la curva."""
    rows = []
    with open(args.timeline) as f:
        for line in f:
            try:
                t, b = line.split()
                rows.append((float(t), int(b)))
            except ValueError:
                continue
    if not rows:
        print(json.dumps({"settle_s": None, "reason": "curva vuota"}))
        return

    def cum_at(t):
        best = 0
        for tt, bb in rows:
            if tt <= t:
                best = bb
            else:
                break
        return best

    thr = args.thr_mb * 2**20
    result, reason = None, "non stabilizzato"
    for t, b in rows:
        if t < args.after + args.min:
            continue
        if t > args.after + args.max:
            reason = f"oltre {args.max:.0f} s dalla finestra"
            break
        if t - args.win < rows[0][0]:
            continue
        if b - cum_at(t - args.win) < thr:
            result, reason = t, "letture sotto soglia"
            break
    # curva: MiB letti ogni 10 s
    end = rows[-1][0]
    buckets, t = [], 0.0
    while t < end:
        mib = (cum_at(t + 10) - cum_at(t)) / 2**20
        buckets.append(f"{int(t)}:{mib:.0f}")
        t += 10
    print(json.dumps({"settle_s": result, "reason": reason, "total_mib": round(rows[-1][1] / 2**20, 1)}))
    print("    MiB letti ogni 10 s (secondo:MiB): " + " ".join(buckets))


def roots(args):
    """Radici da fotografare ricavate dal manifest (prefix e runner visti nei processi), una per riga."""
    man = load_manifest(args.manifest)
    r = man.get("roots") or {}
    for p in sorted(set(r.get("prefix", []) + r.get("runner", []))):
        if os.path.isdir(p):
            print(p)


# ---------------------------------------------------------------- summary

def summary(args):
    """Riassunto del manifest per categorie (prefissi di percorso passati come nome=percorso)."""
    man = load_manifest(args.manifest)
    cats = []
    for c in args.cat or []:
        name, _, p = c.partition("=")
        if p:
            cats.append((name, os.path.realpath(p).rstrip("/") + "/"))
    agg = {}
    big = 0
    for rec in man["files"]:
        rp = os.path.realpath(rec["path"])
        name = next((n for n, p in cats if rp.startswith(p)), "altro")
        a = agg.setdefault(name, {"files": 0, "mib": 0.0})
        a["files"] += 1
        a["mib"] += rec["size"] / 2**20
        if rec["size"] > args.max_file_mb * 2**20:
            big += 1
    for name, a in sorted(agg.items(), key=lambda kv: -kv[1]["mib"]):
        print(f"  {name:<12} {a['files']:>6} file  {a['mib']:>9.1f} MiB")
    print(f"  file oltre {args.max_file_mb} MiB (esclusi dal precarico): {big}")
    if man.get("unresolved"):
        print(f"  percorsi del container non ricondotti all'host: {len(man['unresolved'])} (es. {man['unresolved'][:3]})")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sample")
    s.add_argument("--scope", default="")
    s.add_argument("--prefix", default="")
    s.add_argument("--seconds", type=float, default=180)
    s.add_argument("--interval", type=float, default=1.0)
    s.add_argument("--stop-file", default="")
    s.add_argument("--index-root", action="append", help="cartelle dove cercare i file visti nel container")
    s.add_argument("--extra", action="append", help="file da includere sempre")
    s.add_argument("--out", default="")
    s.add_argument("--io-out", default="", help="file della curva delle letture (tempo, byte cumulati)")
    s.add_argument("--io-only", action="store_true", help="solo la curva delle letture, niente manifest")
    s.add_argument("--t-offset", type=float, default=0.0, help="secondi già trascorsi dal lancio")
    w = sub.add_parser("warm")
    w.add_argument("--manifest", required=True)
    w.add_argument("--order", choices=["fiemap", "inode", "none"], default="fiemap")
    w.add_argument("--budget-mb", type=int, default=4096)
    w.add_argument("--max-file-mb", type=int, default=256)
    w.add_argument("--meta-root", action="append", help="albero di cui ricaricare i metadati (directory/inode)")
    w.add_argument("--no-meta", action="store_true", help="niente scansione dei metadati")
    c = sub.add_parser("cached")
    c.add_argument("--manifest", required=True)
    c.add_argument("--max-file-mb", type=int, default=0)
    n = sub.add_parser("snapshot")
    n.add_argument("--manifest", required=True)
    n.add_argument("--merge-kb", type=int, default=256)
    n.add_argument("--max-file-mb", type=int, default=256)
    t = sub.add_parser("treesnap")
    t.add_argument("--manifest", required=True)
    t.add_argument("--root", action="append")
    t.add_argument("--merge-kb", type=int, default=256)
    t.add_argument("--add", action="store_true")
    t.add_argument("--top", type=int, default=15)
    st = sub.add_parser("settle")
    st.add_argument("--timeline", required=True)
    st.add_argument("--after", type=float, required=True)
    st.add_argument("--min", type=float, default=20)
    st.add_argument("--max", type=float, default=300)
    st.add_argument("--win", type=float, default=10)
    st.add_argument("--thr-mb", type=float, default=4)
    ro = sub.add_parser("roots")
    ro.add_argument("--manifest", required=True)
    m = sub.add_parser("summary")
    m.add_argument("--manifest", required=True)
    m.add_argument("--cat", action="append")
    m.add_argument("--max-file-mb", type=int, default=256)
    args = ap.parse_args()
    {"sample": sample, "warm": warm, "cached": cached, "snapshot": snapshot, "treesnap": treesnap, "settle": settle, "roots": roots, "summary": summary}[args.cmd](args)


if __name__ == "__main__":
    main()
