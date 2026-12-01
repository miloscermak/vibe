// Cíl: Knihovna Čermáka a Staňka
const DESTINATION = { lat: 50.107076, lon: 14.456162, name: "Knihovna Čermáka a Staňka" };

// Veřejný OSRM s pěším profilem (provozuje OpenStreetMap.de)
const OSRM_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";

// Klíč k mapovým dlaždicím CARTO (zdarma na carto.com/basemaps/apikey).
// Bez něj CARTO vrací jen dlaždice s vodoznakem „API KEY REQUIRED“.
// Klíč je veřejný z povahy věci – každý ho uvidí ve zdrojáku stránky.
const CARTO_KEY = "cb1_5j1e_1_3d57b83d1e902bf70b1434de";

// Překlad směrů z OSRM (uturn se řeší zvlášť, nehodí se do vět typu „Zahněte …“)
const DIRECTIONS = {
    "left": "vlevo",
    "right": "vpravo",
    "slight left": "mírně vlevo",
    "slight right": "mírně vpravo",
    "sharp left": "ostře vlevo",
    "sharp right": "ostře vpravo",
    "straight": "rovně"
};

// DOM reference
const summaryEl = document.getElementById("summary");
const stepsEl = document.getElementById("steps");
const panelEl = document.getElementById("panel");
const recenterBtn = document.getElementById("recenter");

// Inicializace mapy nad cílem jako fallback, než známe polohu
const map = L.map("map", { zoomControl: false }).setView([DESTINATION.lat, DESTINATION.lon], 14);

// Tmavý mapový podklad (CARTO Dark Matter)
if (!CARTO_KEY) console.warn("Chybí CARTO_KEY – mapa bude mít místo ulic vodoznak.");
L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`, {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    maxZoom: 19
}).addTo(map);

L.control.zoom({ position: "bottomleft" }).addTo(map);

// Vzhled markerů je ve style.css (.dest-marker, .user-marker)
const destIcon = L.divIcon({ className: "dest-marker", iconSize: [20, 20] });
const userIcon = L.divIcon({ className: "user-marker", iconSize: [18, 18] });

L.marker([DESTINATION.lat, DESTINATION.lon], { icon: destIcon })
    .bindPopup(DESTINATION.name)
    .addTo(map);

let userMarker = null;
let routeLine = null;
let watchId = null;

// Text v hlavičce; chybový stav se musí i shodit, jinak by zůstal červený po úspěšném pokusu
function setStatus(text, isError = false) {
    summaryEl.textContent = text;
    document.body.classList.toggle("error", isError);
}

// Vykreslí pozici uživatele
function showUser(lat, lon) {
    if (userMarker) {
        userMarker.setLatLng([lat, lon]);
    } else {
        userMarker = L.marker([lat, lon], { icon: userIcon }).addTo(map);
    }
}

// Překlad OSRM manévrů do češtiny
function translateStep(step) {
    const { type, modifier = "", exit } = step.maneuver;
    const dir = DIRECTIONS[modifier] || "";
    const onStreet = step.name ? ` na ulici ${step.name}` : "";

    if (type === "depart") return `Vyjděte${onStreet}`;
    if (type === "arrive") return "Jste v cíli";
    if (modifier === "uturn") return `Otočte se${onStreet}`;

    switch (type) {
        case "turn":
        case "roundabout turn":
            return modifier === "straight" ? `Pokračujte rovně${onStreet}` : `Zahněte ${dir}${onStreet}`;
        case "merge": return `Připojte se ${dir}${onStreet}`;
        case "roundabout":
        case "rotary":
            return exit
                ? `Na kruhovém objezdu použijte ${exit}. výjezd${onStreet}`
                : `Na kruhovém objezdu odbočte ${dir}${onStreet}`;
        case "exit roundabout":
        case "exit rotary": return `Opusťte kruhový objezd${onStreet}`;
        case "fork": return `Na rozcestí se dejte ${dir}${onStreet}`;
        case "end of road": return `Na konci ulice zahněte ${dir}${onStreet}`;
        // continue, new name, notification a další méně časté typy
        default: return `Pokračujte ${dir || "rovně"}${onStreet}`;
    }
}

// Naformátuje vzdálenost (m / km, česká desetinná čárka)
function formatDistance(meters) {
    const rounded = Math.round(meters);
    if (rounded < 1000) return `${rounded} m`;
    return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

// Naformátuje čas (min / h); nikdy neukáže „0 min“
function formatDuration(seconds) {
    const min = Math.max(1, Math.round(seconds / 60));
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const rest = min % 60;
    return rest ? `${h} h ${rest} min` : `${h} h`;
}

// Vypíše textové instrukce do panelu (textContent kvůli názvům ulic z cizích dat)
function renderSteps(steps) {
    stepsEl.textContent = "";
    for (const step of steps) {
        const li = document.createElement("li");
        li.textContent = translateStep(step);
        if (step.distance > 5) {
            const dist = document.createElement("span");
            dist.className = "dist";
            dist.textContent = formatDistance(step.distance);
            li.append(dist);
        }
        stepsEl.append(li);
    }
}

// Načte trasu z OSRM a vykreslí ji
async function fetchRoute(fromLat, fromLon) {
    setStatus("Plánuji trasu…");
    const url = `${OSRM_URL}/${fromLon},${fromLat};${DESTINATION.lon},${DESTINATION.lat}?overview=full&geometries=geojson&steps=true`;

    try {
        const res = await fetch(url).catch(() => {
            throw new Error("server je nedostupný");
        });
        // OSRM posílá JSON s polem code i u chyb (např. 400 + NoRoute)
        const data = await res.json().catch(() => null);

        if (res.status === 429) throw new Error("server je přetížený");
        if (data?.code === "NoRoute") throw new Error("trasa nenalezena");
        if (!res.ok || data?.code !== "Ok") throw new Error(`chyba serveru ${data?.code || res.status}`);

        const route = data.routes[0];

        // Vykresli linii trasy
        if (routeLine) map.removeLayer(routeLine);
        const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
        routeLine = L.polyline(coords, {
            color: "#3b82f6",
            weight: 5,
            opacity: 0.85,
            lineCap: "round"
        }).addTo(map);

        setStatus(`${formatDistance(route.distance)} · pěšky cca ${formatDuration(route.duration)}`);

        // Kroky musí být v panelu dřív než fitBounds, jinak se měří výška prázdného panelu
        renderSteps(route.legs[0].steps);

        // Vycentruj mapu na celou trasu tak, aby nebyla schovaná pod panelem
        map.fitBounds(routeLine.getBounds(), {
            padding: [40, 40],
            paddingTopLeft: [40, panelEl.offsetHeight + 40]
        });
    } catch (err) {
        console.error(err);
        setStatus(`Nepodařilo se naplánovat trasu (${err.message})`, true);
    }
}

// Průběžné sledování polohy (jen update markeru, trasu nepřepočítáváme).
// Spouští se až po prvním úspěšném určení polohy, aby se GPS nedotazovala dvakrát naráz.
function startWatching() {
    if (watchId !== null) return;
    watchId = navigator.geolocation.watchPosition(
        pos => showUser(pos.coords.latitude, pos.coords.longitude),
        () => {}, // výpadky sledování ignorujeme, trasa už je zobrazená
        { enableHighAccuracy: true, maximumAge: 5000 }
    );
}

// Získá geolokaci
function locate() {
    if (!navigator.geolocation) {
        setStatus("Tvůj prohlížeč nepodporuje geolokaci", true);
        return;
    }

    setStatus("Hledám tvoji polohu…");

    navigator.geolocation.getCurrentPosition(
        pos => {
            const { latitude, longitude } = pos.coords;
            showUser(latitude, longitude);
            fetchRoute(latitude, longitude);
            startWatching();
        },
        err => {
            const msgs = {
                1: "Nepovolil jsi přístup k poloze",
                2: "Polohu se nedaří určit",
                3: "Vyhledávání polohy vypršelo"
            };
            setStatus(msgs[err.code] || "Chyba geolokace", true);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

// Tlačítko: vycentruj na uživatele
recenterBtn.addEventListener("click", () => {
    if (userMarker) {
        map.setView(userMarker.getLatLng(), 17);
    } else {
        locate();
    }
});

// Spuštění
locate();
