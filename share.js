// Stránka „Kde jsem“: vyberu místo (poloha, hledání, klepnutí do mapy) a pošlu na něj odkaz

// Hledání adres přes OpenStreetMap. Pravidla služby: max. 1 dotaz za sekundu
// a žádné hledání při každém písmenku – proto se hledá až po odeslání formuláře.
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

const nameInput = document.getElementById("place-name");
const shareBtn = document.getElementById("share");
const locateBtn = document.getElementById("recenter");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search");
const searchBtn = document.getElementById("search-btn");
const resultsEl = document.getElementById("results");

// Než známe polohu, ukazujeme Evropu
const map = createMap([50, 10], 4);
let pin = null;

const PIN_HINT = "Klepnutím do mapy nebo tažením špendlíku místo upravíš.";

// Položí nebo přesune špendlík; teprve pak jde odkaz poslat
function placePin(lat, lon) {
    if (pin) {
        pin.setLatLng([lat, lon]);
    } else {
        pin = L.marker([lat, lon], { icon: destIcon, draggable: true }).addTo(map);
        shareBtn.disabled = false;
    }
}

// Zjistí moji polohu a dá na ni špendlík
function locateMe() {
    if (!navigator.geolocation) {
        setStatus("Tvůj prohlížeč nepodporuje geolokaci. Klepni do mapy na místo, kde jsi.", true);
        return;
    }

    setStatus("Hledám tvoji polohu…");

    navigator.geolocation.getCurrentPosition(
        pos => {
            const { latitude, longitude, accuracy } = pos.coords;
            placePin(latitude, longitude);
            map.setView([latitude, longitude], 17);
            // Uvnitř budov GPS často ujede, proto přesnost ukazujeme a nabízíme ruční úpravu
            setStatus(`Přesnost ± ${Math.round(accuracy)} m. ${PIN_HINT}`);
        },
        err => {
            const reason = err.code === 1 ? "Přístup k poloze není povolený" : "Polohu se nepodařilo určit";
            setStatus(`${reason}. Klepni do mapy na místo, kde jsi.`, true);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

// Pošle odkaz: na mobilu přes systémové sdílení, jinak zkopíruje do schránky
async function shareLink() {
    const { lat, lng } = pin.getLatLng();
    const name = nameInput.value.trim();
    const url = buildRouteLink(lat, lng, name);
    const text = name ? `Jsem tady: ${name}. Pojď za mnou:` : "Jsem tady, pojď za mnou:";

    if (navigator.share) {
        try {
            await navigator.share({ title: "Pojď za mnou", text, url });
            return;
        } catch (err) {
            if (err.name === "AbortError") return; // sdílení zavřel uživatel
        }
    }

    try {
        await navigator.clipboard.writeText(url);
        setStatus("Odkaz je zkopírovaný, vlož ho do zprávy.");
    } catch {
        // Poslední záchrana, když prohlížeč nepustí ani schránku
        window.prompt("Zkopíruj si odkaz:", url);
    }
}

// Jeden dotaz na Nominatim; s parametrem around hledá jen v okolí (cca 20 km) daného bodu
async function queryNominatim(query, around = null) {
    const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "5", "accept-language": "cs" });
    if (around) {
        const { lat, lng } = around;
        params.set("viewbox", [lng - 0.3, lat + 0.2, lng + 0.3, lat - 0.2].join(","));
        params.set("bounded", "1");
    }

    const res = await fetch(`${NOMINATIM_URL}?${params}`).catch(() => {
        throw new Error("server je nedostupný");
    });
    if (!res.ok) throw new Error(`chyba serveru ${res.status}`);
    return res.json();
}

// Najde místa podle textu. Když je mapa přiblížená na nějaké město, hledá nejdřív v něm –
// jinak by „Rue de la Madeleine 10“ našlo Ženevu dřív než Brusel.
async function searchPlaces(query) {
    if (map.getZoom() >= 10) {
        const nearby = await queryNominatim(query, map.getCenter());
        if (nearby.length) return nearby;
        await new Promise(resolve => setTimeout(resolve, 1000)); // pravidla: max. 1 dotaz za sekundu
    }
    return queryNominatim(query);
}

// Vypíše výsledky hledání jako seznam tlačítek (textContent – data jsou z cizího serveru)
function renderResults(places) {
    resultsEl.textContent = "";
    for (const place of places) {
        // display_name je „název, ulice, čtvrť, město, …“. Pojmenovaná místa mají název
        // jako první část, adresy začínají číslem domu – pak bereme číslo i ulici.
        const parts = place.display_name.split(", ");
        const titleLength = place.name ? 1 : 2;
        const title = parts.slice(0, titleLength).join(", ");

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = title;
        const detail = document.createElement("small");
        detail.textContent = parts.slice(titleLength, titleLength + 3).join(", ");
        button.append(detail);

        button.addEventListener("click", () => {
            const lat = Number(place.lat);
            const lon = Number(place.lon);
            placePin(lat, lon);
            map.setView([lat, lon], 17);
            if (!nameInput.value.trim()) nameInput.value = title;
            resultsEl.hidden = true;
            setStatus(`Vybráno: ${title}. ${PIN_HINT}`);
        });

        const li = document.createElement("li");
        li.append(button);
        resultsEl.append(li);
    }
    resultsEl.hidden = places.length === 0;
}

searchForm.addEventListener("submit", async e => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;

    // Zablokované tlačítko zároveň hlídá limit 1 dotaz za sekundu
    searchBtn.disabled = true;
    setStatus("Hledám…");
    try {
        const places = await searchPlaces(query);
        renderResults(places);
        setStatus(places.length ? "Vyber místo ze seznamu." : "Nic se nenašlo, zkus to napsat jinak.", !places.length);
    } catch (err) {
        console.error(err);
        setStatus(`Hledání selhalo (${err.message})`, true);
    } finally {
        searchInput.blur(); // na mobilu schová klávesnici, ať jsou výsledky vidět
        setTimeout(() => { searchBtn.disabled = false; }, 1000);
    }
});

map.on("click", e => {
    placePin(e.latlng.lat, e.latlng.lng);
    resultsEl.hidden = true;
    setStatus(`Místo vybrané. ${PIN_HINT}`);
});

shareBtn.addEventListener("click", shareLink);
locateBtn.addEventListener("click", locateMe);

// Spuštění
locateMe();
