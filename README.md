# Brandr Brandplan

Brandrs eget værktøj til brandplaner oven på PDF-tegninger: signaturer efter BR18 vejledning til kap. 5, bilag 13a, kalibrering og måling, kommentarer med fælles husstil, automatisk signaturforklaring og tegningshoved efter figur 1.2.

Samme kode kører to steder:

- **Mac-app (Tauri)**: åbner og gemmer direkte i sagsmappen, fælles husstil og symbolbibliotek i OneDrive, tegner store filer i baggrunden.
- **Webudgave (artifact)**: til at prøve og vise frem uden installation.

Version 0.10.

## Farver og faste mål på udstignings- og redningsarealer (0.26)

- **Udstigningsareal** er en orange, let gennemsigtig flade med kraftig kant. **Brandredningsareal for bærbare stiger** er grøn på samme måde. Bilag 13 (2.7) viser begge med én fælles gul signatur og bruger orange og grøn til andre formål; farverne er Brandrs egne supplerende signaturer og forklares i signaturforklaringen. Flugtvejsarealer er også grønne, men skraverede. Ældre tegninger får de nye farver, når de åbnes og gemmes; områder med den fælles signatur fra før 0.21 er stadig gule.
- **Faste mål**: ét klik placerer området i kravets mindstemål (vejledning til kap. 5, kapitel 5): udstigningsareal 12 × 6 m (12 m vej, 3,0 m bred, plus 1,5 m på hver side), bærbare stiger 5 × 5 m, kørbare stiger 12 × 5,5 m. R drejer 90° før placering; bagefter drejes med den runde prik. Træk giver stadig et frit rektangel. Siden skal have en målestok.
- Panelet viser områdets mål, advarer hvis det er mindre end kravet, og *Sæt til …* retter det til kravets mål om samme midtpunkt og i samme retning. Gemmes som almindelige punkter, så filformatet er uændret.

## EI 30 og sænkede tal (0.25)

- **Brandadskillelse EI 30 [BD-bygningsdel 30]**, fx mod tagrum: blå, stiplet streg, 0,2 m. Bilag 13 har ingen EI 30-væg; det er en supplerende signatur (bilag 13, 1.2.2) og forklares automatisk i signaturforklaringen.
- **Sænkede tal**: EI₂, EI₁, S₂₀₀, Sₐ og CO₂ vises sænket i signaturforklaringen, tekstbokse, fritekst, panelerne og den gemte PDF. Man skriver stadig bare `EI2 30-C`; teksten gemmes uændret. Tegningshovedet, tekstfelter og valglister viser almindelige tal.

## Signaturforklaring, sidehoved og sort/hvidt underlag (0.24)

- **Ingen ramme** om tegningshoved og signaturforklaring; den hvide baggrund bliver.
- **Signaturforklaringens symboler er venstrestillet** og flugter med overskriften.
- **Vis signaturer fra** *Kun denne side* / *Alle sider i tegningen* vælges på den enkelte signaturforklaring (`all` på markeringen; ældre filer følger `legendAll`). *Samme valg på alle sider* overfører valget. Det seneste valg er standard for nye forklaringer.
- **Sort/hvidt tegningsunderlag** (panelet *Grundlag*, pr. side eller alle): kun arkitektens tegning bliver uden farver, markeringerne beholder deres. Gemmes som `sh` på siden og lægges i PDF'en som en flade med blend mode *Saturation* i Brandr-laget, så originalen er uændret og kan få farverne igen.

## Forbedringsforslag fra Word-arket (0.23)

- **Rektangel med knækpunkter**: ⇧+klik på kanten (eller *Tilføj knækpunkter*) gør rektanglet til en figur, hvor alle hjørner og nye punkter kan flyttes. ⌥+klik fjerner et punkt.
- **Lås på plads** (⌘L): låste markeringer kan vælges, men ikke flyttes, ændres eller slettes, og ⌘A/ramme springer dem over. *Lås alle op* står under Målestok. Gemmes som `lock`.
- **Skriftstørrelser i samme tekstboks**: markér tekst i panelet eller boksen, og brug A− / A+ (⌘− / ⌘+). Gemmes som `sz` = [[fra, til, mm]].
- **Sammenlæg PDF'er…** (startskærmen eller ⋯ i sidebjælken): vælg filer fra disken, sæt rækkefølgen, få én ny tegning. Markeringer og målestok følger med; dørnumre fra 4 og op omnummereres, hvis de betyder noget forskelligt i filerne (gælder også *Flet åbne tegninger*).
- **Samkopi…** (panelet under *Grundlag* eller ⋯): flere fags tegninger oven på hinanden på ét ark, hver i sin farve, i samme skala fra øverste venstre hjørne. Vektorer (blend modes), ikke billeder.
- **Digital underskrift** (B11, *Underskriv…* under Sag): personligt digitalt ID (RSA 2048, 5 år) krypteret med adgangskode på computeren, eller egen .p12/.pfx. Laver altid en ny fil `…_signeret.pdf` (adbe.pkcs7.detached, SHA-256, DocMDP 1 = ingen ændringer tilladt); arbejdsfilen røres ikke, og en underskrevet fil overskrives aldrig. Selvlavede ID'er vises som ukendt udsteder hos modtageren. **Mangler:** Touch ID, flere underskrifter på samme dokument og tidsstempel fra tredjepart. Koden ligger i `web/underskrift.js` og bruger node-forge.
  Testet med OpenSSL og pdfsig: gyldig, og ugyldig når én byte ændres; også på roterede sider.

## Målestok pr. side (0.22)

- Hver side har sin egen målestok. *Kalibrér* gælder som standard **kun den viste side**; i dialogen kan man vælge siderne uden målestok eller alle sider (før var «alle sider» slået til på forhånd og overskrev de andre).
- Panelet *Målestok* viser en oversigt over siderne, markerer dem uden målestok og kan give dem samme målestok som den viste.
- Tegningshovedets felt *Mål* er pr. side og følger sidens målestok, når det er tomt. Er der skrevet en anden målestok i hånden, advarer panelet. Tekst fra ældre filer lægges over på alle sider.

## Grupper (0.22)

- Vælg flere markeringer og tryk **⌘G** (eller *Gruppér*). Gruppen vælges, flyttes, drejes, spejlvendes, kopieres og slettes samlet; delene ligger fast i forhold til hinanden. **⇧⌘G** (*Opløs gruppe*) deler den igen.
- R, F, ⇧F og den runde prik virker nu også på flere valgte markeringer, om deres fælles midte.
- Tekst i en gruppe rettes med dobbeltklik. Grupperes en gruppe med noget andet, bliver det én samlet gruppe. Tegningshoved og signaturforklaring hører til arket og kan ikke grupperes.
- Gemmes som `grp` på markeringen i `brandr-data.json`.

## Egne signaturer og to stigearealer (0.21)

- **Udstigningsareal** og **Brandredningsareal for bærbare stiger** er nu to områder med hver sin linje i signaturforklaringen. Bilag 13 (2.7) har kun én fælles gul signatur; brandredningsarealet beholder bilagets krydsskravering, og udstigningsarealet har vandrette streger i samme gule (Brandrs egen variant, jf. bilagets adgang til supplerende signaturer). (Udseendet er ændret i 0.26.) Ældre tegninger beholder den fælles signatur, indtil man vælger en af de to under *Område*.
- **Egne signaturer**: vælg en streg, pil, sky, et rektangel eller en ellipse, sæt flueben i *Vis i signaturforklaringen*, og skriv et navn (fx «Redningsvej»). Samme navn og udseende giver én linje. Gruppen *Egne signaturer* i venstre panel tegner flere med samme navn og stil. Vælges signaturforklaringen, kan navnene rettes samlet. Panelet advarer, hvis stregfarven allerede bruges i bilag 13.
- Navnet gemmes på markeringen (`lg` i `brandr-data.json`) og følger med ved kopi, fletning og *skift grundlag*.

## Tegningshoved i Brandr-stil (0.14)

Nyt standard-tegningshoved (forslag C fra 15-12-2026), 170 × 42 mm:

- Orange kant øverst, Brandr-logoet, dokumenttype (**BRANDPLAN**, kan rettes under *Feltnavne*), tegningens titel stort og emnet på to linjer (delt ved første komma: sagsnavn / adresse).
- Til højre to kolonner med tynde streger som i Word-skabelonerne: Sags nr., Dato, Rev. / dato (fx *A / 14.12.2026*), Mål, Udførende, Kontrollerende, Certificeringsnr. og Tegn. nr.
- Skrift: IBM Plex Sans (SIL Open Font License, `web/assets/IBMPlexSans-OFL.txt`). Den indlejres i PDF'en med kun de tegn, der bruges (ca. 50 kB). Logoet ligger i `web/assets/brandr-logo.png`; et logo valgt med *Tilføj logo…* går forud.
- Det gamle hoved efter figur 1.2 kan stadig vælges under *Udseende → Figur 1.2 (klassisk)*. Det frie felt vises kun i det klassiske hoved.
- Byg: `tools/build.py` lægger skrift og logo ind i appen og kopierer `@pdf-lib/fontkit` (ny afhængighed) med.

## Drej og spejlvend alt (0.16)

Rektangler, ellipser, tekstbokse, callouts, billeder, fritekst, pile, streger, skyer, bygningsdele, områder og mål kan nu drejes og spejlvendes – ikke kun signaturer og kørekurver.

- **Drej**: træk i den runde prik over markeringen (15°-spring, ⇧ frit), tryk **R** (90°, ⇧R mod uret) eller skriv vinklen i *Rotation* (rektangler, ellipser, tekstbokse, billeder). Rektangler, tekstbokse og billeder drejes om midten og kan stadig gøres større/mindre i hjørnerne (det modsatte hjørne står fast). Streger, pile, skyer og områder drejes ved at dreje punkterne om midten.
- **Spejlvend**: **F** vandret, **⇧F** lodret (også knapper i panelet). Tekst spejles ikke, så den stadig kan læses; på en callout flytter pilen til den modsatte side. Billeder spejles.
- Tekstboksens pile sidder på kanten af den drejede boks, og tekst redigeres drejet.

**Kørekurvernes etiket** vælges for hele tegningen: *Ved hver kørekurve* (standard), *Kun én gang pr. side* eller *Kun i signaturforklaringen*. Den enkelte kurves etiket kan stadig slås fra. Signaturforklaringen forklarer kørekurverne (arealbehov, sporareal og evt. arealtillæg) én gang, uanset hvor mange kurver der er.

## Kørekurver (0.15)

Kørekurver til at tjekke brandveje og tilkørselsveje på en situationsplan. Der er **kun** de kurver, BR18's vejledning kap. 5 (V5-K5), afsnit 5.2.2.2 *Svingarealer*, kræver: Vejdirektoratets arealbehovskurver for typekøretøj **LV – lastvogn op til 12 m, køremåde B**. Afsnittet gælder også vendepladser (5.2.2.1) og indkørsel fra vej- eller naboskel. Andre køretøjer (busser, sættevogntog, modulvogntog, personbiler) er bevidst udeladt.

- **Venstre panel → Kørekurver (V5-K5)**: 9 svingvinkler fra arket, 36°–180° (40–200 gon).
- Hver kurve viser **arealbehov** (fuld streg og let rød flade: karrosseri inkl. udhæng og bagendeudsving), **sporareal** (stiplet: yderste og inderste hjulspor) og køretøjet i startstilling. Rød og halvgennemsigtig, så vejkanten kan ses.
- **Arealtillæg 0,3 m** i begge sider (vejreglerne, ikke krav i V5-K5) kan slås til pr. kurve (prikket).
- Klik dér, hvor køretøjets **forende** står, når svinget begynder. Flyt ved at trække, drej i prikken foran køretøjet (15°-spring, ⇧ frit, R = 90°), **F** skifter højre-/venstresving.
- **Målestok**: kurven tegnes altid i sidens rigtige målestok (også når andre markeringer har "beholdt størrelsen på papiret"). Kalibrering med to punkter går forud. Er siden ikke kalibreret, læses fx «Mål 1:500» i tegningens tekst, når en kurve vælges (ikke i filer gemt fra Brandr, hvis tegningshoved kan vise en antaget målestok). Knappen *Læs målestok i tegningen* findes også under Målestok.
- Etiket ved kurven: køretøj og svingretning, kilde (Vejdirektoratet / V5-K5) og målestok med oprindelse (kalibreret, læst i tegningshovedet eller sat manuelt).
- Gemmes som de øvrige markeringer: vektorer i laget *Brandr markeringer* (synlige i Bluebeam, Acrobat og Preview) og redigerbare data i `brandr-data.json`.

**Data**: `web/korekurver.json` er lavet med `tools/korekurver.mjs` direkte fra Vejdirektoratets CAD-fil `LV_B.dwg` (meter, køretøj 12,00 × 2,55 m, akselafstand 6,80 m). I DWG'en mangler et 1,4 m langt lige stykke på 90°-kurvens yderste hjulspor (mellem de to stykker, der tegner sporet); værktøjet lukker hullet med en ret linje. Det står i værktøjets output.

**Testet** på en A3-situationsplan i 1:500 med en 12,00 m referencelinje: målestok læst i tegningshovedet (1:500, også «1:20» i teksten blev fravalgt), kalibrering med to klik gav 1:500, og i den gemte PDF måler køretøjet 12,000 × 2,551 m og 90°-kurvens yderste arealbehov 6,368 m forbi forenden – samme tal som i DWG'en. Kurven ses i Poppler/Preview.

## Kom i gang på 2 minutter

Tryk **?** i appen for arbejdsgang og genveje. Kort fortalt: åbn PDF (⌘O) → kalibrér → tegn → placér forklaring og tegningshoved → gem (⌘S).

## Signaturstørrelse og rotation

Signaturerne har bilag 13's faste størrelse i meter og følger målestokken.

**Ændres målestokken, efter der er tegnet** (kalibrering eller *Sæt målestok*), beholder signaturer, bygningsdele og områder som standard deres størrelse på papiret, så de ikke pludselig bliver små eller forsvinder. Panelet viser det, og *Følg målestokken* skifter til bilag 13-størrelse for den nye målestok. Længder, arealer og optælling regnes altid i den rigtige målestok. Kalibreringen advarer, hvis længden giver en usædvanlig målestok (fx hvis den er skrevet i mm i stedet for m), og tilbyder at omregne. Vælg en signatur og træk i den runde prik over den for at rotere (spring på 15°, hold ⇧ for frit). R drejer 90°. Træk i et hjørne for at gøre den større eller mindre; panelet viser størrelsen i meter og bilagets standard. *Samme på alle af typen* og *Samme på alle på siden* overfører størrelsen, og *Signaturer på denne side (×)* (intet valgt) skalerer alle signaturer på den aktuelle tegning.

## Optælling

**Optæl** (værktøjslinjen under Plan) viser antal signaturer pr. side og i alt, meter bygningsdel pr. type og m² pr. områdetype. Klik på en signatur for at se dem på tegningen med orange, og gem det hele som CSV til Excel. Når en signatur er valgt, viser panelet også *X på siden · Y i alt*.

## Vælg flere (0.18)

- **⇧ + klik** eller **⌘ + klik** tilføjer en markering til valget eller fjerner den igen. ⇧ + klik på den *valgte* streg giver stadig et nyt knækpunkt.
- **Træk på tom plads** giver en ramme: mod højre vælges det, der ligger helt inde i rammen; mod venstre alt, rammen rører. Med ⇧/⌘ lægges det til valget.
- **⌘A** vælger alt på siden, **Esc** fravælger.
- Med flere valgte: træk i en af dem flytter alle (⇧ = kun vandret/lodret), piletaster skubber, ⌫ sletter, ⌘D dublerer, ⌘C/⌘X/⌘V kopierer og sætter ind ved musen, og rækkefølgen (forrest/bagerst) kan ændres samlet. Er de af samme slags, kan stilen (farve, streg, udfyldning, tekst) rettes for alle på én gang. Hver handling er ét ⌘Z.

## Sider, grundlag og faner (0.17)

- **Sidebjælke** (knappen ved sidetallet): miniaturer med markeringer. Klik viser siden, træk flytter den, × fjerner den. Menuen ⋯ har *Skift grundlag*, *Flet åbne tegninger* og *Behold valgte sider*. Bjælkens tilstand huskes.
- **Skift grundlag…** (sidebjælken eller panelet under *Grundlag*): vælg arkitektens nye PDF'er; hver side får et nyt grundlag (eller beholder det gamle), og ekstra sider kan tilføjes. Markeringer, kalibrering, tegningshoved og titler bliver. Den gemte fil kopieres først til `04 Arbejdsmappe/Old/SAGSNR-KODE_A.pdf` (findes den, med dato). Appen husker pr. side, hvilket grundlag der er brugt (filnavn, side, dato) – det skrives ikke på tegningen.
- **Justér placering…**: ligger tegningen et andet sted på det nye ark, klikker man to faste punkter på det gamle grundlag og de samme to på det nye. Markeringerne flyttes (og drejes/skaleres, hvis det er nødvendigt; målestokken følger med). Tegningshoved og signaturforklaring hører til arket og bliver. ⌘Z fortryder, Esc afbryder. Det gamle grundlag huskes, så længe appen er åben.
- **Flet åbne tegninger…**: siderne fra andre faner sættes ind (efter sidste, før første eller efter den viste side) med deres markeringer og målestok.
- **Faner** flyttes ved at trække i dem; træk i sagens navn for at flytte hele gruppen.
- **Tegningshovedet** kan gøres større og mindre ved at trække i et hjørne (40–300 %) eller i panelet; skriften følger med. *Samme på alle sider* giver alle hoveder samme størrelse.
- **Streg → lukket figur**: klik på det første punkt (eller *Lukket figur* i panelet), så kan stregen udfyldes og formateres som et rektangel.
- Flytning, fjernelse og fletning af sider, og skift af grundlag, bygger PDF'en om og kan ikke fortrydes med ⌘Z, før der gemmes.

## Sag, BDOK, navngivning og aflevering (Mac-appen)

Følger Brandr Automatisering (MAPPESTRUKTUR v0.3, BDOK v0.4) og beslutningerne B14–B16 i PDF program.

- **Sagen genkendes på mappen.** Åbnes en tegning et sted under `Sager/2600000 Eksempelvej 1 - Eksempelby/`, kender appen sagen.
- **BDOK er kilden (B15).** Appen læser `04 Arbejdsmappe/SAGSNR-BDOK.xlsx`, når tegningen åbnes, og igen hver gang appen får fokus (fx efter at BDOK er rettet i Excel). Fra hovedet: sagsnr., sagsnavn og adresse (emne), udarbejdet af og kontrollant. Fra tegningens række (koden BPLAN, SPLAN eller EKS): dokument-ID (tegn. nr.), revision, revisionsdato, første udgivelse (dato), stade og personer (initialer slås op i hovedets navne). Uden revision og med en dato bliver revisionen `-`. Felterne er låst i appen og rettes i BDOK; knappen *Hent fra BDOK* henter med det samme. Felterne findes ud fra navnene (fx *Sagsnr.*, *Kode*, *Revisionsdato*), ikke cellernes placering, så BDOK kan ændres løbende. Excel-filen pakkes ud med browserens egen `DecompressionStream` (`web/bdok.js`, intet eksternt bibliotek).
- **Ét dokument pr. kode (B14):** `SAGSNR-BPLAN.pdf` (alle etager som sider i samme PDF), `SAGSNR-SPLAN.pdf` og `SAGSNR-EKS.pdf` i `04 Arbejdsmappe`. Tegningshovedet er fælles; kun titlen (fx *Stueetage*) står pr. side, og tegn. nr. får sidetal: `2600000-BPLAN · 2/5`. Stade står efter dokumenttypen: *BRANDPLAN · TIL BYGGETILLADELSE*.
- **Certificeringsnummer** huskes pr. person i Brandr-biblioteket, første gang det skrives.
- **Gem (⌘S)** gemmer altid i den fil, der er åben, der hvor den ligger. **Gem som (⇧⌘S)** – og første gem af en ny tegning – er et almindeligt gem-vindue; i en sag foreslås `04 Arbejdsmappe` og det første ledige af `SAGSNR-BPLAN/-SPLAN/-EKS.pdf`, men filen kan hedde hvad som helst. Hedder den SAGSNR-BPLAN/-SPLAN/-EKS, får tegningen nummeret og BDOK'ens data med det samme.
- **Tegningens titel står pr. side** (fx *Kælder*, *Stueetage*, *1. sal*): skriv den i panelet (feltet siger hvilken side) eller dobbeltklik på titlen i sidebjælken. Sider uden egen titel viser standardtitlen.
- **Aflevér…** henter BDOK igen og viser revision, dato og stade derfra. Arbejdsfilen gemmes, en kopi lægges i `04 Arbejdsmappe/Old/SAGSNR-KODE_A.pdf`, og afleveringskopien `SAGSNR-KODE rev. A.pdf` foreslås i dagens mappe i `03 Sendt` (`ÅÅÅÅ.MM.DD - …`), ellers i `03 Sendt`. Kopien har markeringerne fast på tegningen og ingen redigerbare data. Uden BDOK-række kan revision og dato skrives i dialogen.
- **Ny fra underlag…** tager arkitektens PDF'er (fx fra `02 Modtaget`) og samler de valgte sider i én PDF (BPLAN, SPLAN eller EKS) med tegningshoved, egen titel og målestok på hver side. Findes filen allerede, oprettes intet.

## iPad og iPhone (kontrol)

Webudgaven åbnes i Safari, og der skal ikke installeres nogen app. På iPad og iPhone starter den i **kontroltilstand**:

- Knib for at zoome, træk med én eller to fingre for at panorere, dobbelttryk zoomer ind.
- Bundlinjen har *Kommentar* (pil + tekst), *Sky* og *Tekst*. Planens signaturer, streger og tegningshoved er låst, så de ikke flyttes ved et uheld.
- **Gem** åbner del-menuen: *Gem i Arkiver* → sagsmappen i OneDrive. Åbnes filen bagefter på Mac'en, kan kommentaren redigeres som normalt.
- **Redigér** skifter til den fulde udgave (fx på en iPad med tastatur og trackpad).

Knib-zoom virker også med trackpad i Mac-appen.

## Filformat

En gemt brandplan er en almindelig PDF. Markeringerne er tegnet ind som vektorer i et PDF-lag, **Brandr markeringer**, og alle redigerbare data ligger som vedhæftningen `brandr-data.json`.

- I Bluebeam, Acrobat og Preview ser man en almindelig PDF. Laget kan slås til og fra.
- Åbnes filen igen i Brandr Brandplan, skjules laget, og alle markeringer er redigerbare.
- Gemmes den igen, erstattes det gamle lag. Der opstår ingen dubletter, og filen vokser ikke.
- Filer fra version 0.2 (med vedhæftet original) kan stadig åbnes.

## Husstil og symboler

**Brandr-bibliotek** (højre panel, når intet er valgt) samler:

- **Husstil**: standardstil for tekstbokse, skyer, pile, streger osv. Ændr en markering og vælg *Gem som husstil*. Fabriksstilen er sort/hvid tekst og magenta kommentarer, så de ikke forveksles med bilag 13's farvekoder.
- **Egne symboler**: importeres fra SVG (tekst konverteret til kurver) med virkelig højde i meter.

I Mac-appen: **Vælg fælles fil…** og peg på fx `OneDrive/Brandr/Skabeloner/brandr-bibliotek.json`. Alle, der peger på samme fil, deler husstil og symboler. I webudgaven gemmes biblioteket i browseren og deles som fil.

## Installér og opdatér

Se **OPSÆTNING.md**: engangsopsætning på GitHub, installation på Mac og udgivelse af nye versioner med ét klik (*Actions → Udgiv ny version*). Installerede apps tjekker selv for opdateringer ved opstart og hver 6. time.

### Byg lokalt (kun til udvikling)

Kræver Xcode-kommandolinjeværktøjer, Rust og Node 20:

```sh
npm install
npm run dev      # åbner appen
npm run build    # bygger .app/.dmg i src-tauri/target/release/bundle (uden opdateringsfiler)
```

## Struktur

| Sti | Indhold |
|---|---|
| `web/app.js` | Tegneflade, værktøjer, husstil, signaturforklaring, tegningshoved, PDF-eksport |
| `web/platform.js` | Filhåndtering: Mac-app (disk) eller browser (download) |
| `web/svgimport.js` | Import af egne symboler fra SVG |
| `web/shell.html` | Layout og styling |
| `web/symbols.json` | 85 signaturer fra bilag 13a som vektorer (1:100) |
| `web/korekurver.json` | Kørekurver LV 12 m, køremåde B (V5-K5) i meter, fra Vejdirektoratets DWG |
| `tools/build.py` | Samler `dist/` (Mac-app) eller `dist-artifact/` (web) |
| `tools/extract.py` | Genererer `symbols.json` fra bilag 13a-PDF'en |
| `tools/korekurver.mjs` | Genererer `korekurver.json` fra Vejdirektoratets `LV_B.dwg` (kræver `npm i @mlightcad/libredwg-web` i en separat mappe) |
| `.github/workflows/release.yml` | "Udgiv ny version": bygger, signerer og udgiver Mac-appen |
| `OPSÆTNING.md` | Trin for trin: GitHub, installation, opdateringer |
| `src-tauri/` | Mac-appens skal (Rust/Tauri 2) |

## Testet

- A0-tegning, 3 sider, 20 MB med rasterunderlag og ~40.000 vektorer pr. side: åbner på ca. 0,5 s, sideskift ca. 3 s, gem ca. 1 s, gemt fil 20,6 MB.
- Gem → genåbn → gem igen: ét lag, én datavedhæftning, ingen dubletter.

## Genveje

Den samlede oversigt åbnes med **⌘K** eller knappen **⌘** i toppen (også fra hjælpen **?**). Den kan søges i. Listen ligger ét sted i koden (`SHORTCUTS` i `web/app.js`), så den holdes ajour, når der kommer nye funktioner.

Kort: ⌘V sæt ind (markering, billede eller tekst) · V vælg · H panorér · T tekstboks · Q callout · C sky · ⇧C sky med tekst · W fritekst · A pil · N streg · R rektangel (drejer valgt signatur) · E ellipse · K henvisning · M længde · G ganglængde · ⇧A areal · B bygningsdel · S seneste signatur · F spejlvend · ⇧+klik knækpunkt · ⌥+klik fjern punkt · ⌘↑/⌘↓ lag frem/tilbage · ⇧⌘↑/⇧⌘↓ forrest/bagerst · ⌘S gem · ⇧⌘S gem som · ⌘O åbn · ⌘Z fortryd · ⌘D dublér · ⌘K genveje · ? hjælp

## Fanegrupper pr. sag (0.13)

- Faner samles automatisk pr. sag ud fra sagsmappen (`Sager/2600000 Navn/…`). Hver sag får en farvet etiket foran sine faner; tegninger uden for en sagsmappe står under *Uden sag*. Er der ingen sager åbne, ser fanelinjen ud som før.
- Klik på etiketten for at folde sagen sammen (kun den aktive tegning vises, sammen med antallet). Klik igen for at folde ud.
- **×** på etiketten lukker alle sagens faner (der spørges for hver tegning med ændringer, der ikke er gemt).
- **Åbn sagens tegninger** (panelet, når intet er valgt) åbner sagens BPLAN, SPLAN og EKS i `04 Arbejdsmappe`, som ikke allerede er åbne.
- ⌘1–9 og ⌘⌥←/→ følger rækkefølgen i fanelinjen.

## Gem, kalibrering og «Åbn med» (0.12)

- **Gem (⌘S)** gemmer direkte i den åbne brandplan uden at spørge. Første gang (og når den åbne fil er et rent underlag, fx arkitektens PDF) spørges der, hvor den skal gemmes; underlaget overskrives aldrig. **Gem som… (⇧⌘S)** laver en ny fil, som derefter er den åbne.
- **Kalibreringen** gemmes i brandplanen som hidtil. Derudover huskes den pr. underlag på denne Mac: åbnes samme PDF igen uden Brandr-data, bruges målestokken fra sidst (der vises en besked).
- **Standard-PDF-program**: Appen er registreret til PDF (Åbn med). Vælg en PDF i Finder → ⌘I (Vis info) → *Åbn med*: Brandr Brandplan → *Skift alle…*. Dobbeltklik, «Åbn med» og træk til Dock-ikonet åbner tegningen i en ny fane.

## Faner (0.10)

Flere tegninger kan være åbne på én gang, hver i sin fane under topbjælken.

- **Åbn PDF (⌘O)**, træk en PDF ind, *Seneste filer*, *Ny tom tegning* og *Nye fra underlag* åbner i en ny fane, når der allerede er en tegning åben. Er filen allerede åben, skiftes der bare til dens fane.
- **+** (⌘T) giver en ny fane med startskærmen. **×**, ⌘W, midterklik eller klik på Brandr-logoet lukker fanen (spørger, hvis den ikke er gemt). Den sidste fane giver startskærmen.
- Skift fane med et klik, ⌃Tab / ⌃⇧Tab, ⌥⌘→ / ⌥⌘← eller ⌘1–⌘9.
- Hver fane har sin egen side, zoom, fortryd, sag og gem-status. En prik i fanen viser ændringer, der ikke er gemt.
- Gendannelse virker pr. fane: lukker programmet uventet, tilbydes hver tegning med ikke-gemt arbejde gendannet i sin egen fane.

**Rettet i 0.10:** Fritekst (W) forsvandt, før man nåede at skrive, og de første bogstaver kunne blive overskrevet.

## Sæt ind fra udklipsholderen (0.9)

**⌘V** sætter det senest kopierede ind ved musen:

- **En markering**, der er kopieret (⌘C) eller klippet (⌘X) i appen, også på en anden side eller i en anden tegning.
- **Et billede**: skærmklip (⇧⌃⌘4), et udsnit kopieret fra Preview eller Bluebeam, et billede fra en hjemmeside eller en mail. Billedet sættes ind i den størrelse, det havde på skærmen. Træk i hjørnerne for at ændre størrelsen (forholdet bevares, ⇧ = frit). Panelet har uigennemsigtighed, tynd ramme og *Oprindeligt forhold*. ⇧⌘↓ lægger billedet bagerst.
- **Tekst** bliver en tekstboks i husstilen.

PNG og JPEG kan også trækkes ind på tegningen eller hentes med **Billede** i værktøjslinjen. Billeder over 4000 px skaleres ned. I den gemte PDF ligger billederne i laget *Brandr markeringer*, og de følger med i `brandr-data.json`, så de kan redigeres igen. I Mac-appen læses udklipsholderen gennem Tauri-pluginet *clipboard-manager*.

## Længdemål (0.9)

Tallet på længde- og ganglængdemål står nu midt på målet, **over** stregen og parallelt med den, så det også kan læses på korte mål. Teksten vender, så den læses fra venstre eller nedefra. Arealmål har stadig tallet midt i fladen.

## Tegningshoved: ret al tekst (0.9)

- Vælg tegningshovedet, så kan alle felter rettes direkte i panelet. **Dobbeltklik** på et felt i tegningshovedet åbner netop det felt.
- **Feltnavne** (fx *Udførende:* → *Udarbejdet af:*) kan rettes under *Feltnavne i tegningshovedet*. *Standardnavne* sætter dem tilbage. Feltnavnene følger med til nye tegninger og til *Nye fra underlag*.
- Nyt **frit felt** nederst i midten (navn og værdi), fx *Projektleder: …*.
- Lange tekster gøres automatisk mindre, så de holder sig inden for feltet.
- Felterne gælder for hele filen (alle sider), som før.

## Startskærm (0.8)

Eksempeltegningen er fjernet. Uden en åben tegning viser programmet en startskærm med Brandr-logoet og et felt, hvor man kan trække en PDF ind, samt *Åbn PDF… (⌘O)*, *Ny tom tegning… (⌘N)* og i Mac-appen *Nye brandplaner fra underlag…* og en liste over de seneste filer. *Ny tom tegning* laver et blankt ark (A4–A0, stående/liggende, 1:50–1:500, 1–50 sider, evt. med tegningshoved). Klik på Brandr-logoet øverst til venstre for at lukke tegningen og vende tilbage til startskærmen (spørger, hvis noget ikke er gemt).

## Sikring mod tab af arbejde (0.7)

Ikke-gemt arbejde gemmes løbende i appens egen database (IndexedDB): kort efter hver ændring og mindst hvert 10. sekund. Tegningen gemmes én gang pr. åbnet fil. Lukker eller genstarter programmet, før der er gemt, spørger det ved næste start: *Gendan* eller *Kassér*. En prik ved filnavnet viser, at der er ændringer, der ikke er gemt. Mac-appen spørger også, før vinduet lukkes, og en opdatering midt i arbejdet kan gendannes efter genstart.

## Lag, spejlvending, knækpunkter og sider (0.7)

- **Rækkefølge**: nye områder (flugtvejsareal, brandkamserstatning, høj/lav brandsmitte) lægges bagerst. Et klik inde i en flade vælger det, der ligger ovenpå; fladen vælges på kanten eller i et tomt stykke. Knapperne *Bagerst / Tilbage / Frem / Forrest* i panelet eller ⌘↑/⌘↓ (⇧ = helt).
- **Spejlvend** signaturer med F eller knappen i panelet (også før placering). Dørnumre og tekstfelter spejlvendes ikke, men tekst, der er tegnet ind i selve symbolet, gør.
- **Knækpunkter**: vælg en streg, bygningsdel, pil eller flade, og ⇧+klik på den for at tilføje et punkt (træk med det samme for at flytte det). ⌥+klik på et punkt fjerner det.
- **Sider**: klik på sidetallet i toppen, fjern fluebenet ved de sider, der ikke skal bruges, og vælg *Behold valgte sider*. Markeringerne på de beholdte sider følger med. Originalfilen røres ikke, før der gemmes.

## Næste skridt (efter test med partnerne)

- Vælg og flyt flere markeringer på én gang
- Snap til tegningens linjer
- Direkte kobling til sagslisten i MS Lists
