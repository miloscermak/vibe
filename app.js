// Cíl: Knihovna Čermáka a Staňka
const DESTINATION = { lat: 50.107076, lon: 14.456162, name: "Knihovna Čermáka a Staňka" };

// Veřejný OSRM s pěším profilem (provozuje OpenStreetMap.de)
const OSRM_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";

// DOM reference
const summaryEl = document.getElementById("summary");
const stepsEl = document.getElementById("steps");
const panelEl = document.getElementById("panel");
const recenterBtn = document.getElementById("recenter");

// Inicializace mapy nad Prahou jako fallback
const map = L.map("map", { zoomControl: false }).setView([DESTINATION.lat, DESTINATION.lon], 14);

// Tmavý mapový podklad (CartoDB Dark)
L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19
}).addTo(map);

L.control.zoom({ position: "bottomleft" }).addTo(map);

// Marker pro cíl
const destIcon = L.divIcon({
    className: "dest-marker",
    html: '<div style="background:#ef4444;width:20px;height:20px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.5)"></div>',
    iconSize: [20, 20],
    iconAnchor: [10, 10]
});
L.marker([DESTINATION.lat, DESTINATION.lon], { icon: destIcon })
    .bindPopup(DESTINATION.name)
    .addTo(map);

let userMarker = null;
let routeLine = null;

// Vykreslí pozici uživatele
function showUser(lat, lon) {
    if (userMarker) {
        userMarker.setLatLng([lat, lon]);
    } else {
        const userIcon = L.divIcon({
            className: "user-marker",
            html: '<div style="background:#3b82f6;width:18px;height:18px;border-radius:50%;border:3px solid white;box-shadow:0 0 0 6px rgba(59,130,246,0.3)"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9]
        });
        userMarker = L.marker([lat, lon], { icon: userIcon }).addTo(map);
    }
}

// Překlad OSRM manévrů do češtiny
function translateStep(step) {
    const m = step.maneuver;
    const type = m.type;
    const mod = m.modifier || "";
    const name = step.name || "ulici";

    const dirMap = {
        "left": "vlevo",
        "right": "vpravo",
        "slight left": "mírně vlevo",
        "slight right": "mírně vpravo",
        "sharp left": "ostře vlevo",
        "sharp right": "ostře vpravo",
        "straight": "rovně",
        "uturn": "otočte se"
    };

    const dir = dirMap[mod] || mod;
    const onStreet = step.name ? ` na ulici ${step.name}` : "";

    switch (type) {
        case "depart": return `Vyjděte${onStreet}`;
        case "arrive": return `Jste na cíli`;
        case "turn": return `Zahněte ${dir}${onStreet}`;
        case "new name": return `Pokračujte rovně${onStreet}`;
        case "continue": return `Pokračujte ${dir}${onStreet}`;
        case "merge": return `Připojte se ${dir}${onStreet}`;
        case "roundabout":
        case "rotary": return `Na kruhovém objezdu odbočte ${dir}${onStreet}`;
        case "fork": return `Na rozcestí se dejte ${dir}${onStreet}`;
        case "end of road": return `Na konci ulice zahněte ${dir}${onStreet}`;
        default: return `${type} ${dir}${onStreet}`.trim();
    }
}

// Naformátuje vzdálenost (m / km)
function formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
}

// Naformátuje čas (min / h)
function formatDuration(seconds) {
    const min = Math.round(seconds / 60);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    return `${h} h ${min % 60} min`;
}

// Načte trasu z OSRM a vykreslí ji
async function fetchRoute(fromLat, fromLon) {
    summaryEl.textContent = "Plánuji trasu…";
    const url = `${OSRM_URL}/${fromLon},${fromLat};${DESTINATION.lon},${DESTINATION.lat}?overview=full&geometries=geojson&steps=true`;

    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("Routing server error");
        const data = await res.json();

        if (!data.routes || !data.routes.length) {
            throw new Error("Žádná trasa nenalezena");
        }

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

        // Vycentruj mapu na celou trasu
        map.fitBounds(routeLine.getBounds(), {
            padding: [40, 40],
            paddingTopLeft: [40, panelEl.offsetHeight + 40]
        });

        // Souhrn
        summaryEl.textContent = `${formatDistance(route.distance)} · pěšky cca ${formatDuration(route.duration)}`;

        // Kroky
        stepsEl.innerHTML = "";
        const allSteps = route.legs[0].steps;
        allSteps.forEach(step => {
            const li = document.createElement("li");
            const text = translateStep(step);
            const dist = step.distance > 5 ? ` <span class="dist">${formatDistance(step.distance)}</span>` : "";
            li.innerHTML = text + dist;
            stepsEl.appendChild(li);
        });
    } catch (err) {
        console.error(err);
        document.body.classList.add("error");
        summaryEl.textContent = `Nepodařilo se naplánovat trasu (${err.message})`;
    }
}

// Získá geolokaci
function locate() {
    if (!navigator.geolocation) {
        document.body.classList.add("error");
        summaryEl.textContent = "Tvůj prohlížeč nepodporuje geolokaci";
        return;
    }

    summaryEl.textContent = "Hledám tvoji polohu…";

    navigator.geolocation.getCurrentPosition(
        pos => {
            const { latitude, longitude } = pos.coords;
            showUser(latitude, longitude);
            fetchRoute(latitude, longitude);
        },
        err => {
            document.body.classList.add("error");
            const msgs = {
                1: "Nepovolil jsi přístup k poloze",
                2: "Polohu se nedaří určit",
                3: "Vyhledávání polohy vypršelo"
            };
            summaryEl.textContent = msgs[err.code] || "Chyba geolokace";
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

// Sleduj polohu průběžně (jen update markeru, trasu nepřepočítáváme)
if (navigator.geolocation) {
    navigator.geolocation.watchPosition(
        pos => showUser(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000 }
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
