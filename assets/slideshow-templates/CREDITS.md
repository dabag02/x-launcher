# Brani dei template standard delle presentazioni

I file audio non sono nel pacchetto del codice: vanno copiati nella cartella del template con il nome
indicato (vedi CHANGELOG-20, v3.3.18-dev.5). Senza il file il template funziona senza musica predefinita.
I crediti (campo `credits` di ogni `template.json`) finiscono nel `.json` della presentazione
(`musicCredits`) e vanno riportati quando la si pubblica.

| Template | File | Brano | Autore | Crediti | Licenza |
|---|---|---|---|---|---|
| classico | `classico/walking_to_the_park_at_3_a.m.mp3` | Walking to the Park at 3 A.M. | Purple Cat | «Dall'album Indigo Dreams (2019) by Purple Cat» | CC-BY 4.0 — https://opengameart.org/content/walking-to-the-park-at-3-am (indicata dall'utente il 18/11/2026) |
| dinamico | `dinamico/hero_immortal.mp3` | Hero Immortal | Trevor Lentz | «Trevor Lentz» | CC-BY-SA 3.0 — https://opengameart.org/content/hero-immortal |
| cinema | `cinema/roaming_the_desert_with_brendan_fraser.mp3` | Roaming the Desert with Brendan Fraser | OceanKing | «OceanKing» | Pixabay Content License (non Creative Commons): uso gratuito anche nei video, attribuzione non obbligatoria (i crediti sono una cortesia); vietato distribuire il file audio da solo, così com'è |

Note sulle licenze:
- Pixabay: il brano di OceanKing si può usare nelle presentazioni e nei video pubblicati, ma il file `.mp3` non va
  ridistribuito così com'è. Per questo i brani non sono nel pacchetto del codice: se X-Launcher venisse
  pubblicato, il file di OceanKing non va messo nel repository (va scaricato da Pixabay da chi installa).
- CC-BY 4.0 (Purple Cat) richiede l'attribuzione (autore, titolo, licenza e link), senza obbligo di stessa licenza.
- CC-BY-SA richiede l'attribuzione (autore, titolo, licenza e link) e che i lavori derivati restino con la
  stessa licenza: per una presentazione pubblicata su YouTube i crediti vanno nella descrizione.
- I brani dalla cartella Musica dell'utente non sono distribuiti con X-Launcher: la responsabilità
  dei diritti è di chi li usa.
