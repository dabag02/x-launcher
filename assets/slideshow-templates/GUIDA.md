# Template delle presentazioni — guida

Un template decide l'aspetto di una presentazione: transizioni, movimento delle immagini, colore,
bande, impaginazione e font del titolo, dissolvenza finale e brano predefinito. Non decide la durata,
che si sceglie nella finestra «Crea presentazione» (7, 15, 30 o 45 s).

## Dove stanno

- **Standard** (sola lettura): `assets/slideshow-templates/<id>/` nel progetto, cioè `classico`,
  `dinamico` e `cinema`.
- **Personalizzati**: `~/.local/share/x-launcher/slideshow-templates/<id>/`, una cartella per template.
  Il nome della cartella è l'id del template: lettere minuscole, cifre, `-` e `_`, al massimo 41 caratteri.
  Non può avere lo stesso nome di uno standard.

Ogni cartella contiene un `template.json`. Può contenere anche un font (`.ttf`/`.otf`) e un brano
(`.mp3`, `.ogg`, `.opus`, `.flac`, `.m4a`, `.wav`) usati dal template.

## Come se ne crea uno

1. Multimedia → scheda di un gioco → Screenshot → **Crea presentazione** → **Gestisci**.
2. Su un template, **Duplica**: nasce `<id>-copia` fra i personalizzati, col nome «… (copia)».
   La copia contiene il `template.json` e i file del template d'origine (font e brano nella sua cartella).
3. Apri il `template.json` della cartella indicata sotto il nome e modificalo come descritto qui sotto.
4. Riapri **Gestisci**: l'anteprima mostra la slide del titolo con le modifiche. Se il template non è
   valido, la riga lo dice con l'elenco degli errori e il template non si può usare finché non li correggi.

Dalla Dashboard un template personalizzato si può anche **Rinominare** (cambia solo il campo `name`
nella lingua della Dashboard) ed **Eliminare** (con conferma: cancella la cartella intera).

Dal terminale: `bash scripts/slideshow.sh templates` elenca i template con gli errori e gli avvisi.

## Formato di `template.json` (versione 1)

Tutte le chiavi sono facoltative tranne `name`. Chiavi sconosciute, valori del tipo sbagliato o fuori
dall'intervallo rendono il template non valido: nel template si **sceglie** da elenchi e intervalli,
non si scrivono filtri di ffmpeg (il comando lo costruisce X-Launcher).

```json
{
  "version": 1,
  "name": { "it": "Il mio template", "en": "My template" },
  "description": { "it": "Dissolvenze lente e colori caldi", "en": "Slow fades and warm colours" },
  "transitions": ["fade", "smoothleft"],
  "transitionS": 0.8,
  "motion": "zoom",
  "zoom": 0.06,
  "look": { "saturation": 1, "brightness": 0, "warmth": 0.05, "letterbox": false },
  "title": {
    "layout": "center",
    "font": "NotoSans-BlackItalic.ttf",
    "subFont": "NotoSans-Regular.ttf",
    "color": "#ffffff",
    "subColor": "#ffffff",
    "accent": "#2b7fff",
    "blur": 24,
    "darken": -0.25,
    "shadow": true
  },
  "fadeOutS": 1.0,
  "music": "brano.mp3",
  "credits": { "it": "Musica di …", "en": "Music by …" }
}
```

| Chiave | Valori | Effetto |
|---|---|---|
| `version` | `1` | versione del formato |
| `name` | testo (max 80) o `{ "it": …, "en": … }` | nome mostrato nella Dashboard |
| `description` | come `name` (max 160) | descrizione accanto all'anteprima |
| `transitions` | da 1 a 8 nomi, vedi sotto | transizioni fra le slide, usate a giro |
| `transitionS` | 0.2 – 1.5 (s) | durata della transizione; se la slide è breve si accorcia (al massimo un terzo della slide) |
| `motion` | `zoom`, `pan`, `none` | zoom lento alternato dentro/fuori, scorrimento laterale alternato, immagine ferma |
| `zoom` | 0 – 0.15 | ingrandimento dello zoom (0.06 = 6 %) o margine dello scorrimento |
| `look.saturation` | 0.3 – 1.6 | saturazione (1 = invariata) |
| `look.brightness` | -0.3 – 0.3 | luminosità (0 = invariata) |
| `look.warmth` | -0.3 – 0.3 | calore: positivo verso l'arancio, negativo verso il blu |
| `look.letterbox` | `true` / `false` | bande nere 2.39:1 su ogni slide |
| `title.layout` | `center`, `side`, `cinema` | titolo centrato; in un pannello scuro a sinistra con barra colorata (16:9) o in una fascia in basso (9:16); centrato con le date nella banda in basso (da usare con `letterbox`) |
| `title.font`, `title.subFont` | nome di un file `.ttf`/`.otf` | prima nella cartella del template, poi in `assets/fonts/` (Noto Sans: `NotoSans-Regular`, `-Italic`, `-Medium`, `-MediumItalic`, `-Bold`, `-BoldItalic`, `-Black`, `-BlackItalic`, `-LightItalic`) |
| `title.color`, `title.subColor`, `title.accent` | `#rrggbb` | colore del titolo, delle date e della barra del layout `side` |
| `title.blur` | 0 – 60 | sfocatura del fondo della slide del titolo |
| `title.darken` | -0.6 – 0 | scurimento del fondo della slide del titolo |
| `title.shadow` | `true` / `false` | ombra sotto il titolo |
| `fadeOutS` | 0 – 2 (s) | dissolvenza al nero alla fine |
| `music` | nome di un file audio nella cartella del template | brano predefinito; se il file manca il template si usa senza musica (avviso nella lista) |
| `credits` | come `name` (max 160) | crediti del brano: vanno nel testo proposto per YouTube |

**Transizioni ammesse**: `fade`, `fadeblack`, `fadewhite`, `dissolve`, `slideleft`, `slideright`,
`slideup`, `slidedown`, `smoothleft`, `smoothright`, `smoothup`, `smoothdown`, `wipeleft`, `wiperight`,
`wipeup`, `wipedown`, `circleopen`, `circleclose`, `radial`, `hblur`, `zoomin`, `squeezeh`, `squeezev`,
`diagtl`.

I file si indicano solo per nome, senza `/`; quelli che escono dalla cartella del template (anche con un
collegamento simbolico) non vengono usati. `template.json` deve essere un file normale di al massimo 16 KB.

## Brani e diritti

Un brano messo in un template personalizzato resta sul tuo computer; i crediti in `credits` finiscono nel
testo proposto quando condividi la presentazione. Le licenze dei brani dei template standard sono in
`CREDITS.md`.
