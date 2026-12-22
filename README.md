# ULTIMO TAGLIO

**Italiano** · [English](README.en.md)

**Simulatore di disinnesco di un ordigno di scena, da film.** Un attrezzo di repertorio
sul banco, un display che scende, una borsa di strumenti e nessun colore che voglia dire
qualcosa: il filo giusto si trova misurando, non indovinando.

Ogni seme genera un ordigno diverso. Si orbita, si apre, si ispeziona, si misura, si
taglia. Tutto quello che serve a decidere è sul banco e si può indagare; niente è scritto
sull'isolante.

**Online: <https://timrouter.dns.army/ultimo-taglio/>**

![La valigetta aperta sul banco](docs/img/valigetta.jpg)

> È un gioco, un tributo ai cliché del cinema: il filo rosso e il filo blu, il timer che
> si ferma a un secondo, il complice alla radio, il falso finale. Ogni pezzo è un oggetto
> di finzione: nomi, percorsi e «metodi» valgono solo dentro questo copione. Non descrive
> ordigni reali, né come si costruiscono, né come si neutralizzano fuori da un set.

## Come si gioca

1. **Si mette in sicura la copertura.** Due coccodrilli sul microswitch, poi il cacciavite
   sulle chiusure. Al contrario, il contatto chiude e la scena finisce lì.
2. **Si indaga.** Ogni modulo si ispeziona da vicino; la lampada UV fa brillare una cifra
   dipinta da qualche parte sul guscio, il cluster lampeggia la seconda, l'antenna batte
   la terza allo stetoscopio, la quarta si ricava contando i fili.
3. **Si misura.** Il multimetro legge il verso e il percorso di ogni tratto: cella,
   giunti, perle di senso, relè. Il taccuino disegna lo schema man mano che lo scopri.
4. **Si taglia.** Un filo sta sul percorso dalla cella all'innesco, ed è una trappola.
   Uno tiene chiusa la linea dell'inibitore, ed è quello giusto. A volte la linea si
   sdoppia e di tagli ne servono due.

## Che cosa c'è dentro

- **Ordigni generati dal seme**: tre carrozzerie (valigetta, cilindro, console), fino a
  14 fili su due reti disgiunte, giunti, rami ciechi, ritorni morti, perle di senso e
  fili con l'anima interrotta sotto la guaina, che solo il multimetro smaschera.
- **Un simulatore di circuito vero**, piccolo ma coerente: i ruoli dei fili non sono
  etichette ma conseguenze del grafo. I test verificano che ogni scena sia risolvibile e
  che multimetro, taccuino e logica raccontino la stessa storia.
- **Undici attrezzi tenuti in mano**, modellati in 3D: occhio, maneggio, pinzette,
  multimetro, stetoscopio, nastro, tronchese, cacciavite, brugola, coccodrilli, pila di
  servizio. La mano trema sotto i venti secondi.
- **I cliché, come meccaniche**:
  - il **filo del quarzo**: tagliarlo non ferma il timer, lo fa correre al doppio;
  - il **secondo timer nascosto**: apri la linea, il display si ferma, e sotto l'innesco
    parte un altro conteggio, corto. Lo ferma solo il filo del morsetto TEST;
  - il **complice alla radio**, con lo schema davanti: dice quante trappole ci sono, mai
    quale filo. Ma una trasmissione vicino a un'antenna in ascolto la sveglia;
  - la **cifra sotto la base**: la camera non ci arriva, bisogna sollevare l'ordigno con
    la mano. E prima va bloccato il grano d'inclinazione;
  - il piatto inciso con le sue bugie («TAGLIA IL ROSSO»).
- **Prova guidata** per chi comincia: un ordigno facile, senza orologio, in nove passi. La
  guida legge lo stato della scena, non un copione: chi corre avanti la ritrova già lì, chi
  sbaglia una cifra viene rimandato a guardare.
- **Tre modi di giocare**:
  - **Il film**: dodici scene in tre atti, ognuna con la sua regola e il regista che
    commenta;
  - **Piano sequenza**: una scena dopo l'altra senza stacchi, sempre più difficili e più
    corte; un terzo del tempo che avanzi ti segue nella successiva;
  - **Scena libera**: tre parti (comparsa, caratterista, protagonista), prova generale
    senza orologio, scena del giorno uguale per tutti, e nove regole facoltative che
    ritoccano il punteggio (blackout, display rotto, tronchese spuntata…).
- **Registro e statistiche**: scheda di ogni scena con punteggio riga per riga e voto
  della critica, carriera, hall of fame, graduatoria fra interpreti, sedici premi.
  Profili liberi, senza password, esportabili e importabili come codice di testo. Tutto
  resta nel browser.
- **Sfide**: a fine scena si copia il risultato con un link che apre, a chi lo riceve, lo
  stesso ordigno con le stesse regole.
- **Regia**: volumi separati per effetti, ambiente del set, colonna sonora e voce, qualità
  d'immagine, scosse disattivabili, schermo intero. In pausa il banco è coperto: non si
  studia a orologio fermo.
- **Qualità automatica**: il gioco misura i fotogrammi e, se il computer fatica, alleggerisce
  l'immagine da solo e lo dice. Torna su quando può, ma solo dove il cambio non si vede.
- **Due lingue**, italiano e inglese: si cambia dalla testata in qualunque momento, anche a
  scena aperta. Al primo avvio decide la lingua del browser, o `?lang=it` / `?lang=en`
  nell'indirizzo.
- **Cinema**: ciak d'apertura con la camera che entra sul banco, letterbox, colonna sonora di
  tensione generata al volo, esplosione e luce verde di sollievo.
- **Un set vero intorno all'ordigno**: banco di legno, tappeto di cuoio cucito, teatro di posa
  sullo sfondo, un Fresnel al tungsteno che taglia la polvere. Occlusione ambientale,
  profondità di campo, bagliore, correzione colore da pellicola; i raggi X sono una lastra,
  la vernice UV brilla davvero, l'esplosione è fuoco, scintille, fumo e onda d'urto.

- **Il sonoro del set**: l'aria del teatro di posa, le lampade che ronzano, un passo lontano;
  il neon della lampada UV, le scintille del taglio, il ciak che batte, i rottami che
  ricadono sul banco dopo lo scoppio. Nessuna registrazione: è tutto calcolato al momento.

## Galleria

| | |
|---|---|
| ![Cilindro](docs/img/cilindro.jpg) | ![Console](docs/img/console.jpg) |
| Il **cilindro**: una capsula nella sua culla. | La **console**: un mobile da regia con la cappa di vetro. |
| ![Taccuino](docs/img/taccuino.jpg) | ![Secondo timer](docs/img/gemello.jpg) |
| Il **taccuino**: lo schema si disegna man mano che misuri. | Il **falso finale**: display fermo, e il gemello che conta. |
| ![Cifra UV sotto la base](docs/img/uv-sotto.jpg) | ![Radio](docs/img/radio.jpg) |
| La cifra **sotto la base**, visibile solo sollevando la valigetta alla luce UV. | Il **complice alla radio**: fatti sulla scena, mai quale filo. |
| ![Prova guidata](docs/img/prova-guidata.jpg) | ![Regia](docs/img/regia.jpg) |
| La **prova guidata**: un passo alla volta, con i morsetti giusti che si accendono. | La **regia**: volumi, qualità dell'immagine e tutti i comandi. |
| ![Raggi](docs/img/raggi.jpg) | ![Esplosione](docs/img/esplosione.jpg) |
| I **raggi**: il guscio diventa una lastra. | **Fine rullo**: il taglio era quello sbagliato. |

**Sala prova**: prova guidata, film, piano sequenza, scena del giorno e scena libera con le regole a scelta.

![Sala prova](docs/img/sala-prova.jpg)

**Titoli di coda**: la scheda di una scena, con punteggio e fasi.

![Scheda di scena](docs/img/titoli-di-coda.jpg)

## Avvio

Serve Node.js 22 o successivo.

```bash
npm install
npm run dev        # server di sviluppo
npm test           # 72 test: generazione, circuito, logica, guida, bilanciamento, statistiche, lingue, qualità
npm run build      # controllo dei tipi + sito statico in dist/
```

Il build è un sito statico con base relativa: si serve da qualunque cartella. Il gioco è in
italiano e in inglese, ed è pensato **solo per PC**: mouse, tastiera e uno schermo largo.

### Comandi

| Tasto | Azione |
|---|---|
| Trascina / rotella | Orbita e zoom della camera |
| Doppio clic su un modulo | Ispezione ravvicinata (Esc per tornare) |
| `O` `G` `Z` · `M` `S` `N` · `C` `V` `B` `K` `L` | Attrezzi: occhio, maneggio, pinzette · multimetro, stetoscopio, nastro · tronchese, cacciavite, brugola, coccodrilli, pila |
| `Q` | Torna all'attrezzo di prima |
| `P` | Pausa |
| `T` | Taccuino: schema del circuito |
| `U` `X` `E` | Lampada UV, raggi, vista esplosa |
| `F` `R` | Inquadra la selezione, camera a casa |
| `0`–`9` `Invio` `Backspace` | Tastierino |
| `Esc` | Archivio di scena (il copione) |

Con il **maneggio** in mano il tasto sinistro solleva e inclina l'ordigno, il destro
continua a muovere la camera.

## Struttura

| Percorso | Contenuto |
|---|---|
| `src/game/generate.ts` | Generazione dal seme: reti, giunti, esche, quarzo, gemello |
| `src/game/circuit.ts` | Simulatore: archi diretti, perle, relè, percorsi, classi dei fili |
| `src/game/logic.ts` | Riduttore puro del gioco: attrezzi, guardie, orologio, finali |
| `src/game/tuning.ts` | Durate e bilanciamento, con il tempo necessario stimato per passo |
| `src/game/campaign.ts` | Il film: dodici scene e le regole di scena |
| `src/game/sequence.ts` | Piano sequenza |
| `src/game/stats.ts`, `save.ts` | Scheda di scena, punteggio, premi, profili |
| `src/game/guide.ts` | Prova guidata: il passo giusto letto dallo stato della scena |
| `src/game/share.ts` | Sfide: link e testo del risultato |
| `src/game/i18n.ts`, `en.ts` | Le due lingue: funzione `t()` e dizionario inglese |
| `src/game/settings.ts` | Preferenze: volumi, qualità, scosse |
| `src/game/autoQuality.ts` | Qualità automatica: quando scendere, quando riprovare a salire |
| `src/game/synth.ts` | Le ricette dei suoni: esplosione, scintille, ambiente, eco della sala |
| `src/game/audio.ts` | Il banco del suono nel gioco, colonna di tensione e voce della radio |
| `src/game/scene/` | Scena 3D: gusci, moduli, fili, attrezzi in mano, finale |
| `src/game/scene/bake.ts` | Fusione delle geometrie ferme e indice dei triangoli per il puntatore |
| `src/game/scene/Stage.tsx`, `surfaces.ts` | Il set: banco, teatro di posa, luce nella polvere; legno, cuoio e cemento calcolati sulla scheda video |
| `src/game/scene/grade.ts` | Correzione colore, frangia, grana, onda d'urto |
| `src/game/scene/pyro.tsx`, `accents.tsx` | Fuoco, scintille, fumo; luci di passaggio |
| `src/game/ui/` | Interfaccia: sala prova, scheda, taccuino, registro, film, regia |
| `public/models/` | Modelli 3D in formato GLB |
| `deploy/` | Pubblicazione su un server Apache (script e configurazione) |

## Tecnologie

Vite 8, React 19, TypeScript, three.js con React Three Fiber e drei, postprocessing,
zustand, Tailwind 4, vitest. La logica è un riduttore puro senza dipendenze dalla scena:
i test la giocano per intero su centinaia di semi.

I modelli arrivano come decine di parti ciascuno: quelle che non si muovono e non si
accendono vengono fuse al caricamento, e un BVH (`three-mesh-bvh`) tiene leggero il
puntatore. Le ombre si ridisegnano a fotogrammi alterni. Legno, cuoio,
cemento e mattoni non sono immagini scaricate: li calcola uno shader all'avvio. I caratteri sono serviti dal sito: a runtime non c'è
nessuna risorsa esterna.

### Qualità automatica

Ogni tre secondi una finestra di fotogrammi diventa una cadenza, senza contare i pochi
peggiori. Sotto i 42 al secondo per due finestre di fila, o sotto i 24 in una sola, si scende
di un livello. Per risalire aspetta il salone o il ciak d'apertura, e se un livello ha già
fallito lo riprova dopo dieci minuti, poi quaranta, e così via. Se scendere non guadagna
niente, la colpa non è dell'immagine: rende il livello di partenza e non ci riprova.
Il giudice è una funzione pura, e i test gli fanno passare serate intere su computer finti.

### Il suono

Rumore filtrato e oscillatori, con Web Audio. Ogni suono è una ricetta che riceve il banco su
cui suonare: la stessa suona nel gioco e, fuori linea, finisce in un file da misurare. In
fondo alla catena un compressore e un tetto impediscono allo scoppio di gracchiare.

### Le due lingue

Le frasi si scrivono in italiano dove servono, dentro `t("…")`; l'inglese sta in `en.ts`, con
la frase italiana come chiave. Un test legge i sorgenti e fallisce se a una frase manca
l'inglese, se una non serve più o se resta dell'italiano fuori dal dizionario. Un altro
gioca le stesse scene nelle due lingue e pretende lo stesso esito.

## Origine e crediti

- La prima versione è nata come prototipo in Grok App Builder; qui è stata riscritta in
  un progetto pulito e poi estesa (simulatore di circuito, modelli, attrezzi, campagna,
  statistiche, cliché).
- I modelli 3D di carrozzerie e moduli sono stati generati con
  [Thrixel](https://thrixel.com) da descrizioni testuali. Gli attrezzi sono procedurali.
- Caratteri: IBM Plex Mono, Literata e Oswald (SIL Open Font License), via Fontsource.
- Sviluppato con [Claude Code](https://claude.com/claude-code).

## Licenza

Il codice è software libero, distribuito con licenza
[GNU General Public License versione 3](LICENSE). Puoi usarlo, studiarlo, modificarlo e
ridistribuirlo alle stesse condizioni, senza alcuna garanzia.

## Limiti noti

- La qualità **alta** chiede una scheda grafica dedicata. Su una integrata il gioco scende da
  solo, fino alla **bassa**: niente occlusione, sfocatura né polvere.
- Quando il livello cambia a scena aperta l'immagine si ferma per un momento. L'orologio
  della scena non lo fa pagare per intero.
- Pensato per il PC: su telefono non è né comodo né previsto.
- La voce del complice usa la sintesi vocale del browser e parla solo dove è installata
  una voce della lingua scelta; altrove restano il fruscio e il testo.
- Cambiando lingua a scena aperta cambia tutto quello che è a schermo, tranne ciò che
  registro e appunti avevano già scritto.
- Statistiche e profili vivono nel `localStorage` del browser: per portarli altrove si
  usa l'esportazione dal camerino.

## Novità

**0.5.1**

- L'avviso «Il computer faticava» resta a schermo sette secondi pieni anche se il cambio di
  livello blocca l'immagine, e ricompare sempre quando serve.

**0.5.0**

- Qualità automatica: se il computer fatica l'immagine si alleggerisce da sola. Chi aveva
  scelto a mano media o bassa la ritrova; dalla regia si può sempre decidere.
- Sugli schermi molto densi ogni livello ha un tetto di pixel.
- Sonoro rifatto: esplosione, taglio con le scintille, ciak, coperchio, messa in salvo.
- Ambiente del set, con il suo volume: aria, lampade, neon UV, raggi, rumori fuori scena.

**0.4.0**

- Nuova resa grafica: set ricostruito, luci e materiali fisici, occlusione ambientale, luce
  nella polvere, correzione colore da pellicola.
- Fili in PVC con capicorda, morsetti torniti, targa incisa nell'ottone, display a sette
  segmenti con i segmenti spenti in trasparenza, vetro con le impronte.
- Raggi X, cifra UV, scintille del taglio ed esplosione rifatti.
- Nuova interfaccia: sala prova come una locandina sul set vivo, fasi della scena su una
  striscia di pellicola, orologio a sette segmenti, ciak che batte.
- La camera non finisce più sotto il banco.

**0.3.0**

- Il gioco è anche in inglese: interfaccia, film, archivio, prova guidata, voce alla radio.
- README in inglese.

**0.2.0**

- Corretto un difetto grave della 0.1: con gli effetti accesi, uscendo da un'ispezione
  ravvicinata l'immagine restava congelata.
- Prova guidata, sfide con link, pausa, regia, scorciatoie per tutti gli attrezzi.
- L'orologio aspetta che i modelli siano sul banco; barra di caricamento.
- Borsa compatta con tutti gli attrezzi in vista, registro di scena consultabile, grana
  solo sull'immagine e non più sui testi.
- Più del doppio dei fotogrammi al secondo.

**0.1.0** — prima versione pubblica.
