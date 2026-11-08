# A.I. FARID — Projectstatus

_Laatst bijgewerkt: 8 november 2026 (fase 1.10 afgerond)_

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
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── page.tsx         Homepage
│   │   ├── layout.tsx       Basislayout, lettertypen (Geist, Geist Mono), metadata
│   │   ├── globals.css      Kleuren (light/dark), animaties, rasterpatroon, Markdown- en codestijl
│   │   ├── favicon.ico      Witte F op zwart vierkant
│   │   └── chat/
│   │       ├── page.tsx     Chatpagina: actief gesprek, versturen, loading, foutmeldingen
│   │       ├── composer.tsx Invoerveld en verzendknop
│   │       ├── sidebar.tsx  Sidebar: New Chat, gesprekkenlijst, hernoemen, verwijderen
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
- `POST /chat` met `{"messages": [{"role": "user", "content": "..."}, ...]}` → `{"reply": "..."}` van Ollama.
  - Gesprekscontext: de berichten van het huidige gesprek gaan mee naar Ollama, zodat vervolgvragen werken.
  - Validatie (anders `422`): minstens één bericht; alleen de rollen `user` en `assistant`; elk bericht wordt
    getrimd en moet minstens 1 teken lang zijn, met een maximum per rol: 4000 tekens voor `user`, 16 000 voor
    `assistant`; het laatste bericht moet van de `user` zijn.
  - Alleen de laatste 20 berichten worden gebruikt; oudere berichten vallen weg (geen fout).
  - De system prompt wordt altijd door de backend vooraan toegevoegd en kan niet door de client worden meegestuurd.
  - System prompt: behulpzaam, correct, de taal van de gebruiker (standaard Nederlands), beknopt.
  - Duidelijke fouten: Ollama niet bereikbaar (`503`), model niet geïnstalleerd (`503`, met `ollama pull`-tip),
    timeout (`504`), foute of lege reactie (`502`).
  - Timeout: 5 s om verbinding te maken, 120 s voor het antwoord.
- `POST /chat/stream`: zelfde verzoek en validatie als `/chat`, maar het antwoord komt direct uit Ollama in stukjes
  binnen als NDJSON (`application/x-ndjson`, UTF-8), één JSON-object per regel:
  `{"text": "..."}` voor elk stukje, daarna `{"done": true}` als het antwoord compleet is,
  of `{"error": "..."}` als het halverwege misgaat.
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
  - De sidebar toont alle gesprekken, het laatst gebruikte bovenaan. Klikken opent een gesprek met zijn eigen context.
  - Het open gesprek wordt onthouden (sleutel `ai-farid:active`): na verversen opent hetzelfde gesprek. Na New Chat
    blijft het welkomstscherm staan, ook na verversen. Bestaat het onthouden gesprek niet meer, dan verschijnt het
    welkomstscherm. Elk tabblad slaat het gesprek op dat het opent; verversen opent het gesprek dat als laatste in een
    tabblad geopend is. Andere open tabbladen wisselen niet mee.
  - New Chat opent een leeg scherm; het gesprek wordt pas bij het eerste bericht aangemaakt (geen lege gesprekken).
  - Titel: automatisch uit het eerste gebruikersbericht (maximaal ongeveer 40 tekens, afgekapt op een woord).
  - Hernoemen in de lijst zelf (Enter slaat op, Escape annuleert). Verwijderen via een eigen bevestigingsdialoog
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
  - Onder elk antwoord een kopieerknop die de originele Markdown-tekst kopieert.
  - Lange codeblokken en brede tabellen scrollen horizontaal; de pagina wordt op mobiel niet breder.
  - Veilig: HTML in antwoorden wordt niet uitgevoerd (`skipHtml`), onveilige links (`javascript:`, `data:` enz.)
    worden gewone tekst, afbeeldingen worden niet geladen. Links openen in een nieuw tabblad
    (`rel="noopener noreferrer"`).
- De Next.js-ontwikkelindicator staat uit (`devIndicators: false` in `next.config.ts`).
- Light mode en dark mode (volgen de systeeminstelling), responsive voor desktop, tablet en mobiel.

## 5. Lokaal starten

**Ollama** draait normaal automatisch op de achtergrond. Controleren:

```powershell
ollama list
```

**Backend** (terminal 1):

```powershell
cd C:\Users\aisha\Documents\AI-FARID\backend
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt   # alleen nodig na wijzigingen in requirements.txt
uvicorn app.main:app --reload
```

API-documentatie: http://127.0.0.1:8000/docs

**Frontend** (terminal 2):

```powershell
cd C:\Users\aisha\Documents\AI-FARID\frontend
npm run dev
```

Website: http://localhost:3000. De chat staat op http://localhost:3000/chat.

**Optionele instellingen** (in de backend-terminal, vóór `uvicorn`):

```powershell
$env:OLLAMA_MODEL = "qwen2.5:3b"               # standaard: qwen3:4b-instruct-2507-q4_K_M
$env:OLLAMA_URL = "http://127.0.0.1:11434"     # standaard
$env:CORS_ORIGINS = "http://localhost:3000"    # kommagescheiden lijst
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
- De backend stuurt geen eigen modelinstellingen mee; Ollama gebruikt de standaardwaarden van het model
  (temperature 0.7, top_p 0.8, top_k 20).
- **Beperkte gesprekscontext.** Alleen de laatste 20 berichten gaan mee. Bij heel lange berichten kan het
  contextvenster van het model vol raken; Ollama kapt dan het oudste deel af.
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

De volgende fase is nog niet gekozen.

### Benchmark fase 1.9

Getest op een GTX 1650 Ti (4 GB VRAM) met 16 GB RAM, met de system prompt van de backend
(temperature 0.3, seed 42, num_ctx 4096). De benchmarkbestanden staan buiten het project in
`C:\Users\aisha\Documents\AI-FARID-benchmark`.

| Model | Snelheid | Tijd per antwoord | Geheugen | Resultaat |
|---|---|---|---|---|
| `qwen2.5:3b` | ~55 tok/s | 2–8 s | 2,2 GB, 100% GPU | Snel, maar veel Nederlandse taalfouten en een foute oplossing bij de codevraag |
| `qwen3:4b` (Thinking) | ~11–15 tok/s | 1–5 min | 3,5 GB, deels CPU | Te traag: denkt bij elke vraag 750–3500 tokens na; benchmark gestopt |
| `qwen3:4b-instruct-2507-q4_K_M` | ~20 tok/s | 4–27 s | 3,5 GB, deels CPU | Natuurlijker Nederlands, betere uitleg, correcte codeoplossing |

Kwaliteitstest: drie vragen (Nederlands, Engels, code) en vier extra Nederlandse vragen (spreektaal, formele e-mail,
technische uitleg, meerdere instructies). In een blinde vergelijking met `qwen2.5:3b` won Qwen3 4B Instruct op
spreektaal, e-mail, technische uitleg, Engels en code. Alleen bij de vraag met meerdere instructies volgde
`qwen2.5:3b` de regels beter.

## 8. Latere plannen

- Chatgeschiedenis op de server (database en accounts), zodat gesprekken op elk apparaat beschikbaar zijn
- Nog betere AI-modellen (bijvoorbeeld een groter lokaal model of een andere provider via `backend/app/ai.py`)
- Uiteindelijk een mobiele app (Android en iOS)
