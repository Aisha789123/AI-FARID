# A.I. FARID — Projectstatus

_Laatst bijgewerkt: 4 november 2026 (fase 1.6, nog niet gecommit; laatste commit `2d60d51`)_

## 1. Wat is A.I. FARID?

A.I. FARID is een eigen AI-assistent. Het doel is één platform voor de website, Android en iOS, dat
behulpzame, correcte en beknopte antwoorden geeft in het Nederlands of in de taal van de gebruiker.

We bouwen stap voor stap, met eenvoudige, professionele en uitbreidbare code.

## 2. Technologieën

| Onderdeel | Technologie |
|---|---|
| Frontend | Next.js 16.4.5 (App Router), React 19.3, TypeScript 5, Tailwind CSS 4 |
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
│   │   ├── layout.tsx       Basislayout, lettertype (Geist), metadata
│   │   ├── globals.css      Kleuren (light/dark), animaties, rasterpatroon
│   │   ├── favicon.ico      Witte F op zwart vierkant
│   │   └── chat/
│   │       ├── page.tsx     Chatpagina: berichten, loading, foutmeldingen
│   │       ├── composer.tsx Invoerveld en verzendknop
│   │       └── sidebar.tsx  Sidebar met New Chat
│   ├── components/
│   │   ├── brand.tsx        F-logo + "A.I. FARID" (link naar home)
│   │   ├── mark.tsx         F-symbool als SVG (volgt de tekstkleur)
│   │   ├── arrow.tsx        Pijl-icoon
│   │   └── home/            hero.tsx, demo.tsx, capabilities.tsx, invite.tsx
│   ├── lib/api.ts           sendMessage(): POST naar de backend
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
- De chat stuurt de laatste 20 berichten van het gesprek mee. Foutmeldingen staan los van de berichten en
  worden nooit als antwoord van de assistent meegestuurd. New Chat wist de volledige gesprekscontext.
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
  Het ligt aan de grootte van het model.
- **Beperkte gesprekscontext.** Alleen de laatste 20 berichten gaan mee. Bij heel lange berichten kan het
  contextvenster van het model vol raken; Ollama kapt dan het oudste deel af.
- Als een verzoek mislukt, blijft de vraag in het gesprek staan en gaat die bij de volgende vraag mee.
- **Geen chatgeschiedenis.** Gesprekken staan alleen in het geheugen van de browser en zijn weg na
  verversen of New Chat.
- **Geen Markdown-weergave.** Lijsten, vetgedrukte tekst en codeblokken uit het antwoord verschijnen als gewone tekst.
- **Geen streaming.** Het antwoord verschijnt pas als het helemaal klaar is.
- Het eerste verzoek na het starten kan enkele seconden duren, omdat Ollama het model dan nog laadt.
- Teksten op de website zijn nog Engels. "No account needed" klopt nu, maar moet worden aangepast zodra er accounts komen.

## 7. Fase 1.6 — gesprekscontext (klaar)

A.I. FARID begrijpt eerdere berichten in hetzelfde gesprek. Getest: eerst naam en lievelingskleur vertellen,
daarna "Hoe heet ik en wat is mijn lievelingskleur?" → het model antwoordt correct.

De volgende fase is nog niet gekozen (zie hieronder).

## 8. Latere plannen

- Chatgeschiedenis (gesprekken opslaan en terugzien)
- Markdown en codeblokken in antwoorden
- Betere AI-modellen (bijvoorbeeld een groter lokaal model of een andere provider via `backend/app/ai.py`)
- Uiteindelijk een mobiele app (Android en iOS)
