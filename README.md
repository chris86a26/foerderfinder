# Deutschland-Förderfinder MVP

Schlanke Web-App, die KMU hilft, passende Förderprogramme zu finden und eine Antragsskizze zu generieren.

**Disclaimer:** Demo-Prototyp, keine Rechts- oder Förderberatung. Ergebnisse sind automatisch generiert und ersetzen keine professionelle Beratung.

## Setup

```bash
npm install
npm run dev
# → http://localhost:3000
```

Tests:

```bash
npm test
```

## Datenquellen

| Quelle | Typ | Beschreibung |
|--------|-----|-------------|
| `server/data/static_catalog.json` | Statisch | 14 kuratierte Förderprogramme (ZIM, EXIST, KfW etc.) |
| GovData CKAN API | Live | Bundesweiter Open-Data-Metadaten-Index |
| Transparenzportal Hamburg | Live | Föderales CKAN-Portal (Smoke-Test-Connector) |

Kein Scraping – ausschließlich strukturierte API-Abfragen (CKAN `package_search`).

## API

### `GET /api/health`
Health-Check.

### `POST /api/search`
Suche nach Förderprogrammen.

```json
{
  "orgType": "kmu",
  "geography": "bundesland",
  "state": "Bayern",
  "domain": "IT & Digital",
  "keywords": ["digitalisierung", "ki"],
  "budget": 200000,
  "durationMonths": 24,
  "trl": 5
}
```

Antwort: `{ opportunities: [...], debug: {...} }`

### `POST /api/draft`
Antragsskizze generieren.

```json
{
  "opportunityId": "static-zim",
  "userProjectData": {
    "projectTitle": "KI-basierte Qualitätskontrolle",
    "orgName": "Muster GmbH",
    "orgType": "KMU",
    "budget": 200000,
    "durationMonths": 24,
    "teamSize": 4,
    "goals": ["Prototyp entwickeln", "Pilottest durchführen"]
  }
}
```

### `GET /api/datasets`
Statischen Katalog auflisten.

### `GET /api/datasets/:id`
Einzelnes Programm abrufen.

## Sicherheitsentscheidungen

1. **Kein Scraping** – nur CKAN JSON-APIs und statische Daten.
2. **SSRF-Schutz** – Host-Allowlist in `server/config/sources.json`. Nur Hosts auf der Liste werden kontaktiert.
3. **Rate Limiting** – 30 Requests/Minute pro IP auf `/api/*`.
4. **Request Size Limits** – JSON Body max 50 KB, Resource-Downloads max 5 MB.
5. **XSS-Prävention** – Frontend escaped alle Texte via `textContent`; Markdown-Skizze wird als Plaintext in `<textarea>` / `<pre>` angezeigt, nicht als HTML gerendert.
6. **Security Headers** – CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy.
7. **Caching** – Externe API-Antworten werden 24h in `/cache` zwischengespeichert (konfigurierbar in `sources.json`).
8. **Resource-Download-Limits** – Max 3 Resources pro Suche, max 5 MB pro Datei, nur CSV/JSON.

## Konfiguration

### `server/config/sources.json`
- `allowedHosts`: Whitelist für externe Fetches
- `ckanEndpoints`: CKAN-API-Endpunkte
- `resourceDownload`: Limits für Resource-Downloads
- `cache.ttlMs`: Cache-TTL (Standard: 24h)
- `rateLimit`: Rate-Limit-Konfiguration

### `server/config/keywords.json`
- Förderbezogene Suchbegriffe
- Domain-Keyword-Mapping
- Organisationstyp-Labels

## Scoring

Deterministisch und erklärbar, 0–100 Punkte:

| Kriterium | Max Punkte |
|-----------|-----------|
| Organisationstyp | 25 |
| Geografie/Bundesland | 20 |
| Keyword-Überlappung | 25 |
| Budget-Passung | 15 |
| Laufzeit-Passung | 10 |
| TRL-Passung | 5 |

Jede Komponente liefert eine textuelle Begründung.

## Projektstruktur

```
foerderfinder/
├── server/
│   ├── index.js              # Express bootstrap
│   ├── routes/
│   │   ├── search.js         # POST /api/search
│   │   ├── datasets.js       # GET /api/datasets
│   │   └── draft.js          # POST /api/draft
│   ├── services/
│   │   ├── cache.js          # File-Cache + TTL
│   │   ├── ckanClient.js     # HTTP + Allowlist + Timeouts
│   │   ├── govdataSearch.js  # GovData CKAN wrapper
│   │   ├── portalSearch.js   # Generischer Portal-Connector
│   │   ├── resourceFetcher.js# CSV/JSON Resource loader
│   │   ├── normalizer.js     # → FundingOpportunity Schema
│   │   └── scoring.js        # Deterministisches Scoring
│   ├── config/
│   │   ├── sources.json      # Allowlist + Endpoints
│   │   └── keywords.json     # Taxonomie
│   └── data/
│       └── static_catalog.json
├── client/
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── test/
│   ├── scoring.test.js
│   └── allowlist.test.js
├── cache/                     # Auto-generiert
└── README.md
```
