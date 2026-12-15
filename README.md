# Beredskapsverket Läge m/26 — Simulator v0.2

> **Simulator – inga riktiga radiosändningar.** Allt i den här versionen körs i webbläsaren. Inga radioapparater, modem eller myndighetssystem är anslutna.

Första versionen av **Beredskapsverket**, ett verktyg för kommuners kris- och krigsledning. Här ser krisledningen resurser och lägesbild, skickar arbetsordrar och följer upp dem, och allt går över ett simulerat **självroutande sambandsnät** för FRO. Nätet är tänkt som en efterföljare till FRONET: textmeddelanden via packetmodem på VHF/UHF/HF och via IP.

**Prova:** https://jejdee1.github.io/beredskapsverket/
**Konceptet:** https://jejdee1.github.io/radioverket/beredskapsverket.html

Systerprojekt i samma familj: Radioverket (Aurora m/26) och Störningsverket (Pejl m/26).

> **ÖVNING – platser och fordon är exempel, inte Mölndals stads verkliga planering.** v0.2 använder verkliga orter och offentliga adresser i Mölndal som övningsmiljö. Fordon, anrop, sambandsplatser, sträckor, elnät, siffror och händelser är påhittade. Inga personuppgifter finns i simulatorn.

## Nytt i v0.2: Övning Vinter 27 – Mölndal

| Del | Vad den gör |
| --- | --- |
| **Mölndalsscenariot** | Karta runt 57,65 N 12,01 E med förenklade kommungränser mot Göteborg, Härryda och Kungsbacka, E6, väg 40 och Mölndalsån. Orter: Mölndals centrum, Fässberg, Toltorpsdalen, Åby, Balltorp, Kikås, Gunnebo, Rävekärr, Kållered, Lindome och Hällesåker. |
| **Verkliga baser** | Stab i stadshuset (Göteborgsvägen 11–17), depå och driftledning vinter hos Stadsservice (Skedebrogatan 1), Mölndal Energis driftcentral (Aminogatan 21) och de tre trygghetspunkterna från molndal.se: Aktiviteten och Fässbergsskolan (Frejagatan 1), Streteredsskolan och Streteredsbadet (Ekgårdsvägen 6, Kållered) och Almåshallen och Almåsskolan (Sagbrovägen 30, Lindome). Värmestugor och sambandsplatser är exempel. |
| **Egna fordon, Mölndals stad** | Stadsserviceförvaltningens fordon med bas på Skedebrogatan 1: 3 Scania med plog och saltspridare, VW Transporter T6 och Isuzu D-Max med Hilltip-saltspridare, Volvo L70, Valtra-traktor och 2 Scania kranbilar. De hålls tydligt åtskilda från entreprenören (två exempelfordon), grannkommunernas resurser, Mölndal Energi, MOLOS och Hemvärnet – i fordonslistan, resursregistret (filter på ägare) och i fördelningen. Förmågor (plog, saltspridare, sandspridare, lastning, lyft, terräng …) är filtrerbara. Neutrala anrop (MÖ-PLOG 11, MÖ-KRAN 41 …), inga registreringsnummer. |
| **Vinter** | Snöröjningssträckor i prioklass 1–3 på kartan, egen regi och entreprenör, automatisk fördelning eller manuell tilldelning och omfördelning, simulerat väder, larmregler (snödjup, snöintensitet, underkylt regn, väntetid, lager, passgräns), lager för diesel, salt och sand, förarnas passgräns med avlösning och en uppföljning av plogning och halkbekämpning med export till CSV och GeoJSON. |
| **Energi** | Mölndal Energis el- och fjärrvärmenät schematiskt (nätstationer N1–N7 per område), beredskapsroller utan namn (felavhjälpning el, fjärrvärmejour, driftcentral). Avbrott slår ut IP i området, påverkar trygghetspunkter och värmestugor och ger larm om sårbara hushåll (aggregerat antal). |
| **Samverkan** | Gemensam lägesbild med Härryda, Göteborg och Kungsbacka, gemensamma händelser över gränsen (väg 40 och E6), begära och låna ut resurser (ömsesidig hjälp) över sambandsnätet. |
| **Hemvärnet** | Organisation med Bandvagn 206 (terräng, sjuktransport, snö). Kommunen skickar en *begäran om stöd* enligt förordningen (2002:375) om Försvarsmaktens stöd till civil verksamhet – ingen direkt ledning. |
| **MOLOS** | Svenska kraftnäts mobila lednings- och sambandsstöd, bemannat av FRO-utbildade operatörer. Spelbart i övningen: när ledningar fallit avropar Mölndal Energi två MOLOS-grupper (bandvagnar respektive terrängfordon) via Svenska kraftnät. Grupperna får arbetsordrar för röjning av ledningsgator (L1–L4), syns på kartan med position och status och har var sin sambandsnod (repeater) som följer gruppen. Ordrar och lägesrapporter var 30:e minut går över FRO-sambandsnätet (MeshCore/LoRa, VHF-packet, VARA FM/HF) till ledningen. Ett område får strömmen tillbaka när dess ledningsgator är röjda och återinkopplingen klar, så röjningstakten styr återställningen. I testerna kortar MOLOS avbrottet i Hällesåker från över 7 h (pågår fortfarande vid övningens slut) till cirka 5,5 h. **Övningsexempel – ingen verifierad teknisk integration; digitalt datautbyte är en öppen fråga och inget API är påhittat.** Egen flik i FRO-vyn. |
| **Vinterövning** | Manus i steg: snöoväder → prioriterad snöröjning → buss fast → strömavbrott → värmestugor → Bv 206 → MOLOS → lån mellan kommuner → trafikstopp väg 40 och E6 → underkylt regn → återställning. Spela, pausa, hoppa framåt, låt staben fatta besluten själv. Utfall: väntetider per prio, andel inom mål, max snödjup, tid till återställning, ledtider för Hemvärnet, MOLOS och lån, radioleverans. |

Väder är simulerat. **Planerat:** SMHI:s öppna data och Trafikverkets VViS. Inga externa anrop görs.

## Grundfunktioner (från v0.1)

| Del | Vad den gör |
| --- | --- |
| **Lägesbild** | Schematisk karta över Mölndal (övning) med stab, depå, trygghetspunkter, fältenheter, FRO-stationer, repeatrar, grannkommuner, elnät och snöröjning. Nyckeltal och enkla larmregler (bränsle under 12/16 h, full trygghetspunkt, utslagna noder, meddelanden som inte kom fram). |
| **Resursregister** | Personal (FRO-operatörer, FRG, hemvärn, teknisk jour, hemtjänst), fordon, reservkraft med bränsletimmar, vatten och materiel. Status och plats kan ändras. |
| **Arbetsordrar** | Skapa, välj enhet och prioritet, skicka. Statusflöde *skapad → skickad → mottagen → påbörjad → klar* med tidsstämplar. *Mottagen* sätts när ordern faktiskt kommit fram över nätet. *Påbörjad* och *klar* rapporteras av fältenheten och når staben först när rapporten kommit fram. |
| **Trygghetspunkter** | Status (öppen, förberedd, stängd), reservkraft, besökare och behov. Uppdateras via lägesrapporter över nätet. |
| **Händelselogg** | Allt som händer loggas automatiskt med tid, aktör och kategori. Posterna är hashkedjade så att ändringar i efterhand syns. Export till CSV och utskrift. |
| **Rollvyer** | Krisledning/stab, Fältenhet, Trygghetspunkt och FRO-sambandsoperatör ser var sin vy. |
| **Sambandsnät** | Kärnan. Se nedan. |
| **Modem och gränssnitt** | Välj vilka modem varje station har och deras inställningar. Se nedan. |

Allt sparas i webbläsaren (localStorage). Knappen **Återställ** tar tillbaka startscenariot.

## Sambandsnätet

Varje nod har ett eller flera modem. Modemen ger nodens **bärare**:

| Bärare | Från modem | Simulerad räckvidd | Takt |
| --- | --- | --- | --- |
| IP (fast internet eller mobilnät) | IP-anslutning | obegränsad, om nätet fungerar | snabb |
| LoRa (869 MHz) | MeshCore-nod som KISS-modem | 6 km | ca 1,1 kbit/s |
| VHF/UHF-packet 1200 Bd | Direwolf, Kantronics KPC-3 | 9 km | 1200 bit/s |
| UHF-packet 9600 Bd | Direwolf (G3RUH) | 5 km | 9600 bit/s |
| HF-packet 300 Bd | Direwolf | 400 km | 300 bit/s |
| VARA HF | VARA HF | 500 km | ca 1,5 kbit/s med ARQ |
| VARA FM | VARA FM | 9 km | ca 12 kbit/s med ARQ |

Två noder har en länk på en bärare om båda har ett aktivt modem för den, avståndet ryms och bandet inte är helt stört. Kvaliteten sjunker mot räckviddens kant och med störning. Varje sändning tar tid efter meddelandets storlek, bitrate, TXDELAY och latens. Paket kan gå förlorade. VARA och IP har egen omsändning (ARQ) per länk.

### Automatisk routing – så fungerar den (som MeshCore)

Routingen följer principerna i [MeshCore](https://github.com/meshcore-dev/MeshCore), förenklade:

1. **Första meddelandet: flood.** Avsändaren har ingen väg och sänder på alla sina tillåtna bärare. Varje **repeater** som hör paketet för första gången lägger till sin kod i paketets väg och sänder vidare efter en kort slumpad paus. Repeatrar som redan hört paketet kastar det (dubblettspärr). En gräns för max antal hopp stoppar spridningen, och en repeater som redan står i vägen sänder inte vidare.
2. **Mottagaren lär sig vägen.** Det exemplar som kommer fram först, oftast den snabbaste vägen, vinner. Mottagaren sparar den omvända vägen och skickar tillbaka en **PATH-retur** (som flood) med vägen och kvittens. Avsändaren sparar vägen i sin rutttabell.
3. **Nästa meddelande: direkt.** Hela vägen läggs i paketet. Varje repeater kollar om den står först, tar bort sig själv och skickar vidare. Andra noder ignorerar paketet. Mottagaren kvitterar längs samma väg baklänges.
4. **När vägen slutar fungera.** Uteblir kvittensen görs nya försök längs vägen (standard 3). Sedan **nollställs vägen** och meddelandet skickas som flood igen (standard 3 försök), så att en ny väg hittas runt en utslagen repeater eller ett stört band. Allt loggas.
5. **Repeater eller klient.** Bara repeatrar vidarebefordrar. Klienter, som fältenheter och trygghetspunkter, gör det aldrig. Det motsvarar MeshCores uppdelning i repeater och companion.
6. **Adverts.** En nod kan skicka en advert (flood, max 8 hopp). Alla som hör den lär sig vägen till noden.

Skillnader mot MeshCore: här kan varje hopp gå på olika bärare, och för varje hopp väljs den bästa tillåtna (IP, LoRa, VHF/UHF eller HF). MeshCore lägger korta hash-prefix av nodernas publika nycklar i vägen, simulatorn använder nodkoder. Kryptering finns inte i v0.1.

### Manuell styrning

* **Lås väg** per nod och mål. Låsta vägar skrivs inte över av inlärningen. Det går att välja om flood ska användas som reserv när en låst väg slutar fungera.
* **Manuell väg** per meddelande eller arbetsorder. Hopp-väljaren varnar om en länk saknas eller om ett hopp är en klient.
* **Bärarpolicy** per bärare: *föredra, tillåt, undvik* eller *förbjud*. Per meddelande finns snabbval: *Automatiskt*, *Endast radio*, *Undvik HF* och *Endast IP*.
* **Spärra nod** för vidarebefordran, eller **spärra länk** mellan två noder.
* **Max hopp**, antal försök längs väg och antal försök som flood.
* **Rutttabell** per nod med inlärda och låsta vägar.

### Fel och störningar

*Internet nere*, *Mobilnät nere*, slå ut en nod (t.ex. en repeater) och störning 0–100 % per band. Nätet routar om automatiskt när kvittenser uteblir.

### Leveransstatus

Varje meddelande visar *köad → sänds → levererad → kvitterad* (eller *misslyckad*), alla försök (FLOOD/DIRECT), den väg som till slut fungerade hopp för hopp med bärare, **modemtyp** och tider, antal tappade sändningar och kastade dubbletter. På kartan syns varje sändning som en punkt som rör sig i bärarens färg. Förlorade paket visas med ett rött kryss.

## Modem och gränssnitt

För varje station väljer operatören vilka modem som är anslutna och deras inställningar: gränssnitt, adress/port, hastighet och anropssignal. Bärarna i routingen kommer från modemen. I v0.1 är modemen **simulerade**, men inställningarna följer de riktiga gränssnitten så att riktiga drivrutiner kan kopplas in senare.

| Modem | Riktigt gränssnitt | Bärare i simulatorn |
| --- | --- | --- |
| **Direwolf** (rekommenderas, standardval) | Mjukvaru-TNC av WB2OSZ. KISS över TCP, standardport **8001** (KISSPORT), och AGWPE, standardport **8000** (AGWPORT). Även KISS via pseudoterminal. | 1200 Bd AFSK (VHF/UHF), 9600 Bd G3RUH (UHF), 300 Bd AFSK (HF) |
| **Kantronics KPC-3+** | Hårdvaru-TNC, KISS via serieport. Sätts i KISS-läge med `INTFACE KISS` och `RESET`, lämnar KISS med ramen `C0 FF C0`. 1200 Bd AFSK mot radion. | VHF/UHF-packet 1200 Bd |
| **MeshCore-nod som KISS-modem** | Firmwarerollen *KISS Radio Modem* (sedan MeshCore v1.16). USB-serie 115200 8N1, standard-KISS-ramar med råa MeshCore-paket (max 255 byte, ett paket i taget). Radioinställningar (frekvens, bandbredd, SF, CR, effekt) sätts av värddatorn med KISS-kommandot SetHardware (0x06) vid varje uppkoppling, eftersom de inte sparas. Kortet sköter LoRa och kryptering men **ingen routing** – den logiken ligger på värden, alltså i Beredskapsverket. | LoRa |
| **VARA HF** (EA5HVK) | TCP: kommandoport **8300** (t.ex. `MYCALL`, `LISTEN ON`, `BW2300`, `CONNECT`, `DISCONNECT`) och dataport **8301** (kommandoporten + 1). Egen ARQ. Körs på Windows. | VARA HF |
| **VARA FM** (EA5HVK) | Samma TCP-gränssnitt som VARA HF, också 8300/8301 som standard. Körs båda på samma dator måste den ena flyttas (i demot ligger VARA FM på 8400/8401). | VARA FM |
| **IP** | Fast internet eller mobilnät. | IP |

Antagande: önskemålet "Vara AC HF" har tolkats som **VARA HF**. VarAC är ett chattprogram som använder VARA HF som modem.

### Simulerat nu – vad en riktig drivrutin behöver

* En webbläsare kan inte öppna TCP-uttag eller serieportar fritt. Direwolf (KISS-TCP/AGWPE) och VARA (TCP 8300/8301) kräver därför en **liten lokal brygga** på stationsdatorn, till exempel en tjänst som översätter WebSocket till TCP.
* För KISS-modem på serieport (KPC-3, MeshCore-noden) är **Web Serial** i Chrome/Edge en möjlig väg utan brygga.
* Routinglogiken i `src/net.ts` är skild från bärarna. En riktig drivrutin ska ta emot och lämna paket per modem (KISS-ram, AGWPE-ram eller VARA-session), och rapportera när ett paket gått ut. Allt annat i programmet kan vara som det är.
* Anropssignalerna i demot (t.ex. `BVKH-1`) är påhittade. Ange din egen anropssignal i *Modem och gränssnitt*. Sänd aldrig utan giltigt tillstånd.

## Meddelandeformatet BV1 (preliminärt)

```
BV1 <TYP> <REF> P<PRIO> <FRÅN>><TILL> <DDTTMM> <TEXT>*<CRC16>
BV1 AO 0007 P1 KH>FE2 151407 Kör diesel till TP Norrvik*3F2A
```

TYP: `AO` arbetsorder, `LR` lägesrapport, `TX` fritext, `KV` kvittens/statusändring. CRC16-CCITT över allt före `*`. Formatet är en platshållare och ska anpassas när **FRONET-manualen** finns.

## Kom igång – demo på fem minuter

**Vinterövningen:** öppna **Vinterövning** och tryck **Spela**. Följ snöröjningen under **Vinter**, elnätet under **Energi** och grannkommunerna under **Samverkan**.

**Sambandet:**

1. **Arbetsordrar:** skapa en order till *MÖ-PLOG 11* (depån) och tryck **Skicka**.
2. **Sambandsnät:** kryssa i *Internet nere* och *Mobilnät nere* först och skicka till *TP3* i Lindome, så går trafiken över radio. Klicka på meddelandet för att se vägen hopp för hopp.
3. Klicka på repeatern som vägen gick via och tryck **Slå ut nod**. Skicka igen: försöken längs den gamla vägen misslyckas, vägen nollställs och en flood hittar en ny väg.
4. Kryssa i **Manuell väg** och välj hopp själv, eller lås en väg i en nods rutttabell.
5. Byt roll till **Fältenhet** och rapportera ordern som påbörjad och klar.

Nättempo (paus, 0,25×–4×) väljs uppe till höger. Övningsklockan har ett eget tempo (övningsminuter per sekund).

## Bygga och köra lokalt

Samma upplägg som Radioverket: TypeScript + React, byggt med esbuild till `app.js`. Den byggda filen ligger i repot och GitHub Pages serverar den direkt från `main` (ingen Actions-bygge).

```
npm install
npm run build      # bygger app.js
npm run dev        # utvecklingsserver på http://localhost:8080
npm test           # routingtester och en hel vinterövning i Node
npm run typecheck
```

```
index.html, styles.css, app.js   sidan (app.js är byggd)
src/model.ts       datamodell, bärare och modemtyper
src/net.ts         sambandsnätets simulator och MeshCore-liknande routing
src/codec.ts       meddelandeformatet BV1 med CRC16
src/geo.ts         förenklad geografi för Mölndal
src/scenario.ts    övningsscenariot Mölndal (noder, resurser, trygghetspunkter)
src/vinter.ts      vintermotor, elnät, begäran om stöd, lån och manus
src/store.ts       tillstånd, åtgärder, logg och lagring
src/ui/            karta och vyer
tests/sim.test.ts  routingtester
assets/            logotyp och typsnitt (Barlow, SIL OFL 1.1)
```

## Begränsningar

* Allt är simulerat. Inga riktiga radiosändningar och inga anslutna modem.
* Räckvidd räknas bara på avstånd. Terräng, antennhöjd, krockar mellan samtidiga sändningar och HF-propagation (tid på dygnet, band) saknas eller är förenklade.
* Ingen kryptering, inloggning, behörighetsnivåer eller synkning mellan datorer. Data finns bara i den egna webbläsaren.
* Meddelandeformatet är preliminärt.
* Vintermodellen är förenklad: fasta hastigheter, schabloner för slinglängd och saltåtgång, passgräns 10 h (inte kör- och vilotidsreglerna). Elnät, sårbarhetssiffror och ledtider är antaganden. Utfallet är ingen bedömning av verklig förmåga.

## Nästa steg

* Anpassa meddelandeformat och arbetsflöde efter **FRONET-manualen**.
* Lokal brygga för Direwolf (KISS-TCP/AGWPE) och VARA, och Web Serial för KISS-modem.
* Signalskydd, behörighetsnivåer och synkning mellan noder.
* Riktiga väderdata från SMHI:s öppna data och Trafikverkets VViS.
* Klargöra hur data kan utbytas med MOLOS och elnätsföretag (öppen fråga).
* Terrängberoende räckvidd och HF-propagation.

## Källor

* MeshCore: https://github.com/meshcore-dev/MeshCore, protokollbeskrivning om routing (https://swaits.github.io/meshcore-spec/latest/17-routing.html), MeshCore-bloggen om KISS-modemet (2026-08-27) och KISS-modemprotokollet.
* Direwolf: dokumentation av WB2OSZ (KISSPORT 8001, AGWPORT 8000).
* VARA: EA5HVK, kommandoport 8300 och dataport 8301 enligt VARA-dokumentationen och användargrupper.
* Kantronics KPC-3+: användarmanual (INTFACE KISS).
* Mölndal: trygghetspunkter enligt https://www.molndal.se/omsorg-och-stod/trygg-och-saker/krisberedskap-och-civilt-forsvar/trygghetspunkter.html, stadshuset Göteborgsvägen 11–17, Stadsservice Skedebrogatan 1, Mölndal Energi Aminogatan 21 (molndalenergi.se). Koordinater från OpenStreetMap/Nominatim.
* MOLOS: FRO, https://fro.se/civila_uppdrag/svenska-kraftnat-molos/ och Svenska kraftnät, https://www.svk.se/sakerhet-och-beredskap/elberedskap/reparationsberedskap/utbildning-for-frivilligresurser/ .
* Förordning (2002:375) om Försvarsmaktens stöd till civil verksamhet, riksdagen.se.


## v0.3 – Verklig karta med satellitbild

Kartvyerna (Lägesbild, Vinter, Energi, Sambandsnät) har en riktig zoom- och panorerbar karta (Leaflet 1.9.4, BSD-2-Clause, paketerad i app.js, inget CDN). Alla lager ritas som ett SVG-överlägg på riktiga koordinater: noder, fordon, trygghetspunkter, värmestugor, prioriterade vägsträckor, ledningsgator, elnätsområden, kommungräns, meshlänkar och MOLOS-grupper.

Baslager (väljs ovanför kartan, valet sparas i webbläsaren):

- **Satellit (standard)**: Esri World Imagery, med valbart överlägg med ortnamn och gränser (Esri Reference/World Boundaries and Places). Attribution visas i kartans hörn: "Powered by Esri · Bilder: Esri, Maxar, Earthstar Geographics och GIS User Community". Esris tjänster kräver attribution. För produktion förutsätter Esris villkor normalt ett ArcGIS-konto, så satellitlagret är tänkt för övning och demonstration.
- **Karta (OpenStreetMap)**: standardbrickor från tile.openstreetmap.org, © OpenStreetMap-bidragsgivare (ODbL). Användningen följer OSM:s tile usage policy: lätt användning, attribution och korrekt Referer.
- **Schematisk**: den tidigare schematiska kartan.

Ingen tjänst kräver API-nyckel. Om kartbrickorna inte går att ladda (webbläsaren är offline eller inga brickor kommer fram) visas automatiskt den schematiska kartan med en notis.

Kartan startar över Mölndal och är begränsad till Mölndalsområdet.

Geometri: kommungränsen kommer från OpenStreetMap via Nominatim (ODbL, förenklad). Vägsträckornas linjer har beräknats en gång med OSRM på OSM-data och ligger statiskt i src/geodata.ts, så inga anrop görs när simulatorn körs. Ledningsgatorna L1–L4, elnätsområdena och alla prioriteringar och ansvar är fortfarande **exempel**. Kraftledningarnas verkliga sträckning har inte hämtats.

