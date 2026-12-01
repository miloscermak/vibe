# Pristav — pošli odkaz na své místo, druhý dojde pěšky za tebou

Mobilní webová aplikace o dvou stránkách. Na první si člověk určí, kde je (poloha z telefonu, hledání adresy nebo klepnutí do mapy), a pošle odkaz. Kdo odkaz otevře, uvidí pěší trasu ze své polohy na to místo, s textovými instrukcemi v češtině. Typické použití: sejít se v cizím městě.

## Stack
- Vanilla HTML + CSS + JavaScript (žádný framework, žádný build krok)
- [Leaflet 1.9.4](https://leafletjs.com/) pro mapu (CDN, s SRI hashi)
- CARTO Dark Matter dlaždice jako podklad (od 2026 vyžadují API klíč, viz `CARTO_KEY` v `common.js`)
- OSRM pěší routing přes veřejný server `routing.openstreetmap.de/routed-foot`
- Nominatim (`nominatim.openstreetmap.org`) pro hledání adres
- Hosting: Netlify (statický deploy ze složky)

## Struktura souborů
- `index.html` + `share.js` — stránka „Kde jsem“: poloha, hledání, posuvný špendlík, sdílení odkazu
- `cesta.html` + `route.js` — navigace k cíli z odkazu, přepočet trasy, záložní odkazy do Google/Apple Map
- `common.js` — společné pro obě stránky: CARTO klíč, `createMap()`, ikony, `setStatus()`, formát odkazu (`buildRouteLink`, `parseRouteLink`)
- `style.css` — mobile-first, tmavé téma, sdílené styly obou stránek
- `netlify.toml` — publish dir + bezpečnostní hlavičky vč. `Permissions-Policy: geolocation=(self)`

## Formát odkazu
`cesta.html#lat,lon,název` — souřadnice na 5 desetinných míst (cca 1 m), název je nepovinný a zakódovaný přes `encodeURIComponent`. Příklad, knihovna Čermáka a Staňka:

```
cesta.html#50.10708,14.45616,Knihovna%20%C4%8Cerm%C3%A1ka%20a%20Sta%C5%88ka
```

## Klíčová rozhodnutí
- **Celé místo je v odkazu, žádný server ani databáze** — appka zůstává statická. Data jsou za `#`, takže se poloha neposílá na server a nezůstane v jeho záznamech
- **Odkaz je snímek, ne živá poloha** — když se odesílatel přesune, pošle nový. Živé sledování by chtělo backend
- **Název místa z odkazu vždy přes `textContent`** (i v popupu markeru) — je to vstup od kohokoli, kdo odkaz vyrobí
- **Vlastní routing místo Google Maps redirectu** — trasa i instrukce přímo v UI; Google/Apple Mapy jen jako záloha
- **Veřejný OSRM server bez API klíče** — má rate limit; tlačítko 🔄 umí trasu načíst znovu. Pro větší provoz zvážit OpenRouteService nebo vlastní instanci
- **Nominatim jen po odeslání formuláře** — pravidla služby zakazují hledání při psaní a povolují max. 1 dotaz za sekundu. Když je mapa přiblížená (zoom ≥ 10), hledá se nejdřív v okolí cca 20 km, pak všude
- **CARTO klíč přímo v `common.js`** — bez build kroku ho nejde schovat a u dlaždic je to běžné, klíč je v prohlížeči vidět tak jako tak. Zdarma na carto.com/basemaps/apikey (bez účtu, přijde e-mailem). Nekomerční použití zdarma do 5M dlaždic měsíčně. Atribuce „© OpenStreetMap contributors, © CARTO“ je povinná
- **Tykání** v celém UI — odkaz posílá člověk člověku
- **`watchPosition` jen pro update markeru**, spouští se až po prvním určení polohy; trasa se přepočítá jen tlačítkem — šetří API volání

## Lokální spuštění
Geolokace v prohlížeči vyžaduje HTTPS (nebo `localhost`). Otevřít `index.html` přes `file://` selže. Pro lokální test:
```bash
python3 -m http.server 8000
# pak http://localhost:8000 (stránka Kde jsem) nebo http://localhost:8000/cesta.html#…
```

## Deploy
Automaticky z `main` přes Netlify (publish dir = root). Žádný build.

## Známé limity
- OSRM demo server občas vrací 429 (rate limit) — pomůže 🔄 nebo záložní odkaz do Google/Apple Map
- Trasa se nepřepočítává automaticky, když uživatel odbočí jinam (jen tlačítkem 🔄)
- Ve dvojjazyčných městech (Brusel) jsou názvy ulic dlouhé („Rue de la Madeleine - Magdalenasteenweg“)
- Netlify publikuje celý repozitář včetně tohoto souboru
- Žádná hlasová navigace
