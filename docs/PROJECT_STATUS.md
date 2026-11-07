# A.I. FARID — Projectstatus

_Laatst bijgewerkt: 7 november 2026 (fase 1.8 afgerond)_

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
| AI | Ollama (lokaal), model `qwen2.5:3b` |

Er is nog geen database, geen authenticatie en geen betaalde AI-API.

## 3. Projectstructuur

```
AI-FARID/
├── backend/
│   ├── app/
│   │   ├── main.py          FastAPI-app: CORS, validatie, GET /health, POST /chat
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
│   │   ├── api.ts           sendMessage(): POST naar de backend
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
    getrimd en moet 1 tot 4000 tekens lang zijn; het laatste bericht moet van de `user` zijn.
  - Alleen de laatste 20 berichten worden gebruikt; oudere berichten vallen weg (geen fout).
  - De system prompt wordt altijd door de backend vooraan toegevoegd en kan niet door de client worden meegestuurd.
  - System prompt: behulpzaam, correct, de taal van de gebruiker (standaard Nederlands), beknopt.
  - Duidelijke fouten: Ollama niet bereikbaar (`503`), model niet geïnstalleerd (`503`, met `ollama pull`-tip),
    timeout (`504`), foute of lege reactie (`502`).
  - Timeout: 5 s om verbinding te maken, 120 s voor het antwoord.
- CORS staat standaard alleen `http://localhost:3000` en `http://127.0.0.1:3000` toe.

**Frontend**
- Homepage met navigatie, hero met interactieve demo (drie voorbeeldvragen met voorbeeldantwoorden),
  bento-grid met Coding, Writing, Learning en Ideas, een afsluitende sectie en een footer.
- Voorbeeldvragen en kaarten openen `/chat?q=...`. De vraag wordt ingevuld, maar niet automatisch verstuurd.
- Chatpagina met sidebar (New Chat), welkomstscherm met suggesties, "Thinking…"-status, foutmeldingen
  in het gesprek en bescherming tegen dubbel versturen. Enter verstuurt, Shift+Enter maakt een nieuwe regel.
- De chat stuurt de laatste 20 berichten van het actieve gesprek mee. Foutmeldingen staan los van de berichten
  en worden nooit opgeslagen of als antwoord van de assistent meegestuurd.
- **Chatgeschiedenis** (localStorage, sleutel `ai-farid:chats`):
  - Gesprekken worden automatisch bewaard en blijven na verversen of opnieuw openen beschikbaar.
  - De sidebar toont alle gesprekken, het laatst gebruikte bovenaan. Klikken opent een gesprek met zijn eigen context.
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
$env:OLLAMA_MODEL = "qwen3:4b"                 # standaard: qwen2.5:3b
$env:OLLAMA_URL = "http://127.0.0.1:11434"     # standaard
$env:CORS_ORIGINS = "http://localhost:3000"    # kommagescheiden lijst
```

## 6. Bekende beperkingen

- **Nederlands van `qwen2.5:3b` is matig.** Het model maakt taalfouten (bijvoorbeeld "je te help",
  "vandaagande") en gebruikt soms Engelse namen ("Paris"). Een extra regel in de system prompt hielp niet.
  Het ligt aan de grootte van het model. De kwaliteit van het model moet later worden verbeterd.
- **Beperkte gesprekscontext.** Alleen de laatste 20 berichten gaan mee. Bij heel lange berichten kan het
  contextvenster van het model vol raken; Ollama kapt dan het oudste deel af.
- Als een verzoek mislukt, blijft de vraag in het gesprek staan en gaat die bij de volgende vraag mee.
- **Chatgeschiedenis alleen in deze browser.** Geen synchronisatie tussen apparaten of browsers; weg na het wissen
  van sitegegevens, en niet bewaard in een privévenster. Niet versleuteld: iedereen met toegang tot het
  browserprofiel kan de gesprekken lezen. Opslag is beperkt tot ongeveer 5 MB.
- Als je tijdens "Thinking…" van gesprek wisselt, gaat dat antwoord verloren; de vraag blijft staan.
- Na verversen opent de chat met een leeg scherm, niet in het laatst geopende gesprek.
- Kopiëren werkt alleen via `localhost` of https. Via een IP-adres op het lokale netwerk (bijvoorbeeld bij testen op
  een telefoon) blokkeert de browser het klembord en toont de knop "Copy failed".
- De Markdown-packages maken `/chat` ongeveer 93 kB (gzip) groter, vooral door highlight.js. De homepage blijft gelijk.
- `npm audit` meldt 8 matige kwetsbaarheden in de development dependencies (ESLint-tooling, `minimatch`),
  alleen bij ontwikkelen. De productiepackages hebben er geen (`npm audit --omit=dev`: 0 kwetsbaarheden).
- **Geen streaming.** Het antwoord verschijnt pas als het helemaal klaar is.
- Het eerste verzoek na het starten kan enkele seconden duren, omdat Ollama het model dan nog laadt.
- Teksten op de website zijn nog Engels. "No account needed" klopt nu, maar moet worden aangepast zodra er accounts komen.

## 7. Afgeronde fasen

- **1.6 — gesprekscontext.** A.I. FARID begrijpt eerdere berichten in hetzelfde gesprek.
- **1.7 — chatgeschiedenis.** Meerdere gesprekken maken, bewaren, hernoemen, verwijderen en opnieuw openen.
- **1.8 — professionele AI-antwoorden.** Markdown, codeblokken met highlighting en kopieerknoppen.
  Getest met lint, build, `npm audit` en een handmatige browsertest.

De volgende fase is nog niet gekozen (zie hieronder).

## 8. Latere plannen

- Chatgeschiedenis op de server (database en accounts), zodat gesprekken op elk apparaat beschikbaar zijn
- Betere AI-modellen (bijvoorbeeld een groter lokaal model of een andere provider via `backend/app/ai.py`)
- Uiteindelijk een mobiele app (Android en iOS)
