# NAPOLI RUN — Motorini Madness

Un endless runner 3D tra Via Toledo, Quartieri Spagnoli, Lungomare Caracciolo, Spaccanapoli, Piazza del Plebiscito e Porta Nolana. Gli otto tipi di motorini e gli edifici sono realizzati con geometrie procedurali. Il protagonista e gli NPC combinano volti anatomici, abiti modellati e articolazioni. Il murale di Diego è un ritratto dipinto originale generato per questo gioco.

## Giocare subito

Apri `NAPOLI-RUN.html` in Chrome, Edge, Firefox o Safari con WebGL attivo. La copia HTML contiene tutto il gioco, il murale, la musica e le voci e funziona senza connessione. Il record viene conservato nel browser, se l’archiviazione locale è disponibile. Il menu ripete Tarantella Napoletana di Paolo Argento. Se il browser blocca la riproduzione automatica, interagisci con il menu. Il pulsante ♫ disattiva o riattiva l’audio.

La corsa parte con un brano scelto a caso tra la tarantella del menu e la musica originale. Le tracce si alternano ogni tre minuti di corsa con audio attivo, con tre secondi di dissolvenza. RIPROVA azzera il tempo e riparte da capo con un brano casuale.

Per il sorgente separato, servi la cartella `dist` con un server HTTP statico. Non occorrono installazioni di pacchetti o un processo di compilazione.

## Ordini e grafica

Raccogli ogni fetta della stessa fila per ottenere 100 punti extra per il moltiplicatore attivo. Ogni fila completa consecutiva aumenta il bonus di altri 100 punti base, fino a 500. Una fetta persa interrompe la serie.

Durante la corsa il selettore grafico mostra gli FPS. Ultra mantiene la densità nativa della finestra entro i limiti WebGL e ombre a 2048 × 2048. Auto limita la risoluzione a 2560 × 1440. Leggera disattiva le ombre dinamiche. Solo Auto e Leggera riducono la risoluzione interna se la media scende sotto 50 FPS e la recuperano gradualmente dopo un periodo stabile. Per rigenerare il limone e il pino in dist/assets/giardino.json esegui `blender -b --factory-startup -P tools/garden.py` con Blender 5.3 e ricrea il file offline.

## Comandi

- A / D oppure frecce sinistra / destra: cambia corsia.
- Spazio / W / freccia su: salta casse di frutta o di pesce, pizze, sacchi e buche.
- S / freccia giù: scivola sotto il bucato. In aria accelera la discesa e inizia la scivolata appena tocchi terra.
- P / Esc: pausa e riprendi.
- Sul telefono scorri sulla pista verso destra o sinistra per spostarti di una corsia, verso l’alto per saltare e verso il basso per scivolare. Il comando scatta mentre il dito è ancora sullo schermo.

I motorini, le sedie e i carretti si evitano cambiando corsia. Raccogli le fette dorate e sfiora i motorini per aumentare il moltiplicatore. Scegli la partenza nel menu. Ogni 450 metri cambia il quartiere e ogni giro di 2.700 metri li attraversa tutti e sei. RIPROVA rimescola le cinque tappe successive. Le file di pizze possono portare verso un ostacolo. Le frecce ambra indicano dove si sposteranno il motorino o il pallone. Puoi saltare il pallone. Se tutte le corsie sono occupate, cerca la cassa o la pizza da saltare, oppure il bucato sotto cui scivolare.

RITMO mostra il livello della corsa, PUNTI il moltiplicatore del punteggio. Il ritmo sale di un livello ogni 30 secondi. La velocità base cresce gradualmente da 18 a 103,5 metri di gioco al secondo e si stabilizza al livello 10 dopo 4 minuti e 30 secondi. L’espresso dà un’accelerazione temporanea.

## Potenziamenti

- Super Pizza: 4 secondi di invincibilità.
- Maradona Mode: 3 secondi, il pallone libera tutte le corsie davanti al giocatore.
- Espresso Boost: 3,5 secondi, velocità aumentata e moltiplicatore raddoppiato.
- Cornicello Magnet: 5 secondi, attira le pizze dalle corsie vicine.

I bonus compaiono ogni 22–34 secondi, dopo la prima opportunità a 18 secondi. Maradona ha il 6% delle comparse, Super Pizza il 21%, Espresso il 35% e Cornicello il 38%. Negli ultimi 1,2 secondi l’indicatore e gli effetti del personaggio lampeggiano. Il tempo si ferma in pausa.

## Audio e grafica

Tarantella originale in 6/8, con mandolino, fisarmonica, basso e tamburello sintetizzati. **28 campioni umani reali** di Totò, Peppino De Filippo, Carlo Croccolo, Massimo Troisi, La Smorfia e uno scongiuro registrato per strada. Sono estratti delle battute originali, con turni di dialogo completi e margini alle estremità. Nessuna voce clonata. Restano i fumetti napoletani e la battuta originale del gioco «T’aggio ditto ’e sta’ accorto!».

Al game over si sente sempre lo scambio completo del frate e di Troisi da *Non ci resta che piangere*: da «Ricordati che devi morire» a «Va bene… mo’ me lo segno proprio», compreso il seguito finale. È un unico campione continuo di circa 17 secondi. RIPROVA lo interrompe e cancella la coda audio.

Al primo GIOCA parte subito «Annunciazione! Annunciazione!». Nei tentativi successivi il saluto cambia. Collisioni e bonus lasciano finire la voce in corso e accodano la successiva. Pausa e ♫ OFF sospendono le voci senza riavvolgerle; alla ripresa si sente il seguito. Le reazioni ordinarie hanno 9–13 secondi di respiro dalla fine della precedente. Durante la corsa si aggiungono 11 intermezzi sintetici casuali, con alcune espressioni volgari. Nelle istruzioni, «ASCOLTA LA PROSSIMA VOCE» passa in rassegna tutti i 39 campioni e resta disabilitato fino alla fine di ciascuno.

Nuovo motore reale di un **Gilera Runner SP50 a due tempi**, più presente e dinamico all’avvicinarsi degli scooter, ambiente del mercato di Porta Nolana e clacson registrati occasionali, distanziati di almeno 4,5 secondi. Musica e rumori si abbassano mentre parla qualcuno. Tre regolazioni separate per musica, voci e strada, salvate localmente. Three.js r169 incluso con licenza MIT; fonti, intervalli dei campioni e attribuzioni in `ASSETS.md`.

Il protagonista è visto da dietro. I motorini hanno una propria velocità verso il giocatore, aggiunta alla velocità della strada, e ruote animate. Le facciate variano per altezza, colori, balconi, archi, tende, piante e insegne. Il murale ha una piazzetta aperta per mantenerlo visibile. Ogni passaggio sul lungomare contiene un solo Castel dell’Ovo, con bastioni, terrazze, portale, scogli e un collegamento alla costa, oltre a barche, palme e Vesuvio.

I dettagli sull’immagine generata e il prompt sono in `ASSETS.md`.

## Verifica

Il comando `node tools/check-rows.cjs` dalla radice verifica 12.000 file di ostacoli simulate. Controlla la spaziatura, le corsie di arrivo, le manovre disponibili nelle file complete e la segnalazione del cambio di corsia. Per Ultra controlla anche le dimensioni reali del canvas da `napoliRun.getState()`.

## Quartieri aggiornati

Via Toledo: undici tipi di vetrine, con MINISO e i pupazzi, Intesa Sanpaolo con bancomat, Leopoldo Infante e i dolci, KIKO e i cosmetici, oltre a ZARA, H&M, Bershka, ottica, calzature e bar. Galleria Umberto I stilizzata. Quartieri Spagnoli: facciate ravvicinate, bucato, bandiere azzurre con N circolare, piazzetta di Diego e due murales reali di Totò su lati opposti: il ritratto e **A Matt’!!**, la carta del re di denari firmata MR PENCIL. Lungomare: pizzerie, dehors e tre grandi alberghi distinti ispirati a **Grand Hotel Vesuvio**, **Royal Continental** ed **Excelsior**, una volta ciascuno per passaggio, oltre al singolo Castel dell’Ovo sulla destra. Spaccanapoli: pietra, librerie, cornicelli, botteghe, bancarelle e guglia. Il percorso è una ricostruzione arcade ispirata ai luoghi, non una mappa fedele.

In Piazza del Plebiscito corri tra Palazzo Reale, le due statue equestri e il colonnato di San Francesco di Paola. A Porta Nolana passi sotto l’arco, fra le torri di piperno e i banchi con alici, cozze e polpi. Il selciato usa una texture di basoli da 2.048 × 2.048 pixel, con una mappa delle normali della stessa risoluzione per far risaltare le fughe alla luce del sole. Il fondale del golfo distingue il Monte Somma dal Gran Cono. Nel menu **Grafica**, Auto segue la densità dello schermo e applica almeno 1,25× di campionamento quando il budget 4K UHD lo consente. Ultra punta al 125% della densità nativa, con un minimo richiesto di 2×, e può arrivare a 5.120 × 2.880 pixel interni in formato 16:9. Leggera limita il campionamento a 1,25× e al numero di pixel del Full HD. La risoluzione effettiva dipende dalla finestra e dai limiti WebGL. Puoi cambiare profilo durante la corsa e il browser ricorda la scelta.

## Protagonista e abitanti

Il corridore con la maglia numero 10 piega anche gomiti, ginocchia e caviglie. I dodici profili degli abitanti combinano otto volti, corporature, carnagioni, capelli e abiti. I venditori indossano il grembiule, i turisti sollevano il telefono e i guidatori siedono sul motorino con il casco. Il gioco usa modelli semplificati per le figure lontane e passa al dettaglio completo quando si avvicinano.
