// Společný kód obou stránek: mapový podklad, ikony, stavový text a formát sdíleného odkazu

// Klíč k mapovým dlaždicím CARTO (zdarma na carto.com/basemaps/apikey).
// Bez něj CARTO vrací jen dlaždice s vodoznakem „API KEY REQUIRED“.
// Klíč je veřejný z povahy věci – každý ho uvidí ve zdrojáku stránky.
const CARTO_KEY = "cb1_5j1e_1_3d57b83d1e902bf70b1434de";

// Vzhled markerů je ve style.css (.dest-marker, .user-marker)
const destIcon = L.divIcon({ className: "dest-marker", iconSize: [20, 20] });
const userIcon = L.divIcon({ className: "user-marker", iconSize: [18, 18] });

// Text v hlavičce panelu; chybový stav se musí i shodit, jinak by zůstal červený po úspěšném pokusu
function setStatus(text, isError = false) {
    document.getElementById("summary").textContent = text;
    document.body.classList.toggle("error", isError);
}

// Vytvoří mapu s tmavým podkladem CARTO Dark Matter
function createMap(center, zoom) {
    const map = L.map("map", { zoomControl: false }).setView(center, zoom);

    if (!CARTO_KEY) console.warn("Chybí CARTO_KEY – mapa bude mít místo ulic vodoznak.");
    L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 19
    }).addTo(map);

    L.control.zoom({ position: "bottomleft" }).addTo(map);
    return map;
}

// Odkaz na trasu má tvar cesta.html#lat,lon,název.
// Všechno je za #, takže se poloha neposílá na server a nezůstane v jeho záznamech.
function buildRouteLink(lat, lon, name = "") {
    const url = new URL("cesta.html", location.href);
    const parts = [lat.toFixed(5), lon.toFixed(5)];
    if (name) parts.push(encodeURIComponent(name));
    url.hash = parts.join(",");
    return url.href;
}

// Přečte cíl z odkazu; při nesmyslných souřadnicích vrátí null
function parseRouteLink(hash) {
    const [latText, lonText, ...nameParts] = hash.replace(/^#/, "").split(",");
    const lat = Number(latText);
    const lon = Number(lonText);
    const valid = latText && lonText && Number.isFinite(lat) && Number.isFinite(lon)
        && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    if (!valid) return null;

    let name = nameParts.join(",");
    try {
        name = decodeURIComponent(name);
    } catch {
        // poškozené kódování – necháme text, jak přišel
    }
    return { lat, lon, name: name.trim() };
}
