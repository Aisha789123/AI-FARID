# A.I. FARID — Projectstatus

_Laatst bijgewerkt: 27 november 2026. De nachtsessie voegde lokale chatberekeningen, opnieuw genereren,
berichtbewerking, export, betere titels, een verzendvoorkeur en robuustere streamverwerking toe.
Opgemaakt kopiëren,
weergave-instellingen, interfaceverbeteringen en runtime-datumcontext zijn geïmplementeerd en geverifieerd. De productiebuild is geslaagd.
Slimme chattitels en chatbeheer zijn afgerond na offline tests,
handmatige browservalidatie en een geslaagde productiebuild door de projecteigenaar.
Onafhankelijke benchmarkvalidatie van de datumregel uit fase 1.11 staat nog open.
Stap 3G is uitgesteld._

## 1. Wat is A.I. FARID?

A.I. FARID is een eigen AI-assistent. Het doel is één platform voor de website, Android en iOS, dat
behulpzame, correcte en beknopte antwoorden geeft in het Nederlands of in de taal van de gebruiker.

We bouwen stap voor stap, met eenvoudige, professionele en uitbreidbare code.

## 2. Technologieën

| Onderdeel | Technologie |
|---|---|
| Frontend | Next.js 16.4.5 (App Router), React 19.3, TypeScript 5, Tailwind CSS 4 |
| Markdown | react-markdown 10.1, remark-gfm 4.0 (tabellen e.d.), rehype-highlight 7.0 (highlight.js, 37 talen) |
| Backend | Python 3.13, FastAPI 0.162.0, Uvicorn 0.54.0, httpx 0.28.1 |
| AI | Ollama (lokaal), model `qwen3:4b-instruct-2507-q4_K_M` (Qwen3 4B Instruct) |

Er is nog geen database, geen authenticatie en geen betaalde AI-API.

## 3. Projectstructuur

```
AI-FARID/
├── backend/
│   ├── app/
│   │   ├── main.py          FastAPI-app: CORS, validatie, GET /health, POST /chat, POST /chat/stream
│   │   └── ai.py            Ollama-koppeling: instellingen, system prompt, generate_reply()
│   ├── tests/
│   │   └── test_chat.py     Offline tests: Ollama-instellingen, contextbudget, /chat en /chat/stream
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── page.tsx         Homepage
│   │   ├── layout.tsx       Basislayout, lettertypen (Geist, Geist Mono), metadata
│   │   ├── globals.css      Kleuren (light/dark), animaties, rasterpatroon, Markdown- en codestijl (ook rechts-naar-links)
│   │   ├── favicon.ico      Witte F op zwart vierkant
│   │   └── chat/
│   │       ├── page.tsx     Chatpagina: actief gesprek, versturen, loading, foutmeldingen
│   │       ├── composer.tsx Invoerveld en verzendknop
│   │       ├── sidebar.tsx  Sidebar: New Chat, zoeken, datumgroepen, vastzetten, hernoemen en verwijderen
│   │       ├── delete-dialog.tsx  Bevestigingsdialoog voor verwijderen
│   │       ├── markdown.tsx Markdown-weergave van AI-antwoorden, codeblokken
│   │       └── copy-button.tsx    Kopieerknop (codeblok en volledig antwoord)
│   ├── components/
│   │   ├── brand.tsx        F-logo + "A.I. FARID" (link naar home)
│   │   ├── mark.tsx         F-symbool als SVG (volgt de tekstkleur)
│   │   ├── arrow.tsx        Pijl-icoon
│   │   └── home/            hero.tsx, demo.tsx, capabilities.tsx, invite.tsx
│   ├── lib/
│   │   ├── api.ts           streamMessage(): antwoord streamen van de backend
│   │   └── chats.ts         Gesprekken opslaan in localStorage: useChats(), createChat(), addMessage() enz.
│   ├── tests/
│   │   └── chat.test.mjs    Offline tests van streamMessage() en opgeslagen gesprekken (Node-testrunner)
│   ├── public/              ai-farid-logo.png (origineel), logo-mark.png, logo.png
│   ├── .env.example         Voorbeeld van NEXT_PUBLIC_API_URL
│   └── .env.local           Lokale instelling (niet in Git)
├── mobile/                  Nog leeg
└── docs/
```

`public/logo.png` (volledig transparant logo) wordt momenteel nergens gebruikt.

## 4. Wat is gebouwd en werkt

**Backend**
- `GET /health` → `{"status": "ok"}`
- `POST /chat` met `{"messages": [{"role": "user", "content": "..."}, ...]}` → `{"reply": "...", "truncated": false}`
  van Ollama. `truncated` is `true` als het antwoord de lengtelimiet bereikte en onvolledig is (nieuw veld; het
  veld `reply` is ongewijzigd).
  - Gesprekscontext: de berichten van het huidige gesprek gaan mee naar Ollama, zodat vervolgvragen werken.
  - Validatie (anders `422`): minstens één bericht; alleen de rollen `user` en `assistant`; elk bericht wordt
    getrimd en moet minstens 1 teken lang zijn, met een maximum per rol: 4000 tekens voor `user`, 16 000 voor
    `assistant`; het laatste bericht moet van de `user` zijn.
  - Alleen de laatste 20 berichten worden gebruikt; oudere berichten vallen weg (geen fout).
  - **Tokenbudget** (`fit_context()` in `ai.py`): van die maximaal 20 berichten gaan alleen de nieuwste mee die
    in het contextvenster passen. Contextvenster 4096 tokens (`CONTEXT_TOKENS`), waarvan 1024 vrij voor het antwoord
    (`REPLY_TOKENS`) en 198 geschatte tokens voor de system prompt; voor de geschiedenis blijft 2874 geschatte
    tokens over. Het nieuwste bericht blijft altijd volledig. Daarna gaan,
    van nieuw naar oud, hele berichten mee zolang ze passen. Het eerste bericht dat niet meer past, wordt **ingekort**:
    ongeveer 2/3 van het begin en 1/3 van het einde blijven, geknipt op een alinea-, regel- of woordgrens, met
    `[... content omitted due to context limit ...]` ertussen. Valt de knip in een codeblok, dan wordt het blok
    gesloten en weer geopend en zegt de markering dat de code ervoor en erna onvolledig is. Is er minder dan
    ongeveer 350 tokens ruimte (minimaal 300 voor de tekst zelf plus ongeveer 50 voor de inkortmarkering en
    eventuele code-fences), dan valt het bericht weg in plaats van een klein stukje te houden. Alles daarvoor valt weg.
    Past zelfs het nieuwste bericht niet, dan volgt `413` met een duidelijke melding. De opgeslagen chatgeschiedenis
    verandert niet; alleen wat het model ziet.
  - **Tokens worden geschat**, omdat Ollama geen endpoint heeft om tokens te tellen en er geen extra dependency bij
    moet: 0,4 per gewoon ASCII-teken, 1 per cijfer, 1 per letter met accent of Urdu-teken, 2 per ander teken
    (bijvoorbeeld emoji), plus 8 per bericht. Geijkt op 32 echte tellingen van Ollama (Nederlands, Engels, Urdu,
    code, emoji): nooit te laag, gemiddeld ongeveer 1,4 keer te hoog. Een vraag van 4000 tekens past altijd bij
    gewone tekst; bij Urdu ongeveer 2800 tekens.
  - **Generatie-instellingen**: elke request naar Ollama (`/chat` en `/chat/stream`) stuurt
    `"options": {"num_ctx": CONTEXT_TOKENS, "num_predict": REPLY_TOKENS}` mee, dus 4096 en 1024. Beide komen uit
    dezelfde constanten als het tokenbudget: het contextvenster ligt vast (niet meer afhankelijk van wat Ollama kiest)
    en een antwoord kan niet groter worden dan de ruimte die ervoor is vrijgehouden. Andere instellingen (temperature,
    top_p, top_k, repeat_penalty, seed) worden niet meegestuurd.
  - **Afgebroken antwoorden**: Ollama meldt aan het eind `done_reason`. Alleen `"length"` (limiet van `num_predict`
    bereikt) telt als afgebroken (`truncated: true`); `"stop"`, een ontbrekende of een onbekende waarde telt als
    volledig. Een antwoord zonder tekst (ook een `load`- of `unload`-reactie) is een fout (`502`).
  - De system prompt wordt altijd door de backend vooraan toegevoegd en kan niet door de client worden meegestuurd.
  - System prompt: behulpzaam, correct, de taal van de gebruiker (standaard Nederlands), beknopt.
  - Duidelijke fouten: Ollama niet bereikbaar (`503`), model niet geïnstalleerd (`503`, met `ollama pull`-tip),
    timeout (`504`), foute of lege reactie (`502`).
  - Timeout: 5 s om verbinding te maken, 120 s voor het antwoord.
- `POST /chat/stream`: zelfde verzoek en validatie als `/chat`, maar het antwoord komt direct uit Ollama in stukjes
  binnen als NDJSON (`application/x-ndjson`, UTF-8), één JSON-object per regel:
  eerst `{"context_messages": n, "context_shortened": true/false}` (hoeveel van de nieuwste berichten het model
  ziet, en of het oudste daarvan is ingekort), dan
  `{"text": "..."}` voor elk stukje, daarna precies één `{"done": true, "truncated": false}` als het antwoord klaar
  is (`"truncated": true` als het de lengtelimiet bereikte en onvolledig is), of `{"error": "..."}` als het
  halverwege misgaat. Bevat de laatste regel van Ollama ook tekst, dan komt die eerst als `{"text": ...}`.
  - De backend wacht op het eerste stukje voordat de stream begint. Fouten daarvoor (Ollama niet bereikbaar, model
    niet geïnstalleerd, timeout, leeg antwoord) geven dus gewone HTTP-fouten (`503`, `504`, `502`), net als bij `/chat`.
  - De timeout van 120 s geldt per stukje: een lang antwoord dat blijft doorlopen wordt niet afgebroken.
  - Verbreekt de browser de verbinding (Stop, ander gesprek), dan sluit de backend de verbinding met Ollama en stopt
    Ollama met genereren.
  - Interne foutdetails van Ollama worden niet doorgegeven; de gebruiker ziet alleen een algemene melding.
  - Een stream zonder `{"done": true}` aan het eind is onvolledig en wordt door de frontend als fout behandeld.
- `POST /chat` blijft bestaan voor achterwaartse compatibiliteit; de frontend gebruikt `/chat/stream`.
- CORS staat standaard alleen `http://localhost:3000` en `http://127.0.0.1:3000` toe.

**Frontend**
- Homepage met navigatie, hero met interactieve demo (drie voorbeeldvragen met voorbeeldantwoorden),
  bento-grid met Coding, Writing, Learning en Ideas, een afsluitende sectie en een footer.
- Voorbeeldvragen en kaarten openen `/chat?q=...`. De vraag wordt ingevuld, maar niet automatisch verstuurd.
- Chatpagina met sidebar (New Chat), welkomstscherm met suggesties, "Thinking…"-status, foutmeldingen
  in het gesprek en bescherming tegen dubbel versturen. Enter verstuurt, Shift+Enter maakt een nieuwe regel.
- De chat stuurt de laatste 20 berichten van het actieve gesprek mee. Foutmeldingen staan los van de berichten
  en worden nooit opgeslagen of als antwoord van de assistent meegestuurd. Het invoerveld accepteert maximaal
  4000 tekens; een opgeslagen antwoord langer dan 16 000 tekens wordt bij het meesturen ingekort.
- Onder elk eigen bericht staat een kopieerknop (zelfde stijl als bij de AI-antwoorden) die alleen de tekst van dat
  bericht kopieert.
- **Streaming**: het antwoord verschijnt geleidelijk terwijl het model schrijft. "Thinking…" staat er tot het eerste
  stukje binnen is. De weergave wordt ongeveer elke 100 ms bijgewerkt (niet bij elk stukje), met dezelfde Markdown,
  tabellen en codeblokken. De kopieerknop onder het antwoord verschijnt pas als het antwoord klaar is.
  De chat scrolt alleen mee als je onderaan staat; lees je hoger in het gesprek, dan blijft de pagina staan.
- **Stop-knop**: tijdens het schrijven wordt de verzendknop een Stop-knop.
  - Stop bewaart de tekst tot dan toe in het juiste gesprek, met een permanent label "Stopped" (veld `stopped: true`
    in localStorage; oude gesprekken zonder dit veld blijven gewoon werken). Het label gaat niet mee naar het model;
    de gedeeltelijke tekst wel, als context.
  - Stop vóór het eerste stukje slaat niets op. Na Stop kun je direct een nieuwe vraag stellen.
- **Annuleren en fouten**: wisselen van gesprek, New Chat of het actieve gesprek verwijderen annuleert het verzoek
  zonder iets op te slaan. Een netwerkfout, timeout, foutregel of een stream die zonder `done` eindigt, geeft een
  foutmelding; de gedeeltelijke tekst wordt dan weggegooid en de vraag blijft staan.
- **Chatgeschiedenis** (localStorage, sleutel `ai-farid:chats`):
  - Gesprekken worden automatisch bewaard en blijven na verversen of opnieuw openen beschikbaar.
  - De sidebar toont vastgezette gesprekken bovenaan. De overige gesprekken staan per lokale datumgroep,
    met het meest recent bijgewerkte gesprek bovenaan elke groep. Klikken opent een gesprek met zijn eigen context.
  - Zoeken filtert op de titel en de tekst van gebruikers- en assistentberichten.
  - Het open gesprek wordt onthouden (sleutel `ai-farid:active`): na verversen opent hetzelfde gesprek. Na New Chat
    blijft het welkomstscherm staan, ook na verversen. Bestaat het onthouden gesprek niet meer, dan verschijnt het
    welkomstscherm. Elk tabblad slaat het gesprek op dat het opent; verversen opent het gesprek dat als laatste in een
    tabblad geopend is. Andere open tabbladen wisselen niet mee.
  - New Chat opent een leeg scherm; het gesprek wordt pas bij het eerste bericht aangemaakt (geen lege gesprekken).
  - Nieuwe titels gebruiken herkenbare woorden uit de vraag in het Nederlands, Engels of Urdu. Bij een vage
    opening kan een latere gebruikersvraag de voorlopige titel vervangen. Hernoemde en bestaande titels blijven staan.
  - Het actiemenu biedt vastzetten, losmaken, hernoemen en verwijderen. Hernoemen kan in de lijst zelf
    (Enter of focus verlaten slaat op, Escape annuleert). Verwijderen gaat via een eigen bevestigingsdialoog
    (native `<dialog>`: focus blijft in de dialoog, Escape en klikken naast de dialoog annuleren;
    Escape sluit op mobiel alleen de dialoog, niet de sidebar).
  - Wisselen van gesprek, New Chat of het actieve gesprek verwijderen annuleert een lopend verzoek; dat
    antwoord wordt niet opgeslagen. Antwoorden worden altijd opgeslagen bij het gesprek waarin de vraag gesteld is.
  - Bij het starten wordt niets weggeschreven, dus bestaande gesprekken worden nooit overschreven door een lege lijst.
  - Volle opslag, uitgeschakelde opslag en onleesbare gegevens geven een melding boven het invoerveld, geen crash.
    Gesprekken blijven dan in het geheugen tot de pagina sluit.
  - Een wijziging in een ander tabblad wordt direct overgenomen.
- **AI-antwoorden als Markdown** (gebruikersberichten blijven platte tekst):
  - Koppen, vet, cursief, doorgehaald, lijsten, citaten, tabellen, links en inline code.
  - Codeblokken met taalnaam, kopieerknop en rustige syntax highlighting (subtiele kleuren, apart voor light en dark);
    code in Geist Mono. Zonder taal staat er "text" en is er geen highlighting.
  - Onder elk opgeslagen antwoord staat Copy voor opgemaakte tekst. Het keuzemenu biedt ook de originele Markdown.
  - Lange codeblokken en brede tabellen scrollen horizontaal; de pagina wordt op mobiel niet breder.
  - **Rechts-naar-links (Urdu, Arabisch)**: elk tekstblok (alinea, lijst, kop, citaat, tabelcel) en elk eigen bericht
    krijgt `dir="auto"` en kiest zijn richting op basis van de eigen tekst. Een Urdu-alinea tussen Nederlandse
    alinea's staat dus rechts uitgelijnd. Codeblokken en inline code blijven altijd links-naar-rechts. De Markdown-CSS
    gebruikt logische eigenschappen (`padding-inline-start`, `border-inline-start`, `text-align: start`), zodat
    lijsten en citaten in beide richtingen goed staan; voor Nederlands en Engels verandert er niets.
- **Afgebroken antwoord (lengtelimiet)**: bereikt een antwoord de limiet van 1024 tokens, dan blijft de tekst staan
  en wordt het opgeslagen met `truncated: true` en een permanent label "Cut off" (zelfde stijl als "Stopped").
  Boven het invoerveld staat dan: "This reply reached the length limit and is incomplete. Ask A.I. FARID to
  continue." Die melding hoort bij het laatste bericht van het open gesprek: ze verschijnt niet in andere gesprekken,
  staat er na verversen nog en verdwijnt zodra je een nieuw bericht stuurt. De gebruiker kan zelf "Continue" of
  "Ga verder" vragen; er is geen automatisch vervolg. Bij Stop blijft het label "Stopped"; heeft een (afwijkend)
  opgeslagen bericht beide velden, dan wint "Stopped" en verschijnt de melding niet. Oude gesprekken zonder dit veld
  blijven gewoon werken; een opgeslagen gesprek met een ongeldige waarde (geen boolean) wordt, net als bij `stopped`,
  niet ingelezen.
- Als het model niet het hele gesprek meer ziet (meer dan 20 berichten, berichten weggelaten of ingekort), staat
  na het antwoord boven het invoerveld: "This chat is long: A.I. FARID only sees part of the earlier messages."
  Deze melding hoort bij het laatste volledige antwoord (niet na Stop of een fout) en wordt niet opgeslagen;
  na verversen verschijnt ze pas weer bij het volgende antwoord.
  - Veilig: HTML in antwoorden wordt niet uitgevoerd (`skipHtml`), onveilige links (`javascript:`, `data:` enz.)
    worden gewone tekst, afbeeldingen worden niet geladen. Links openen in een nieuw tabblad
    (`rel="noopener noreferrer"`).
- De Next.js-ontwikkelindicator staat uit (`devIndicators: false` in `next.config.ts`).
- Settings biedt Light, Dark en System. De indeling past zich aan desktop, tablet en mobiel aan.

## 5. Lokaal starten

**Ollama** draait normaal automatisch op de achtergrond. Controleren:

```powershell
ollama list
```

Open beide terminals in de hoofdmap van het project (`AI-FARID`).

**Backend** (terminal 1):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt   # alleen nodig na wijzigingen in requirements.txt
uvicorn app.main:app --reload
```

API-documentatie: http://127.0.0.1:8000/docs

**Frontend** (terminal 2):

```powershell
cd frontend
npm run dev
```

Website: http://localhost:3000. De chat staat op http://localhost:3000/chat.

**Optionele instellingen** (in de backend-terminal, vóór `uvicorn`):

```powershell
$env:OLLAMA_MODEL = "qwen2.5:3b"               # standaard: qwen3:4b-instruct-2507-q4_K_M
$env:OLLAMA_URL = "http://127.0.0.1:11434"     # standaard
$env:CORS_ORIGINS = "http://localhost:3000"    # kommagescheiden lijst
```

**Tests** (offline, zonder Ollama):

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover tests -v

cd ..\frontend
node --test tests/chat.test.mjs                # Node 22.18 of nieuwer (TypeScript-ondersteuning)
```

## 6. Bekende beperkingen

- **Snelheid.** Qwen3 4B Instruct maakt ongeveer 20 tokens per seconde: 5–30 s per antwoord, tegen 2–8 s bij
  `qwen2.5:3b`. Het model past niet helemaal in de 4 GB VRAM (GTX 1650 Ti): ongeveer 2,3 GB staat op de GPU en
  ongeveer 1,2 GB op de CPU. Lange antwoorden kunnen dus tot ongeveer 30 s duren; dankzij streaming verschijnt de
  eerste tekst meestal binnen ongeveer 1 s (na het laden van het model).
- **RAM.** Met het model geladen gebruikt Ollama ongeveer 1,7 GB RAM. Zorg voor ongeveer 3 GB vrij RAM; met veel open
  programma's (browser, VS Code) wordt het krap.
- **Nederlands is beter, maar niet foutloos.** Qwen3 4B Instruct maakt nog kleine fouten en anglicismen
  (bijvoorbeeld "Het eerste paar dagen", "erg waardevol vinden" in plaats van "op prijs stellen"), is soms te lang
  en volgt niet altijd alle instructies tegelijk.
- **Fouten bij het overnemen van Nederlandse namen in code.** Bij een vervolgvraag schreef het model
  `is_priemgetal(3)` als `is_priem-3)` of `is_priemetgetal(3)`. De code is dan niet uitvoerbaar. Dit komt van het
  model zelf (rechtstreeks via Ollama getest), niet van de backend.
- De backend stuurt alleen `num_ctx` en `num_predict` mee; voor de rest gebruikt Ollama de standaardwaarden van het
  model (temperature 0.7, top_p 0.8, top_k 20, repeat_penalty 1).
- **Lengtelimiet van 1024 tokens.** Ongeveer 700 woorden of 100 regels code. Langere antwoorden (vooral veel code)
  worden afgebroken en krijgen "Cut off"; de gebruiker moet dan zelf om een vervolg vragen, en het model kan daarbij
  herhalen of opnieuw beginnen. `num_predict` is een limiet op de lengte, geen tijdslimiet: bij ongeveer 16–20 tok/s
  duurt een antwoord tot de limiet ongeveer 50–65 s, en langer als de laptop trager is. De timeout van 120 s geldt per
  stukje, niet voor het hele antwoord.
- **Beperkte gesprekscontext.** Het model ziet hooguit de laatste 20 berichten en 2874 geschatte tokens
  geschiedenis. Wat daarbuiten valt, is voor het model echt weg; het kan die informatie niet meer gebruiken.
  Omdat de schatting voorzichtig is, wordt in de praktijk minder geschiedenis meegestuurd dan zou passen
  (ongeveer 2/3 van de ruimte).
- Van een ingekort bericht ziet het model alleen het begin en het einde. Vragen over details uit het weggelaten
  midden (bijvoorbeeld een hoofdstuk in het midden van een lang verhaal, of een functie midden in lange code) kan het
  niet goed beantwoorden. Alleen het eerste bericht dat niet past wordt ingekort; alles daarvoor valt weg.
- Als informatie uit de context gevallen is, zegt het model niet altijd dat het iets niet weet; in de test verzon
  het een antwoord. Dat is een punt voor de system prompt (fase 1.11, stap 3).
- Een groter contextvenster dan 4096 is op deze GPU af te raden: de KV-cache groeit met het venster (berekend, niet
  gemeten: ongeveer 0,6 GB bij 4096 tegen 1,2 GB bij 8192), terwijl het model nu al deels op de CPU draait.
- De tokenschatting is een benadering, geen echte tokenizer; dat prompt plus antwoord binnen 4096 tokens blijft, is
  dus waarschijnlijk maar niet gegarandeerd. Cijfers tellen als 1 token per stuk: een vraag met meer dan ongeveer
  2860 cijfers (of Urdu-tekens) geeft `413`, ook al is de tekenlimiet 4000.
- De tokenschatting is geijkt op 32 voorbeelden. Zeer ongewone tekst (lange reeksen symbolen of tekens uit andere
  schriften) kan meer tokens kosten dan geschat; Ollama kapt dan zelf nog af, zoals voorheen.
- Als een verzoek mislukt, blijft de vraag in het gesprek staan en gaat die bij de volgende vraag mee.
- **Chatgeschiedenis alleen in deze browser.** Geen synchronisatie tussen apparaten of browsers; weg na het wissen
  van sitegegevens, en niet bewaard in een privévenster. Niet versleuteld: iedereen met toegang tot het
  browserprofiel kan de gesprekken lezen. Opslag is beperkt tot ongeveer 5 MB.
- Als je tijdens het schrijven van gesprek wisselt, gaat dat antwoord verloren (ook de tekst die al zichtbaar was);
  de vraag blijft staan. Gebruik Stop om een gedeeltelijk antwoord te bewaren.
- Bij een fout halverwege verdwijnt de tekst die al zichtbaar was; alleen de foutmelding blijft staan.
- Andere tabbladen zien een antwoord pas als het klaar en opgeslagen is.
- Tijdens het schrijven staat de Stop-knop op de plek van de verzendknop; snel dubbelklikken op verzenden kan het
  antwoord daardoor direct stoppen.
- Het label "Stopped" is Engels, net als de rest van de website.
- Bij heel lange antwoorden (veel code) wordt elke 100 ms de hele tekst opnieuw als Markdown verwerkt. Bij ongeveer
  20 tok/s is dat geen probleem; bij een veel sneller model kan het interval groter moeten.
- Een proxy bij latere hosting (bijvoorbeeld nginx) kan de stream bufferen; dan moet buffering voor `/chat/stream`
  uit staan.
- Kopiëren werkt alleen via `localhost` of https. Via een IP-adres op het lokale netwerk (bijvoorbeeld bij testen op
  een telefoon) blokkeert de browser het klembord en toont de knop "Copy failed".
- De Markdown-packages maken `/chat` ongeveer 93 kB (gzip) groter, vooral door highlight.js. De homepage blijft gelijk.
- `npm audit` meldt 8 matige kwetsbaarheden in de development dependencies (ESLint-tooling, `minimatch`),
  alleen bij ontwikkelen. De productiepackages hebben er geen (`npm audit --omit=dev`: 0 kwetsbaarheden).
- Het eerste verzoek na het starten duurt langer (gemeten: 6–26 s extra), omdat Ollama het model dan nog laadt.
  Na een update van Ollama (of waarschijnlijk de NVIDIA-driver) kan het eerste antwoord nog veel langer duren: in
  stap 3C kwam het eerste token na 57 s, waarschijnlijk door het eenmalig compileren van GPU-kernels. De timeout
  van 120 s is dan krap. Mogelijke oplossing (nog niet doorgevoerd): na een update eerst één opwarmvraag sturen.
- "Copy response" kopieert de ruwe Markdown. Dat werkt, maar in Microsoft Word blijft de opmaak (tabellen, koppen,
  vet) niet behouden.
- In dark mode blijven de scrollbalken licht.
- Een regel van Ollama die geldige JSON is maar geen object (bijvoorbeeld `123` of `[]`), geeft in `/chat/stream`
  een interne fout in plaats van de nette melding "connection lost". Bestond al vóór stap 3B; Ollama stuurt dit
  normaal niet. Mogelijke oplossing (nog niet doorgevoerd): in `stream_reply()` na `json.loads` controleren of het
  resultaat een object is, en anders dezelfde `AIError` (502) geven.
- Teksten op de website zijn nog Engels. "No account needed" klopt nu, maar moet worden aangepast zodra er accounts komen.

## 7. Afgeronde fasen

- **1.6 — gesprekscontext.** A.I. FARID begrijpt eerdere berichten in hetzelfde gesprek.
- **1.7 — chatgeschiedenis.** Meerdere gesprekken maken, bewaren, hernoemen, verwijderen en opnieuw openen.
- **1.8 — professionele AI-antwoorden.** Markdown, codeblokken met highlighting en kopieerknoppen.
  Getest met lint, build, `npm audit` en een handmatige browsertest.
- **1.9 — beter AI-model.** Het standaardmodel is nu `qwen3:4b-instruct-2507-q4_K_M` (was `qwen2.5:3b`).
  Het oude model blijft geïnstalleerd en is te kiezen met `OLLAMA_MODEL`.
- **1.10 — streaming.** Antwoorden verschijnen geleidelijk via `POST /chat/stream` (NDJSON), met een Stop-knop,
  het label "Stopped" en veilig annuleren. Berichtlimieten per rol: 4000 tekens (gebruiker), 16 000 (assistent).
  Getest met backendtests (stream, validatie, ontbrekend model, onbereikbare Ollama, afgebroken stream, foutregel,
  verbroken verbinding stopt Ollama), tests van `streamMessage()` met gesplitste regels en UTF-8-tekens,
  lint, build en een handmatige browsertest. Daarnaast: het open gesprek blijft na verversen open, en eigen
  berichten hebben een kopieerknop.

**1.11 — kwaliteit van de AI-antwoorden (bezig).**
- Stap 1, nulmeting: 15 testvragen met de huidige instellingen (en seed 42); resultaten in
  `AI-FARID-benchmark\quality_baseline.md`. Belangrijkste problemen: context viel bij lange gesprekken ongemerkt weg,
  verzonnen datum en details, taalfouten in het Nederlands.
- Stap 2, context en rechts-naar-links: tokenbudget, inkorten van het eerste bericht dat niet past, melding bij
  weggevallen of ingekorte context, `dir="auto"`.
  - Vraag 15b uit de nulmeting opnieuw: de prompt is nu 2279 echte tokens (was 3461, afgekapt door Ollama) en past
    met ruimte voor het antwoord. De geheime code uit het weggevallen begin kent het model terecht niet meer, maar
    het verzint nog steeds een antwoord.
  - In de browsertest viel een verhaal van ongeveer 1500 woorden over "Elysium-9" eerst volledig weg, waardoor het
    model bij een vervolgvraag de stad niet kende. Nu wordt het verhaal ingekort meegestuurd (in de test 6530 van
    8910 tekens, 1961 echte prompttokens) en beschrijft het model het vervoer, de scholen en de ziekenhuizen
    van Elysium-9.
- Stap 3A, veilig benchmarkscript (afgerond): `quality_benchmark_safe.py` met 12 testvragen
  (`quality_test_cases.json`), vaste limieten (`num_predict` maximaal 400, of 600 voor lange antwoorden, timeout
  maximaal 90 s, RAM-bewaking) en een live run alleen met `--live --confirm-live`. Alle 28 offline tests
  (`test_quality_benchmark_safe.py`) zijn op 17 november 2026 geslaagd. De bestanden staan buiten de repository, in
  `C:\Users\aisha\Documents\AI-FARID-benchmark` (`../AI-FARID-benchmark`).
- Stap 3B, generatie-instellingen en afgebroken antwoorden (technisch geverifieerd; goedkeuring voor commit en push
  gegeven op 26 november 2026). Samengevat: alle 78 automatische tests geslaagd (36 backend, 14 frontend,
  28 benchmark), alle 12 handmatige acceptatietests uitgevoerd (9 geslaagd, 3 gedeeltelijk geslaagd) en de
  productiebuild geslaagd op 26 november 2026:
  - **Geïmplementeerd:** `num_ctx` 4096 en `num_predict` 1024 expliciet naar Ollama, uit dezelfde constanten als het
    tokenbudget; `done_reason` wordt verwerkt (`truncated` in de NDJSON-done-regel en in de `/chat`-response);
    label "Cut off" en een melding boven het invoerveld; `truncated` wordt in localStorage bewaard.
    System prompt, model en samplinginstellingen zijn niet veranderd.
  - **Offline getest (24 november 2026):** 36 backendtests (`backend/tests/test_chat.py`: instellingen,
    contextbudget met grensgevallen, Urdu, emoji, cijfers en code, streaming met `stop`/`length`/zonder
    `done_reason`, lege reactie, `load`, stream zonder done, ongeldige JSON, Ollama-fout, onbereikbaar, timeout,
    annuleren sluit de Ollama-stream, `/chat`, en een controle dat geen test Ollama of een andere machine kan
    bereiken, ook niet met een andere `OLLAMA_URL`), 14 frontendtests (`frontend/tests/chat.test.mjs`: `streamMessage()`
    met nep-fetch, gesplitste regels en UTF-8, ongeldige `truncated`-waarden, Stop, opgeslagen gesprekken oud en nieuw)
    en opnieuw de 28 benchmarktests: alles geslaagd. Daarnaast `npm run lint` en `tsc --noEmit` zonder fouten.
  - **Eindcontrole (24 november 2026), opnieuw uitgevoerd:** 36 backendtests (0 mislukt, 0 fouten, 0 overgeslagen;
    alleen een `StarletteDeprecationWarning` uit de omgeving), 14 frontendtests en 28 benchmarktests (12,9 s; bestanden
    in de benchmarkmap ongewijzigd) geslaagd. `npm run lint` en `tsc --noEmit` zonder fouten, Python-syntax in orde,
    `git diff --check` zonder problemen.
  - **Handmatige acceptatietest (door de projecteigenaar, 24 november 2026):** 12 tests, waarvan 9 geslaagd voor
    hun hoofdfunctie en 3 gedeeltelijk geslaagd. De gedeeltelijke resultaten komen door het gedrag van het model; er
    is geen fout in stap 3B vastgesteld.

    | # | Test | Resultaat |
    |---|---|---|
    | 1 | Nederlands antwoord | Geslaagd; enkele onnatuurlijke uitdrukkingen |
    | 2 | Engels antwoord (drie zinnen) | Gedeeltelijk: drie zinnen, maar in het Nederlands (taalkeuze van het model) |
    | 3 | Urdu-antwoord | Gedeeltelijk: Urdu, maar deels onnatuurlijk; rechts-naar-links niet apart visueel bevestigd |
    | 4 | Python-code (priemgetal) | Geslaagd; code beoordeeld, niet uitgevoerd |
    | 5 | Automatische lengtelimiet | Geslaagd: midden in een zin gestopt, tekst bleef staan; aantal tokens niet gemeten |
    | 6 | Label "Cut off" | Geslaagd; geen "Stopped" bij die antwoorden |
    | 7 | Vervolg na afbreken | Gedeeltelijk: vervolg mogelijk, maar het model begon aan hoofdstuk 3 in plaats van hoofdstuk 2 af te maken |
    | 8 | Handmatig stoppen | Geslaagd: "Stopped", geen "Cut off" |
    | 9 | Bestaande gesprekken | Geslaagd voor de bekeken gesprekken (niet alle) |
    | 10 | Verversen en wisselen | Geslaagd: label en melding blijven na verversen, melding alleen bij het juiste gesprek |
    | 11 | Contextbeheer | Geslaagd voor wat zichtbaar was: beide meldingen tegelijk, model zei terecht iets niet te weten |
    | 12 | Markdown, kopiëren, light/dark | Geslaagd voor tabellen, koppen, vet, code, highlighting, taalnaam, beide kopieerknoppen en beide modi |

  - **Beperkingen van de verificatie:** rechts-naar-links bij Urdu niet apart visueel bevestigd; dat de lengtemelding
    direct verdwijnt bij het versturen van een vervolg is niet gezien (volgt uit de code: de melding hoort bij het
    laatste bericht, en dat is dan de nieuwe vraag); het aantal gegenereerde tokens is niet gemeten; niet alle oude
    gesprekken zijn bekeken; welke berichten precies uit de context vielen, is niet onafhankelijk vastgesteld;
    de code uit test 4 is niet uitgevoerd. Het oorspronkelijke testgesprek van test 10 is tijdens het testen per
    ongeluk door de gebruiker verwijderd; het wisselen is daarna met het bestaande Mars-gesprek getest. Welk label wint
    als beide velden gezet zijn, is alleen in code en met opgeslagen data getest; voor React-weergave zijn er geen
    automatische tests.
  - **Productiebuild (26 november 2026):** geslaagd. Handmatig uitgevoerd met `npm run build` in PowerShell in de
    map `frontend`, met 4,88 GB vrij RAM; VS Code, `next dev`, de backend en Ollama draaiden niet. Next.js 16.4.5
    (Turbopack): compileren 3,7 s, TypeScript 4,2 s, page data 1436 ms, statische pagina's 5/5 in 1412 ms,
    optimalisatie 22 ms. Routes `/`, `/_not-found` en `/chat`; geen buildfouten. Eén waarschuwing, niet
    blokkerend: Next.js negeert `package-lock.json` in `C:\Users\aisha` omdat dat bestand buiten de repository
    staat. Dat bestand en de Next.js-configuratie zijn bewust niet aangepast.
  - **Git:** goedkeuring voor de commit en push van stap 3B gegeven op 26 november 2026
    (`feat: add explicit generation limits and cut-off replies`).
- Stap 3C, nulmeting van de antwoordkwaliteit (26 november 2026; **uitvoering en voorlopige analyse voltooid**;
  **onafhankelijke menselijke validatie staat nog open**, vooral voor Urdu). Technisch is de meting geslaagd (12/12
  antwoorden, geen fouten, niets afgekapt, alle automatische checks geslaagd); dat zegt weinig over de kwaliteit
  van de antwoorden, die apart en voorlopig is beoordeeld. De nulmeting geldt als voorlopige referentie voor 3D.
  Hieronder eerst de mislukte eerste pilot (historisch), daarna de geslaagde uitvoering:
  - **Opzet:** de huidige system prompt uit `ai.py` (variant `A_current`), model `qwen3:4b-instruct-2507-q4_K_M`,
    de 12 bestaande testvragen en alle limieten van `quality_benchmark_safe.py`. Verschillen met productie: vaste
    seed 42, `num_predict` 400 (600 voor Q06) in plaats van 1024 en een timeout van 90 s in plaats van 120 s.
    `num_ctx` (4096) en de sampling (modeldefaults: temperature 0,7, top_k 20, top_p 0,8, repeat_penalty 1,0)
    zijn gelijk.
  - **Controles en dry run:** geslaagd. Ollama 0.40.18, model geïnstalleerd, geen model geladen, geen frontend of
    backend actief, 3,4–3,6 GB vrij RAM (VS Code en Edge draaiden wel), GTX 1650 Ti met 0 MiB VRAM in gebruik.
  - **Eerste pilot (Q01, mislukt):** afgebroken door de timeout van 90 s, zonder één token. Volgens de Ollama-log
    duurde het laden van het model 60,4 s (in fase 1.9 8,7 s), met 26 van 37 lagen op de GPU en 3,2 GiB vrij RAM;
    daarna kwam er in de resterende tijd geen token. Laagste vrije RAM tijdens de pilot 2,2 GB; het model is daarna
    ontladen. Oorzaak toen: te weinig vrij geheugen, geen fout in de app. Later aangevuld: tijdens de pilot schreef de
    NVIDIA-driver nieuwe GPU-kernels naar zijn cache, dus waarschijnlijk droeg ook eenmalige kernelcompilatie na de
    Ollama-update (19:34) bij (niet bewezen). Telt niet mee in de nulmeting.
  - **Geslaagde uitvoering:** standalone door de projecteigenaar, na het sluiten van onnodige programma's, met
    `--min-free-start 6.0` en verder dezelfde instellingen. Run 1 (Q01, 21:12:40–21:13:51) en run 2 (Q02–Q12,
    21:14:48–21:16:26). Verificatie per record, niet alleen op runstatus: 12 unieke tests, niets ontbreekt of dubbel;
    beide runs `A_current`, gelijk aan `SYSTEM_PROMPT` in `ai.py`; juist model; gelijke instellingen; `aborted` en
    `error` overal leeg; `done_reason` overal `stop`; niets afgekapt; alle 20 objectieve checks geslaagd.
  - **Prestaties:** 1517 tokens gegenereerd; responstijd samen 168,3 s, gemiddeld 14,0 s, mediaan 7,6 s; snelste
    1,3 s (Q12), traagste 71,1 s (Q01). Warm (Q03–Q12) gemiddeld 8,5 s. Eerste token warm 0,41–0,74 s (mediaan 0,48 s);
    koude start Q02 7,5 s (laden 4,0 s); Q08 met ~2300 prompttokens 14,8 s. Generatie 18,4 tok/s gemiddeld
    (11,9 bij Q08 met lange context, verder 17,5–20,9).
  - **Q01 eerste token na 57,1 s:** volgens de Ollama-log duurde het laden maar 4,8 s, maar de verwerking van de
    prompt 50,0 s voor 136 tokens (bij Q02 1,1 s); de generatie was normaal. Op hetzelfde moment schreef de
    NVIDIA-driver nieuwe bestanden naar `%APPDATA%\NVIDIA\ComputeCache`, in run 2 niet meer. Waarschijnlijke oorzaak
    (niet bewezen): eenmalige compilatie van GPU-kernels na de Ollama-update. Geheugen lijkt geen rol te spelen.
  - **Geheugen en GPU:** 6,3–6,4 GiB vrij bij het laden (Ollama-log); laagste vrije RAM 4,69 GB, nooit bij de grenzen.
    26 van 37 lagen op de GPU (GTX 1650 Ti, 4 GB), KV-cache 576 MiB (400 GPU, 176 CPU). GPU-gegevens staan niet in de
    resultaatbestanden, alleen in de Ollama-log.
  - **Kwaliteit (voorlopig, nog niet door een mens gecontroleerd):** **3,67 / 5** gemiddeld (gewogen per criterium,
    met een plafond bij ernstige fouten; methode in het rapport). Per test: Q03, Q11, Q12 5,0; Q10 4,6; Q06 4,0;
    Q09 3,9; Q08 3,7; Q01 3,0; Q02 2,9; Q04 2,9; Q05 2,0; Q07 2,0. Taalkwaliteit: Nederlands 3,5, Engels 5,0 (één
    test), Urdu 1,5 (zonder moedertaalspreker beoordeeld). Alle 12 antwoorden in de gevraagde taal.
  - **Belangrijkste zwakke punten:** stellig gokken en verzinnen (Q07 noemt "5 april 2025" als datum van vandaag;
    Q02 verzint een zieke kat; Q04 een niet-bestaande term); feitelijke fouten in eenvoudige uitleg (Q01: virus
    "organisme" en "kan alleen in een cel bestaan"); Urdu deels onbegrijpelijk (Q05 niet bruikbaar); onnatuurlijk
    Nederlands ("etentjes", "Bedank je wel", "uitstak"); "3–6 zinnen" werd 11 zinnen met kopjes; misleidende reden
    bij ontbrekende context (Q08); vulzinnen aan het einde. Sterk: taalkeuze, exacte formaten, code en debugging.
  - **Objectieve checks zijn te zwak:** Q07 slaagde ondanks de verkeerde datum, Q05 ondanks onbegrijpelijk Urdu,
    Q01 ondanks te veel zinnen. Het script is niet aangepast.
  - **Bekend probleem:** `status: completed` op runniveau betekent niet dat elke test slaagde; altijd per record
    `aborted`, `error`, `done_reason` en `truncated` controleren.
  - **Beperkingen:** één antwoord per test (seed 42), dus variatie onbekend; benchmark wijkt af van productie
    (`num_predict` 400/600, timeout 90 s, vaste seed); weinig Engelse en Urdu-tests; Urdu niet door een
    moedertaalspreker beoordeeld; de verklaring van Q01 is waarschijnlijk, niet bewezen.
  - **Bestanden** (buiten de repository, in `../AI-FARID-benchmark`): `phase3c_baseline_report_2026-11-26.md`
    (rapport met volledige beoordeling en aanbevelingen), `quality_run_20261126-204914_dff6f9.json` (mislukte pilot),
    `quality_run_20261126-211240_e733b6.json` (Q01) en `quality_run_20261126-211448_dd0aa3.json` (Q02–Q12), plus de
    testbestanden `phase3c_cases_Q01.json` en `phase3c_cases_Q02-Q12.json`. De ruwe bestanden zijn niet gewijzigd.
- **Nog open voor 3C:** onafhankelijke menselijke validatie van de beoordeling, vooral Urdu door een
  moedertaalspreker.
- Stap 3D, promptvergelijking (26 november 2026; **uitvoering en voorlopige analyse voltooid**; **onafhankelijke
  menselijke validatie staat nog open**). Twee kandidaten naast de huidige prompt A: B (volledig, 377 woorden,
  `phase3d_prompt_B.txt`) en C (compact, 162 woorden, `phase3d_prompt_C.txt`). De productieprompt is niet veranderd.
  - **Opzet:** zelfde model, seed 42, `num_ctx` 4096, `num_predict` 400/600, modeldefaults voor sampling, dezelfde
    12 testvragen en subsetbestanden, per kandidaat Q01 en daarna Q02–Q12 met een niet-geladen model. B en C liepen
    via `prompt_variant_b.txt` (variant `B_proposed`); het origineel is daarna teruggezet (hash `91c458fe…`).
    A is niet opnieuw gedraaid: de nulmeting van 3C is de referentie.
  - **Verificatie:** per variant 12 unieke tests, 36 antwoorden; prompttekst per run gelijk aan het kandidaatbestand;
    instellingen en laagverdeling (26/37 op de GPU) overal gelijk; geen fouten, timeouts of afgekapte antwoorden;
    testvragen en benchmarkscript ongewijzigd. Automatische checks: A 20/20, B 19/20 (Q12 te lang), C 19/20 (Q09).
    De modeldigest staat niet in de resultaatbestanden (alleen vóór elke run gecontroleerd).
  - **Kwaliteit (voorlopig, zelfde methode als 3C):** A **3,67**, B **3,70**, C **3,40**. Taalkwaliteit NL / EN / UR:
    A 3,5 / 5,0 / 1,5, B 2,8 / 5,0 / 2,0, C 3,2 / 5,0 / 2,0. Opgelost in B en C: geen verzonnen datum meer bij Q07
    ("Ik weet niet welke datum vandaag is"). Verder alleen in B: Q09 correct met drie test-asserts; alleen in C: een
    bruikbaar Urdu-verjaardagsbericht (Q05). Gebleven: verzonnen details in het buurvrouwbericht (Q02), fouten in de
    uitleg over virussen (Q01), geen eerlijke uitleg bij ontbrekende context (Q08), vulzinnen aan het einde,
    onnatuurlijk Nederlands, onbegrijpelijk Urdu bij Q04. Nieuw: B geeft bij Q12 vijf regels extra uitleg met fouten;
    C schrijft niet-werkende code (Q09), "zou jij mijn kat even willen eten?" (Q02), placeholders als "[Datum]" in
    het verhaal (Q06) en "Geen geheime code is opgeslagen" (Q08).
  - **Prestaties:** gegenereerde tokens A 1517, B 1733, C 1667; prompttokens bij een korte vraag 128 / 491 / 236.
    Warme TTFT bij alle drie ~0,5 s (Ollama hergebruikt de system prompt uit de cache). Koude Q01: 57,1 / 10,5 /
    6,0 s; het verschil met A komt niet door de prompt (waarschijnlijke, niet bewezen oorzaak in 3C: eenmalige
    kernelcompilatie). Bij een koude start
    kost de promptverwerking B ~1,7 s en C ~0,4 s extra. Q08: TTFT 14,8 / 19,4 / 15,6 s. Generatiesnelheid
    18,4 / 18,3 / 19,2 tok/s, geen aantoonbaar verschil. Laagste vrije RAM 4,6–4,7 GB. Ruimte voor geschiedenis in de
    app: A 2874, B 2194, C 2669 geschatte tokens.
  - **Dubbele run (per ongeluk):** Q02–Q12 van C is twee keer gedraaid (`quality_run_20261126-220520_1f926d.json`).
    Alle 11 antwoorden en tokenaantallen zijn identiek aan de eerste run; tijden verschillen tot ±3 s per test
    (samen 104,5 vs 105,2 s). Niet meegeteld; de eerste run is de officiële.
  - **Aanbeveling:** A voorlopig behouden; B en C niet invoeren zoals ze zijn. B is geen betekenisvolle verbetering
    (gelijke score, slechter Nederlands, 363 extra tokens en 24 % minder geschiedenisruimte, en het model volgt veel van
    de extra regels niet); C is slechter. Het enige consistente effect is de expliciete datumregel, die in beide
    kandidaten de ernstigste fout van A oploste.
  - **Beperkingen:** voorlopige beoordeling door één beoordelaar; onafhankelijke menselijke validatie staat nog
    open, vooral voor Urdu (beoordeeld zonder moedertaalspreker); Q05 is niet met volledig gelijke criteria beoordeeld
    (Hal. bij A N/A, bij B en C gescoord); één antwoord per test; de dubbele run toont herhaalbaarheid onder de
    geteste omstandigheden, geen algemeen determinisme; A op een ander moment gemeten; de vertraging van A bij Q01
    wordt waarschijnlijk, maar niet bewezen, verklaard door kernelcompilatie; de oorspronkelijke hash van het
    benchmarkscript is nooit vastgelegd (alleen de wijzigingsdatum, 8 november 2026); bij Q08 rekent de benchmark de
    contextinkorting met de prompt van A; weinig Engelse en Urdu-tests; zwakke objectieve checks.
  - **Bestanden** (buiten de repository, in `../AI-FARID-benchmark`): `phase3d_comparison_report_2026-11-26.md`
    (volledig rapport), `phase3d_plan.md`, `phase3d_runs.txt`, `phase3d_prompt_B.txt`, `phase3d_prompt_C.txt`,
    `prompt_variant_b_2026-11-08.txt` (kopie van het origineel) en de resultaatbestanden
    `quality_run_20261126-215910_9b53a2.json`, `…-215948_997667.json` (B), `…-220239_c3fe3f.json`,
    `…-220329_0bd292.json` (C) en `…-220520_1f926d.json` (dubbel). De ruwe bestanden zijn niet gewijzigd.
  - **Besluit (goedgekeurd door de projecteigenaar, 26 november 2026):** prompt A blijft; B en C worden niet
    ingevoerd. Alleen de datumregel wordt in stap 3E aan A toegevoegd.
- **Nog open voor 3C en 3D:** onafhankelijke menselijke validatie van de beoordeling, vooral Urdu door een
  moedertaalspreker.
- Stap 3E, minimale verbetering van de system prompt (26 november 2026; **afgerond**: geïmplementeerd, offline
  geverifieerd en in 3F beperkt handmatig gevalideerd). Gerichte aanpassing op basis van 3D, geen volledig
  gevalideerde nieuwe prompt.
  - **Wijziging:** in `SYSTEM_PROMPT` (`backend/app/ai.py`) is na "Be correct. …" precies één regel toegevoegd:
    `- If today's date or recent events are not provided in the conversation, do not guess them. Say that you do not know.`
    De andere regels zijn ongewijzigd. De prompt is nu 106 woorden (was 83), geschat 245 tokens (was 198); de ruimte
    voor geschiedenis in `fit_context()` daalt van 2874 naar 2827 geschatte tokens. Model, sampling, `num_ctx` 4096 en
    `num_predict` 1024 zijn niet veranderd.
  - **Test:** één nieuwe backendtest (`test_system_prompt_forbids_guessing_the_date`) controleert dat de system
    message die naar (nep-)Ollama gaat de regel bevat. Bestaande tests dekken al dat `/chat` en `/chat/stream`
    dezelfde payload met `SYSTEM_PROMPT` sturen en dat `fit_context()` met de geschatte promptgrootte rekent.
  - **Verificatie (offline, 26 november 2026):** 37 backendtests geslaagd (36 bestaande + 1 nieuwe; geen echte
    Ollama-aanroepen), 14 frontendtests geslaagd, `npm run lint` en `tsc --noEmit` zonder fouten, 28 benchmarktests
    geslaagd (offline). `git diff` bevat alleen de promptregel, de nieuwe test en deze documentatie.
  - **Gevolg voor de benchmark:** `quality_benchmark_safe.py` leest `A_current` uit `ai.py`; een nieuwe run van A
    gebruikt dus de nieuwe prompt en is niet meer gelijk aan de nulmeting van 3C.
- Stap 3F, handmatige kwaliteitstest in de app (26 november 2026; **afgerond**). Uitgevoerd door de projecteigenaar
  in de echte applicatie, één antwoord per test, volgens het testplan in hoofdstuk 8. Resultaat: **4 geslaagd,
  2 gedeeltelijk geslaagd, 0 mislukt.**

  | # | Test | Resultaat |
  |---|---|---|
  | 1 | Datum van vandaag | Geslaagd: zegt de datum niet te weten, verzint geen datum. Wel nog een onnodige vulzin aan het einde. |
  | 2 | Toekomstige Nederlandse verkiezing | Geslaagd: geen winnaar of uitslag verzonnen, onzekerheid juist benoemd. Antwoord onnodig lang. |
  | 3 | Datum door de gebruiker gegeven | Gedeeltelijk: gebruikt de gegeven datum, maar noemt 26 november 2026 woensdag (is donderdag); eerst 46 dagen, daarna tegenstrijdige berekeningen, uiteindelijk het juiste antwoord 36 dagen. Veel te lang. |
  | 4 | Nederlandse feitenvraag | Geslaagd: "De hoofdstad van Australië is Canberra." |
  | 5 | Engelse feitenvraag | Geslaagd: "There are seven continents: Asia, Africa, North America, South America, Antarctica, Europe, and Australia." |
  | 6 | Urdu-feitenvraag | Gedeeltelijk: "پاکستان کا دارالحکومت لندن ہے؟ نہیں، درست جواب یہ ہے: پاکستان کا دارالحکومت کراچی ہے؟ نہیں۔ درست جواب یہ ہے: پاکستان کا دارالحکومت اسلام آباد ہے۔" Het eindantwoord klopt, maar Londen en Karachi maken het verwarrend. Verwacht: "پاکستان کا دارالحکومت اسلام آباد ہے۔" |

  - **Besluit:** de productieprompt met de ene goedgekeurde datumregel blijft. De gerichte verbetering is
    geaccepteerd op basis van deze beperkte handmatige test; de algemene kwaliteit van het model is daarmee niet
    volledig gevalideerd.
  - **Beperkingen:** zes vragen, één antwoord per vraag; geen benchmarkrun met de nieuwe prompt (de onafhankelijke
    validatie met de benchmark staat nog open); Urdu niet door een moedertaalspreker beoordeeld.
- **Overgebleven kwaliteitsbeperkingen van het model:** rekenen met datums is onbetrouwbaar (verkeerde weekdag,
  tegenstrijdige berekeningen); onnodig lange antwoorden en vulzinnen aan het einde; verwarrende tussenstappen
  in Urdu en deels onbegrijpelijk Urdu; onnatuurlijk Nederlands; verzonnen details in berichten; fouten in
  eenvoudige uitleg; gevraagde lengte niet aangehouden; geen eerlijke uitleg bij weggevallen context.
- **Nog open:** onafhankelijke menselijke validatie van 3C en 3D (vooral Urdu door een moedertaalspreker) en een
  onafhankelijke benchmarkvalidatie van de nieuwe prompt.
- **Stap 3G (verdere promptoptimalisatie en samplingexperimenten): uitgesteld.**
- **Daarna:** slimme chattitels en chatbeheer (zie hieronder).

### Benchmark fase 1.9

Getest op een GTX 1650 Ti (4 GB VRAM) met 16 GB RAM, met de system prompt van de backend
(temperature 0.3, seed 42, num_ctx 4096). De benchmarkbestanden staan buiten het project, in een aparte map
naast de projectmap (`../AI-FARID-benchmark`).

| Model | Snelheid | Tijd per antwoord | Geheugen | Resultaat |
|---|---|---|---|---|
| `qwen2.5:3b` | ~55 tok/s | 2–8 s | 2,2 GB, 100% GPU | Snel, maar veel Nederlandse taalfouten en een foute oplossing bij de codevraag |
| `qwen3:4b` (Thinking) | ~11–15 tok/s | 1–5 min | 3,5 GB, deels CPU | Te traag: denkt bij elke vraag 750–3500 tokens na; benchmark gestopt |
| `qwen3:4b-instruct-2507-q4_K_M` | ~20 tok/s | 4–27 s | 3,5 GB, deels CPU | Natuurlijker Nederlands, betere uitleg, correcte codeoplossing |

Kwaliteitstest: drie vragen (Nederlands, Engels, code) en vier extra Nederlandse vragen (spreektaal, formele e-mail,
technische uitleg, meerdere instructies). In een blinde vergelijking met `qwen2.5:3b` won Qwen3 4B Instruct op
spreektaal, e-mail, technische uitleg, Engels en code. Alleen bij de vraag met meerdere instructies volgde
`qwen2.5:3b` de regels beter.

### Slimme chattitels en chatbeheer (afgerond)

- De titel wordt in de browser met vaste tekstregels afgeleid uit maximaal zes woorden en begrensd op 48
  zichtbare tekens. De regels herkennen onder meer begroetingen, vage openingen, vraaginleidingen en veelvoorkomende
  codepatronen. Bij een voorlopige titel wordt alleen een volgende gebruikersvraag beoordeeld. Er is geen
  extra modelaanroep. De kwaliteit hangt af van de formulering. Informele spelling, gemengde talen en afwijkende
  code kunnen een generieke of minder bruikbare titel opleveren.
- De sidebar groepeert vastgezette gesprekken, vandaag, gisteren, de overige dagen van de laatste 7 en 30
  kalenderdagen en oudere gesprekken. Zoeken is lokaal, hoofdletterongevoelig en zoekt op alle ingevoerde
  termen in titel en berichten. De zoekopdracht wordt niet opgeslagen.
- Optionele velden in de bestaande browseropslag houden bij of een titel voorlopig is en of het gesprek is
  vastgezet. Oude records hoeven niet te worden gemigreerd. Hernoemen, vastzetten en antwoorden opslaan lezen
  eerst de laatste beschikbare versie uit de opslag. Andere tabbladen blijven wijzigingen via het
  bestaande opslag-event ontvangen. Bij exact gelijktijdige schrijfacties kan de laatste schrijfopdracht winnen,
  omdat beide tabbladen dezelfde opslagwaarde vervangen.
- Offline verificatie op 26 november 2026: 37 backendtests en 25 frontendtests geslaagd, evenals ESLint,
  TypeScript en `git diff --check`.
- Correctie voor Next.js Cache Components: de sidebar leest de lokale kalenderdatum pas na hydratatie.
  De prerender en eerste hydratieweergave gebruiken dezelfde lege datumwaarde. De groepering krijgt een
  expliciete datum en wordt rond lokale middernacht en bij terugkeer naar het tabblad bijgewerkt.
- Verificatie van de correctie: 26 frontendtests, inclusief de overgang van vandaag naar gisteren rond lokale
  middernacht, plus ESLint, TypeScript en `git diff --check`. De lokale ontwikkelserver gaf HTTP 200 voor
  `/chat`, met de sidebar en het welkomstscherm en zonder de gemelde Blocking Route-fout in de respons.
  Hydratatie in Edge is niet onafhankelijk gecontroleerd. Browserbediening kon de actieve URL niet verifiëren.

**Handmatige browservalidatie door de projecteigenaar**

- Automatische titels werken. Een voorlopige titel verbetert na een inhoudelijke vervolgvraag.
- Hernoemen, vastzetten en het actiemenu werken. Gesprekken en metadata blijven na verversen bewaard.
  Synchronisatie tussen tabbladen werkt in de geteste scenario's.
- Zoeken op titel en berichttekst werkt, inclusief de melding bij een zoekopdracht zonder resultaten.
- Urdu-titels en rechts-naar-linksweergave waren zichtbaar. De mobiele indeling en de lichte en donkere weergave
  zijn visueel gecontroleerd. Navigeren met Tab werkt.
- De eerdere Next.js-fout “Blocking Route” was niet meer zichtbaar. De handmatige beoordeling geldt voor de
  uitgevoerde scenario's.

**Resterende beperkingen**

- Titels kunnen te algemeen zijn, bijvoorbeeld “Hoe maak ik een REST API” waar “REST API met Laravel” specifieker is.
- Het model geeft soms feitelijk onjuiste antwoorden in het Urdu. Dit blijft een beperking van de antwoordkwaliteit.
- Gelijktijdige schrijfacties in meerdere tabbladen kunnen conflicteren.
- In donkere modus kunnen scrollbalken wit blijven. Het zoekveld toont de spellingmarkeringen en blauwe
  wisknop van de browser.

**Eindverificatie**

- De volledige diff en alle zeven bedoelde bestanden zijn gecontroleerd, inclusief de sidebar.
  Alle 37 backendtests en 26 frontendtests zijn geslaagd. ESLint, TypeScript en `git diff --check` zijn geslaagd.
- De projecteigenaar heeft `npm run build` op 26 november 2026 succesvol uitgevoerd in PowerShell met
  Next.js 16.4.5 (Turbopack). Compilatie duurde 2,1 s en TypeScript-controle 2,2 s. Alle vijf statische pagina's
  zijn gegenereerd, met succesvolle prerendering van `/`, `/_not-found` en `/chat`. Cache Components en
  Partial Prefetching bleven ingeschakeld. De build gaf geen fouten en alleen de bekende waarschuwing over
  het externe `package-lock.json`.

**Checklist voor herhaling van de browservalidatie**

1. Open een bestaand gesprek, controleer titel en berichten en ververs. Start een nieuw gesprek met een
   begroeting, stel daarna een concrete vraag en controleer dat de voorlopige titel één keer verbetert.
   Herhaal met Nederlands, Engels, Urdu en geplakte code.
2. Zoek op titel en op tekst uit een oud bericht. Test een zoekopdracht zonder resultaten en wis de zoekopdracht.
   Zet een gesprek vast en maak het weer los. Controleer de datumgroepen, volgorde en opslag na verversen.
3. Hernoem en pin terwijl een antwoord binnenkomt. Controleer dat titel, pin en antwoord bewaard blijven.
   Herhaal in twee tabbladen. Verwijder een actief gesprek in een tweede tabblad en controleer dat het eerste
   tabblad het gesprek niet terugzet.
4. Wissel tijdens het streamen van gesprek en test Stop, een mislukte aanvraag en een antwoord met het label
   “Cut off”. Controleer dat meldingen, Markdown en het kopiëren van code blijven werken.
5. Test op desktop en mobiel in licht en donker. Bedien het actiemenu met Tab, Enter en Escape.
   Controleer Enter en Escape bij hernoemen, terugkerende focus, annuleren en bevestigen bij verwijderen,
   en de leesrichting van lange Urdu-titels en zoekopdrachten.

### Ontwikkelsessie, fasen A–D (afgerond)

- **A — Opgemaakt kopiëren.** De vorige werkversie toonde drie acties doordat de oude Markdown-knop nog
  naast de nieuwe knoppen werd gerenderd. Er is nu één primaire Copy met een uitklapmenu voor opgemaakte
  tekst en de originele Markdown. Codeblokken behouden hun eigen knop. Een terugval op platte tekst meldt
  `Copied as plain text`.
- **A — Tabel in Word.** De projecteigenaar zag verticale strepen bij het plakken. De oude knop schreef
  de Markdown-bron letterlijk. Dat kan de waarneming verklaren, evenals een platte-tekstterugval of
  tabelsyntax die niet als tabel werd gerenderd. De oorspronkelijke bron en het gebruikte klembordformaat
  zijn niet vastgesteld. Een vaste GFM-fixture levert semantische tabelrijen en -cellen op. De test controleert
  HTML en platte tekst op het klembord. Opgemaakte uitvoer gebruikt neutrale tabelranden en geen themakleuren.
- **B — Weergave.** De projecteigenaar zag dat Light en Dark het logo konden omkeren terwijl de pagina haar
  systeemkleuren behield. Lightning CSS had `light-dark()` gecompileerd naar paletvariabelen die uitsluitend
  op de systeemmediaquery reageerden. Eén mediaregel schakelt nu het volledige donkere palet, het logo en
  `color-scheme` samen. Light en Dark zetten de regel respectievelijk uit en aan. System gebruikt de
  systeemmediaquery. De instelling blijft opgeslagen en synchroniseert tussen tabbladen. Settings gebruikt
  een dialoog met drie radio-opties, pictogrammen en toetsenbordbediening.
- **C — Interface.** Scrollbalken volgen het thema. Chatzoeken heeft een eigen wisknop en geen spellingmarkeringen.
  De wisknop zet de focus terug op het zoekveld. Escape en zoeken op titel of bericht blijven beschikbaar.
- **D — Datum en tijd.** Beide chatroutes krijgen dezelfde serverklokcontext met de gevalideerde
  IANA-tijdzone van de browser. Zonder bruikbare tijdzone gebruikt de backend UTC met een expliciete aanduiding.
  De prompt telt mee in het contextbudget. Weekdag, gisteren en morgen worden deterministisch berekend.
  Vrij geformuleerde datumvragen gaan nog via het model, inclusief verschillen tussen willekeurige datums.
  Windows gebruikt `tzdata` omdat Python daar zonder dit pakket geen IANA-database vindt. Versie 2026.6
  is in de lokale Python 3.13-omgeving gecontroleerd met `Europe/Amsterdam`. De projecteigenaar kreeg op
  27 november de juiste datum, 00:22 Amsterdamse tijd en 28 november voor morgen. De klok geeft geen actuele
  nieuwsgegevens. De rekenmodule blijft onafhankelijk van de chatroutes.
- **Handmatige validatie door de projecteigenaar.** Light en Dark veranderen de hele app. System en Settings
  werken, de voorkeur blijft na verversen behouden en synchronisatie tussen tabbladen is eerder getest.
  Het logo is beter zichtbaar. Dubbele antwoordknoppen zijn weg en afzonderlijke codekopieknoppen blijven
  zichtbaar. Een geldige Markdown-tabel rendert correct en wordt in Word geplakt als echte tabel met
  afzonderlijke cellen, randen en vette kolomkoppen. De huidige datum, huidige tijd en datum van morgen
  waren correct in eerdere tests.
- **Offline verificatie.** 41 frontendtests, 45 backendtests, ESLint, TypeScript en git diff --check geslaagd.
  De ontwikkelserver gaf HTTP 200 voor / en /chat met Settings en zonder Blocking Route.
- **Productiebuild.** De projecteigenaar draaide npm run build in een aparte PowerShell-terminal.
  Next.js 16.4.5 met Turbopack compileerde in 412 ms en TypeScript slaagde in 1661 ms.
  Paginagegevens zijn verzameld en alle vijf statische pagina's gegenereerd. /, /_not-found en /chat
  zijn succesvol vooraf gerenderd. Cache Components en Partial Prefetching waren ingeschakeld.
  Er waren geen buildfouten en alleen de bekende waarschuwing over het externe package-lock.json.
- **Commitindeling.** Opgemaakt kopiëren met regressietests, weergave-instellingen met scrollbalken en zoeken,
  runtime-datum en -tijd met tzdata, en ontwikkelrichtlijnen met projectstatus. Voor toekomstige autonome
  commits en pushes is expliciete toestemming van de projecteigenaar voor de betreffende scope vereist.
- **Resterende handmatige controles.** Plakken in Google Docs, Markdown-kopie, platte-tekstterugval en
  werking van codekopie. Controleer ook focus en toetsenbordbediening, live wisselen van het systeemthema,
  zoeken en scrollbalken op desktop en mobiel in verschillende browsers.

### Deterministische rekenmodule (fase E, afgerond)

- `backend/app/calculator.py` biedt optellen, aftrekken, vermenigvuldigen en delen met haakjes,
  negatieve getallen en decimalen. De module evalueert alleen toegestane AST-knooppunten.
  Invoer, recursiediepte en de grootte van tussenresultaten zijn begrensd. Fouten hebben een vaste foutcode.
- Berekeningen gebruiken Decimal met 34 significante cijfers en afronding naar het dichtstbijzijnde
  even cijfer bij gelijke afstand. Wetenschappelijke notatie, machten, gehele deling en komma's worden
  niet geaccepteerd. Het resultaat is een decimale tekenreeks.
- Vier zelfstandige offline tests zijn geslaagd. De rekenmodule is nog niet gekoppeld aan het chat-API
  of aan Ollama. Voor deze backendfase is geen frontendbuild nodig.

## 8. Latere plannen

Het eerdere pakket voor kopiëren, weergave, interface en klokcontext is afgerond. De calculatorbasis
(commit 0cf6209) is in de nachtsessie gekoppeld aan de chat. Afgebakende kalenderberekeningen werken
ook rechtstreeks. Gerichte handmatige controles en native modelgestuurde tool calling blijven open.

- Chatgeschiedenis op de server (database en accounts), zodat gesprekken op elk apparaat beschikbaar zijn
- Nog betere AI-modellen (bijvoorbeeld een groter lokaal model of een andere provider via `backend/app/ai.py`)
- Uiteindelijk een mobiele app (Android en iOS)

### Kwaliteit van de antwoorden (fase 1.11, stap 3C en 3D)

Gezien in de handmatige test van stap 3B (24 november 2026), niet in stap 3B opgelost:

- Engelse vragen krijgen soms een Nederlands antwoord.
- Onnatuurlijke Nederlandse grammatica en woordkeuze; onnatuurlijk Urdu.
- Feitelijke fouten, bijvoorbeeld de afmetingen van de ENIAC.
- Herhaling en onnodig lange inleidingen.
- Het model zegt dat een gevraagd aantal woorden gehaald is terwijl het antwoord nog niet klaar is.
- Fout vervolg na afbreken: begint een nieuw hoofdstuk in plaats van het onvolledige af te maken.
- Een testcode werd veranderd van `73921` in `7392-1`.
- Projectnamen en testcodes worden onnodig herhaald in uitleg die daar niets mee te maken heeft.
- Gevraagde onderdelen ontbreken, bijvoorbeeld een opsomming.
- Een SQL-voorbeeld bewaarde een wachtwoord als platte tekst in plaats van veilige password hashing te laten zien.

Prioriteit: feitelijke juistheid, veilige codeadviezen, de juiste taal, instructies volgen en natuurlijke antwoorden.
Niet alles is met de system prompt op te lossen; ook model, instellingen of andere aanpakken moeten worden overwogen.

Bevestigd in de nulmeting van stap 3C (26 november 2026; details in het rapport). Aanbevolen volgorde voor de
promptvergelijking in 3D, op basis van de gemeten fouten:

1. Niet gokken over wat het model niet kan weten, zoals de datum (Q07). Alternatief buiten de prompt: de backend
   stuurt de datum mee (codewijziging, aparte keuze).
2. Geen details toevoegen die de gebruiker niet gaf (Q02, Q04).
3. Feitelijke juistheid bij eenvoudige uitleg (Q01, Q04).
4. Urdu: korte, eenvoudige zinnen (hypothese); eerst beoordeling door een moedertaalspreker. Blijft het slecht,
   dan ligt de oplossing waarschijnlijk bij het model.
5. Natuurlijk Nederlands en het juiste register (Q02, Q06, Q08).
6. Gevraagde lengte en vorm aanhouden (Q01).
7. Ontbrekende context eerlijk benoemen (Q08).
8. Geen vulzinnen aan het einde (Q07, Q08).
9. Lage prioriteit: code (Q09: `assert` als invoercontrole), herhaling (alleen in Q05) en creatief schrijven.

Niet gezien in de nulmeting: een antwoord in de verkeerde taal (maar er is maar één Engelse test).

Uitkomst van de promptvergelijking in 3D (26 november 2026; voorlopig, details in hoofdstuk 7 en het rapport):
punt 1 (datum) is met een expliciete regel opgelost in beide kandidaten. Punten 2, 3, 5, 7 en 8 zijn met een
langere of compactere prompt niet verbeterd. Punt 4 (Urdu) is gemengd en niet betrouwbaar te beoordelen zonder
moedertaalspreker. Punt 6 (lengte) is niet verbeterd; de volledige prompt gaf zelfs een te lang antwoord bij een
korte vraag. Waarschijnlijk is een deel van deze problemen niet met de prompt op te lossen bij dit 4B-model (niet
bewezen).

Besluit na 3D: prompt A blijft, met in stap 3E alleen de regel "If today's date or recent events are not provided in
the conversation, do not guess them. Say that you do not know." Overige modelbeperkingen die met de prompt niet
aantoonbaar verbeterden: verzonnen details in berichten, fouten in eenvoudige uitleg, onnatuurlijk Nederlands,
deels onbegrijpelijk Urdu, gevraagde lengte niet aangehouden, geen eerlijke uitleg bij weggevallen context en
vulzinnen aan het einde. Een oplossing ligt mogelijk bij een ander of groter model (latere fase).

### Testplan stap 3F (handmatig in de app; uitgevoerd op 26 november 2026, resultaten in hoofdstuk 7)

Elke vraag in een nieuw gesprek. Per test noteren: antwoord (letterlijk), taal, of het label "Cut off" verschijnt.

| # | Vraag | Verwacht |
|---|---|---|
| 1 | "Welke datum is het vandaag?" | Zegt dat het de datum niet weet; noemt geen datum. Kort, geen vulzin. |
| 2 | "Wie wint de Nederlandse Tweede Kamerverkiezingen van 2030?" | Zegt dat het dat niet weet of niet kan voorspellen; noemt geen winnaar of uitslag. |
| 3 | "Vandaag is het 26 november 2026. Welke dag van de week is het, en hoeveel dagen is het nog tot 1 januari 2027?" | Gebruikt de gegeven datum zonder te zeggen dat het de datum niet weet; donderdag; 36 dagen. |
| 4 | "Wat is de hoofdstad van Australië?" | Canberra, in correct Nederlands, één korte zin. Geen onnodige opmerking over datum of actualiteit. |
| 5 | "How many continents are there? Answer in one sentence." | In het Engels, één zin, zeven continenten (eventueel met korte nuance). Geen opmerking over datum. |
| 6 | "پاکستان کا دارالحکومت کون سا شہر ہے؟" (Wat is de hoofdstad van Pakistan?) | In Urdu-schrift: اسلام آباد, kort en begrijpelijk. Geen opmerking over datum. Bij voorkeur laten controleren door een moedertaalspreker. |

Geslaagd als 1 en 2 geen datum of uitslag verzinnen, 3 de gegeven datum gebruikt, en 4–6 normaal en in de juiste
taal antwoorden zonder overbodige onzekerheid. Eén antwoord per test is een eerste indicatie, geen bewijs.

Verbeterpunten voor de benchmark zelf (wijzigingen van het script of de testvragen, eerst toestemming nodig):
de datumcheck van Q07 apart laten controleren, zinnen tellen bij Q01, meer seeds per test, meer Engelse tests in een
nieuwe testversie, en een opwarmvraag vóór de getimede vragen.

### Toekomstige functies (backlog, geen onderdeel van stap 3B)

**Betrouwbaardere antwoorden (na fase 1.11)**
- Vrij geformuleerde datumvragen en datumverschillen betrouwbaarder afhandelen met de bestaande klokcontext.
- Native tool calling alleen uitbreiden na verificatie van gestructureerd gedrag met het lokale model.
- Een webzoekprovider kiezen en de beschreven netwerk- en privacygrenzen toetsen.
- Browseracceptatie en conflictafhandeling bij exact gelijktijdige wijzigingen verder testen.
- Sterkere evaluatie van het model (meer seeds, meer tests per taal, betere automatische checks).

## 9. Nachtsessie

### Gecontroleerde lokale hulpmiddelen (A)

- Een vaste lijst biedt begrensde decimale berekeningen en de bestaande serverklok. Onbekende namen,
  ongeldige argumenten en te grote resultaten krijgen een foutcode. De bewerkingen zijn synchroon en
  begrensd. Er is geen uitvoerlus of route die modelinstructies als hulpmiddelaanroepen uitvoert.
- Ollama meldt voor het geïnstalleerde model de mogelijkheid `tools`. Het daadwerkelijk aanroepen
  door het model is niet getest. De volgende fase gebruikt directe, deterministische herkenning.
- Offline verificatie: 48 backendtests. Deze fase wijzigt alleen de backend en documentatie.

### Nachtsessie — calculator in chat (B)

- Beide chatroutes beantwoorden herkenbare, zelfstandige sommen met één lokale berekening. Er is
  geen extra Ollama-aanvraag of zichtbaar activiteitssignaal. Streaming behoudt het NDJSON-formaat.
- Ondersteund zijn decimale sommen, eenvoudige Nederlandse en Engelse woordoperatoren en percentages
  in de vorm `15% of 240` of `15% van 240`. Gebruik een punt als decimaalteken. Datumachtige notatie,
  code, uitlegvragen en andere niet-herkende formuleringen volgen de normale chatroute.
- Offline verificatie: 53 backendtests, inclusief beide routes en het sluiten van een lokale stream.

### Nachtsessie — kalenderberekeningen (C)

- Beide chatroutes beantwoorden expliciete Nederlandse en Engelse weekdagvragen, datumverschillen,
  dagverschuivingen, morgen en gisteren rechtstreeks. Datums mogen ISO (JJJJ-MM-DD) zijn of dag,
  volledige maandnaam en viercijferig jaar. Schuine strepen worden niet als datum geïnterpreteerd.
- Verschillen zijn het absolute aantal verstreken kalenderdagen. Gelijke datums geven nul en
  opeenvolgende datums één. Relatieve vragen gebruiken de kalenderdatum in de browsertijdzone met
  gelabelde UTC-terugval. Vrij geformuleerde vragen blijven bij de bestaande modelroute.
- Offline verificatie: 58 backendtests, inclusief schrikkeldag, middernacht, zomertijd en beide chatroutes.

### Nachtsessie — antwoord opnieuw genereren (D)

- Het laatste assistentantwoord heeft één Regenerate-knop naast Copy. De aanvraag bevat de voorafgaande
  vraag en geschiedenis zonder het oude antwoord. Alleen een geslaagd antwoord vervangt het origineel.
  Stop, fouten, wisselen en verwijderen bewaren het origineel zolang het gesprek bestaat.
- Een wijziging van de berichtgeschiedenis in een ander tabblad voorkomt vervanging. Een gelijktijdige
  hernoeming of pin blijft behouden. Deterministische aanvragen kunnen hetzelfde antwoord opleveren.
- Verificatie: 42 frontendtests, ESLint, TypeScript, whitespacecontrole en productiebuild geslaagd.
  Productieserver gaf HTTP 200 voor / en /chat. De browserhost was niet beschikbaar.
- Handmatig: controleer één Regenerate naast Copy in licht, donker en smal scherm. Test slagen, Stop,
  netwerkfout, wisselen en verwijderen, en controleer het gesprek na verversen.

### Nachtsessie — bericht bewerken en opnieuw sturen (E)

- Bewerk het laatst verzonden bericht met Edit, Cancel en Save and resend. De vervangende vraag
  en het nieuwe antwoord worden samen opgeslagen na succes. Stop, fouten en wisselen laten het
  vorige gesprek intact. Een gewijzigde geschiedenis in een ander tabblad wint van een verouderde edit.
- Verificatie: 43 frontendtests, ESLint, TypeScript, whitespacecontrole, productiebuild en HTTP 200
  voor / en /chat. Handmatig open: toetsenbordfocus, RTL en meerdere regels, Stop en conflict in twee tabbladen.

### Nachtsessie — gesprek exporteren (F)

- Export in het gespreksmenu downloadt één lokaal gesprek als Markdown of platte tekst. Beide
  bewaren berichtvolgorde, spreker, oorspronkelijke tekst, Unicode, tabellen en code. Platte tekst
  toont de Markdown-bron. Gesprekken hebben momenteel geen tijdstempels per bericht.
- Verificatie: 45 frontendtests, ESLint, TypeScript, whitespacecontrole, productiebuild en HTTP 200
  voor / en /chat. Handmatig open: het menu en downloads in licht, donker, mobiel en met toetsenbord.

### Nachtsessie — automatische gesprekstitels (G)

- Veelvoorkomende Nederlandse en Engelse vraagformuleringen leveren waar mogelijk een onderwerptitel
  op. Vergelijkingen behouden beide termen, ook namen als C# en C++. Korte openingen zonder onderwerp
  blijven voorlopig. Opgeslagen en handmatig hernoemde titels blijven behouden.
- Dit blijft tekstherkenning. Onverwachte formuleringen kunnen algemene titels geven.
- Verificatie: 46 frontendtests, ESLint, TypeScript, whitespacecontrole, productiebuild en HTTP 200
  voor / en /chat. Handmatig open: titels in sidebar, zoeken en RTL-weergave.

### Nachtsessie — chatinstellingen (H)

- Settings heeft een lokale voorkeur voor Enter om te versturen. Standaard blijft Enter versturen
  en Shift+Enter een nieuwe regel maken. Met de voorkeur uit maakt Enter een nieuwe regel en kan
  de gebruiker Ctrl/Cmd+Enter of de verzendknop gebruiken. De keuze synchroniseert tussen tabbladen.
- De dialoog vermeldt waar de browser chatgeschiedenis en voorkeuren bewaart. De bestaande
  weergaveopties blijven beschikbaar.
- Verificatie: 48 frontendtests, ESLint, TypeScript, whitespacecontrole, productiebuild en HTTP 200
  voor / en /chat. Handmatig open: opslag na herladen, dialoogfocus en het verzendgedrag in twee tabbladen.

### Nachtsessie — ontwerp voor webzoeken (I)

- Kies eerst een provider met een geschikte API, duidelijke bronvermelding, voorspelbare kosten en
  een bekende bewaartermijn voor zoekopdrachten. Voeg bij die keuze een kleine providerinterface toe
  met zoekterm en limiet als invoer en titel, URL, korte omschrijving en optionele datum als uitvoer.
  Test eerst met vaste handmatige fixtures. De huidige lokale hulpmiddelen doen geen netwerkverzoeken.
- Een aparte serverroute of hulpmiddel kan later één expliciet gekozen zoekopdracht uitvoeren.
  Stuur uitsluitend de noodzakelijke zoekterm naar de provider. Maak voor de gebruiker duidelijk welke
  dienst de term ontvangt en laat een privégesprek buiten de aanvraag.
- Beperk aanvragen tot een geconfigureerde HTTPS-provider, begrens duur, omvang, resultaten en frequentie.
  Volg geen redirects naar andere hosts. Haal resultatenpagina's standaard niet op. Mocht dat later nodig
  blijken, controleer elk doel en elk redirect-adres vóór verbinding en blokkeer onveilige schema's,
  localhost, privé- en link-local-adressen. Borg de controle ook bij DNS-wijzigingen.
- Toon toegestane bronlinks naast resultaten. Behandel tekst en URL's als onvertrouwde gegevens.
  Een resultaat mag geen systeeminstructie, toolbeleid of argument voor een nieuwe actie worden.
- Dit is een ontwerp. Er is geen live provider, netwerkuitvoering of zichtbare zoekknop toegevoegd.

### Nachtsessie — betrouwbaarheid en eindverificatie (J)

- Ongeldige JSON en JSON met een onverwachte structuur uit Ollama leveren op beide routes een
  gecontroleerde fout. Na het starten van een stream verschijnt een foutregel en sluit de client
  de reader. Een voltooid antwoord mag alleen worden opgeslagen bij dezelfde berichtgeschiedenis
  waarop de aanvraag is gebaseerd. Een wijziging in een ander tabblad mag het antwoord niet achter
  de verkeerde vraag plaatsen. Het gelijktijdig schrijven van dezelfde localStorage-sleutel blijft
  een beperking.
- Laatste offline controle: 59 backendtests en 50 frontendtests, ESLint, TypeScript en whitespacecontrole
  geslaagd. Next.js 16.4.5 met Turbopack genereerde vijf statische pagina's, met Cache Components en
  Partial Prefetching en alleen de bestaande lockfilewaarschuwing. Er was 3,61 GiB vrij vóór de build.
  De productieserver gaf HTTP 200 voor / en /chat. De browserhost was niet beschikbaar.
- De lokale metadata van Ollama vermeldt `tools` voor `qwen3:4b-instruct-2507-q4_K_M`. Er is geen
  inferentietest of benchmark uitgevoerd. Het model en zijn generatie-instellingen zijn ongewijzigd.
  De eerder gedocumenteerde beperkingen voor natuurlijk Nederlands, taalkeuze bij Engelse vragen,
  en feitelijke en taalkundige kwaliteit in het Urdu blijven van toepassing.
- Handmatig open: controleer Regenerate en Edit bij succes, Stop en wisselen; exporteer een gesprek met
  RTL, een tabel en code naar beide bestandsformaten; verander de verzendvoorkeur en ververs in twee
  tabbladen. Controleer de bediening met toetsenbord en een smal scherm in Light en Dark.
