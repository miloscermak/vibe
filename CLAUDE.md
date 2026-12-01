# Pristav — navigace do Knihovny Čermáka a Staňka

Mobilní webová aplikace, která uživateli ukáže pěší trasu z jeho aktuální polohy do pevně zadaného cíle (knihovna v Praze, GPS 50.107076, 14.456162).

## Stack
- Vanilla HTML + CSS + JavaScript (žádný framework, žádný build krok)
- [Leaflet 1.9.4](https://leafletjs.com/) pro mapu (CDN)
- CARTO Dark Matter dlaždice jako podklad (od 2026 vyžadují API klíč, viz `CARTO_KEY` v `app.js`)
- OSRM pěší routing přes veřejný server `routing.openstreetmap.de/routed-foot`
- Hosting: Netlify (statický deploy ze složky)

## Struktura souborů
- `index.html` — kostra, panel s instrukcemi nahoře, mapa pod ním
- `style.css` — mobile-first, tmavé téma, safe-area pro iOS notch
- `app.js` — geolokace, fetch OSRM, vykreslení trasy, překlad manévrů do češtiny
- `netlify.toml` — publish dir + bezpečnostní hlavičky vč. `Permissions-Policy: geolocation=(self)`

## Klíčová rozhodnutí
- **Vlastní routing místo Google Maps redirectu** — uživatel zůstává v aplikaci, dostane trasu i textové instrukce přímo v UI
- **Veřejný OSRM server bez API klíče** — pohodlné pro vývoj, ale má rate limit. Pro produkci časem zvážit OpenRouteService (klíč zdarma, štědřejší limity) nebo vlastní instanci
- **CARTO klíč přímo v `app.js`** — bez build kroku ho nejde schovat a u dlaždic je to běžné, klíč je v prohlížeči vidět tak jako tak. Zdarma na carto.com/basemaps/apikey (bez účtu, přijde e-mailem). Nekomerční použití zdarma do 5M dlaždic měsíčně. Atribuce „© OpenStreetMap contributors, © CARTO“ je povinná
- **Cíl je hardcoded** — appka má jediný účel, není to univerzální navigace
- **`watchPosition` jen pro update markeru, ne pro přepočet trasy** — šetří API volání

## Lokální spuštění
Geolokace v prohlížeči vyžaduje HTTPS (nebo `localhost`). Otevřít `index.html` přes `file://` selže. Pro lokální test:
```bash
python3 -m http.server 8000
# pak http://localhost:8000
```

## Deploy
Automaticky z `main` přes Netlify (publish dir = root). Žádný build.

## Známé limity
- OSRM demo server občas vrací 429 (rate limit)
- Bez vyplněného `CARTO_KEY` má mapa místo ulic vodoznak „API KEY REQUIRED“
- Trasa se nepřepočítává, když uživatel odbočí jinam
- Žádná hlasová navigace
