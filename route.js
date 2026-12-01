// Navigační stránka: pěší trasa z mé polohy k cíli z odkazu (cesta.html#lat,lon,název)

// Veřejný OSRM s pěším profilem (provozuje OpenStreetMap.de)
const OSRM_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";

// Překlad směrů z OSRM (uturn se řeší zvlášť, nehodí se do vět typu „Zahni …“)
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
const destNameEl = document.getElementById("dest-name");
const stepsEl = document.getElementById("steps");
const panelEl = document.getElementById("panel");
const recenterBtn = document.getElementById("recenter");
const rerouteBtn = document.getElementById("reroute");
const createLinkEl = document.getElementById("create-link");

// Cíl z odkazu (null, když v odkazu nic použitelného není)
const destination = parseRouteLink(location.hash);

// Bez cíle ukážeme Evropu, s cílem rovnou okolí cíle
const map = destination
    ? createMap([destination.lat, destination.lon], 14)
    : createMap([50, 10], 4);

let userMarker = null;
let routeLine = null;
let watchId = null;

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

    if (type === "depart") return `Vyjdi${onStreet}`;
    if (type === "arrive") return "Jsi v cíli";
    if (modifier === "uturn") return `Otoč se${onStreet}`;

    switch (type) {
        case "turn":
        case "roundabout turn":
            return modifier === "straight" ? `Pokračuj rovně${onStreet}` : `Zahni ${dir}${onStreet}`;
        case "merge": return `Připoj se ${dir}${onStreet}`;
        case "roundabout":
        case "rotary":
            return exit
                ? `Na kruhovém objezdu použij ${exit}. výjezd${onStreet}`
                : `Na kruhovém objezdu odboč ${dir}${onStreet}`;
        case "exit roundabout":
        case "exit rotary": return `Opusť kruhový objezd${onStreet}`;
        case "fork": return `Na rozcestí se dej ${dir}${onStreet}`;
        case "end of road": return `Na konci ulice zahni ${dir}${onStreet}`;
        // continue, new name, notification a další méně časté typy
        default: return `Pokračuj ${dir || "rovně"}${onStreet}`;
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
    const url = `${OSRM_URL}/${fromLon},${fromLat};${destination.lon},${destination.lat}?overview=full&geometries=geojson&steps=true`;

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

        // Vycentruj mapu na celou trasu tak, aby nebyla schovaná pod panelem ani pod tlačítky vpravo
        map.fitBounds(routeLine.getBounds(), {
            paddingTopLeft: [40, panelEl.offsetHeight + 40],
            paddingBottomRight: [84, 40]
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
                1: "Přístup k poloze není povolený",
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
    if (!destination) return;
    if (userMarker) {
        map.setView(userMarker.getLatLng(), 17);
    } else {
        locate();
    }
});

// Tlačítko: přepočítej trasu z aktuální polohy (když člověk odbočí jinam nebo server předtím selhal)
rerouteBtn.addEventListener("click", async () => {
    if (!destination) return;
    if (!userMarker) {
        locate();
        return;
    }
    // Během dotazu tlačítko blokujeme, ať opakované klikání nezahltí veřejný server
    rerouteBtn.disabled = true;
    const { lat, lng } = userMarker.getLatLng();
    await fetchRoute(lat, lng);
    rerouteBtn.disabled = false;
});

// Odkazy na navigaci v Google a Apple Mapách se stejným cílem, pěšky
function showExternalMapLinks({ lat, lon }) {
    document.getElementById("google-link").href =
        `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`;
    document.getElementById("apple-link").href = `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=w`;
    document.getElementById("open-in").hidden = false;
}

// Nový odkaz otevřený v už otevřené stránce změní jen #, stránka se sama nenačte znovu
window.addEventListener("hashchange", () => location.reload());

// Spuštění
if (destination) {
    const name = destination.name || "Místo srazu";
    destNameEl.textContent = name;
    document.title = `Cesta: ${name}`;

    // Název je z odkazu, proto jako text, ne jako HTML
    const popup = document.createElement("span");
    popup.textContent = name;
    L.marker([destination.lat, destination.lon], { icon: destIcon }).bindPopup(popup).addTo(map);

    showExternalMapLinks(destination);
    locate();
} else {
    setStatus("Odkaz neobsahuje cíl", true);
    createLinkEl.hidden = false;
}
