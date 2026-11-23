#!/usr/bin/env bash
# X-Launcher — prova delle presentazioni automatiche dal terminale (v3.3.18-dev.3, step 1; template dalla dev.4).
#
# Serve finché la Dashboard non ha «Crea presentazione» (step 3). Usa le stesse rotte della Dashboard
# (/api/media/slideshow, /api/media/music) col token del demone. Da v3.4.28-dev.1 il risultato va fra le
# clip salvate del gioco (sezione Multimedia → scheda del gioco → Clip).
#
#   bash scripts/slideshow.sh                                    # cartelle dei giochi con screenshot
#   bash scripts/slideshow.sh music                              # brani della cartella Musica
#   bash scripts/slideshow.sh templates                          # template (standard e personalizzati)
#   bash scripts/slideshow.sh "<cartella>" [durata] [formato] [template] [brano] [titolo]
#        durata 7|15|30|45 (predefinita 15), formato 16:9|9:16 (predefinito 16:9),
#        template classico|dinamico|cinema|<personalizzato> (predefinito classico),
#        brano relativo alla cartella Musica (assente = quello del template, se ne ha uno; "" = nessuno),
#        titolo ("" = quello del gioco).
#        Usa tutti gli screenshot della cartella dal più vecchio: quelli che non stanno nella durata
#        restano fuori (il demone dice quanti).
#   bash scripts/slideshow.sh status | cancel
#
# Variabili: XL_URL (predefinito http://127.0.0.1:3000; 3001 con il server locale di una copia di sviluppo).
set -u
URL="${XL_URL:-http://127.0.0.1:3000}"
TOKEN_FILE="$HOME/.local/share/x-launcher/api-token"
MEDIA="$HOME/.local/share/x-launcher/multimedia"
[ -r "$TOKEN_FILE" ] || { echo "Token del demone non trovato: $TOKEN_FILE"; exit 1; }
TOKEN="$(cat "$TOKEN_FILE")"
api() { curl -sS -H "X-XLauncher-Token: $TOKEN" -H 'Content-Type: application/json' "$@"; }
pretty() { if command -v python3 >/dev/null; then python3 -m json.tool; else cat; fi; }

case "${1:-}" in
  "")
    echo "Cartelle con screenshot in $MEDIA:"
    # colonne allineate anche con caratteri come ™ (printf conta i byte, Python i caratteri)
    MEDIA="$MEDIA" python3 -c '
import os, re
root = os.environ["MEDIA"]
rows = []
for d in sorted(os.listdir(root)) if os.path.isdir(root) else []:
    p = os.path.join(root, d, "Screenshot")
    if os.path.isdir(p):
        rows.append((d, sum(1 for f in os.listdir(p) if re.search(r"\.(jpe?g|png)$", f, re.I))))
w = max([len(r[0]) for r in rows] + [10])
for d, n in rows: print("  %s  %d screenshot" % (d.ljust(w), n))'
    exit 0 ;;
  music)  api "$URL/api/media/music" | pretty; exit 0 ;;
  templates) api "$URL/api/media/slideshow/templates" | pretty; exit 0 ;;
  status) api "$URL/api/media/slideshow" | pretty; exit 0 ;;
  cancel) api -X DELETE "$URL/api/media/slideshow" | pretty; exit 0 ;;
esac

FOLDER="$1"; DUR="${2:-15}"; FMT="${3:-16:9}"; TPL="${4:-classico}"; MUSIC="${5:-}"; MUSIC_SET="${5+1}"; TITLE="${6:-}"
[ -d "$MEDIA/$FOLDER/Screenshot" ] || { echo "Nessuna cartella Screenshot in $MEDIA/$FOLDER"; exit 1; }

BODY="$(FOLDER="$FOLDER" DUR="$DUR" FMT="$FMT" TPL="$TPL" MUSIC="$MUSIC" MUSIC_SET="$MUSIC_SET" TITLE="$TITLE" DIR="$MEDIA/$FOLDER/Screenshot" python3 -c '
import json, os, re
d = os.environ["DIR"]
imgs = sorted(f for f in os.listdir(d) if re.search(r"\.(jpe?g|png)$", f, re.I))
body = {"folder": os.environ["FOLDER"], "images": imgs[:40], "format": os.environ["FMT"],
        "duration": int(os.environ["DUR"]) if os.environ["DUR"].isdigit() else 0, "lang": "it",
        "template": os.environ["TPL"]}
# brano non indicato = quello del template (se ne ha uno); "" = nessuno
if os.environ["MUSIC_SET"]: body["music"] = os.environ["MUSIC"]
if os.environ["TITLE"]: body["title"] = os.environ["TITLE"]
print(json.dumps(body))')"

START="$(api -X POST "$URL/api/media/slideshow" -d "$BODY")"
echo "$START" | pretty
printf '%s' "$START" | grep -q '"success": *true' || exit 1

trap 'api -X DELETE "$URL/api/media/slideshow" >/dev/null; echo; echo "Annullata."; exit 130' INT
while sleep 1; do
  read -r STATE PROG FILE ERR < <(api "$URL/api/media/slideshow" | python3 -c '
import json,sys
j=(json.load(sys.stdin).get("job") or {})
print(j.get("state","-"), int(100*j.get("progress",0)), j.get("file","-"), (j.get("error") or "-").replace(" ","_")[:200])')
  printf '\r  %-10s %3s%%' "$STATE" "$PROG"
  case "$STATE" in
    running) ;;
    done) echo; echo "Fatta: salvata fra le clip del gioco ($FOLDER/Clip/$FILE)."; exit 0 ;;
    *) echo; echo "Non riuscita: $STATE ${ERR//_/ }"; exit 1 ;;
  esac
done
