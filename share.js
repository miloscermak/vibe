// Stránka „Kde jsem“: vyberu místo (poloha nebo klepnutí do mapy) a pošlu na něj odkaz

const nameInput = document.getElementById("place-name");
const shareBtn = document.getElementById("share");
const locateBtn = document.getElementById("recenter");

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

map.on("click", e => {
    placePin(e.latlng.lat, e.latlng.lng);
    setStatus(`Místo vybrané. ${PIN_HINT}`);
});

shareBtn.addEventListener("click", shareLink);
locateBtn.addEventListener("click", locateMe);

// Spuštění
locateMe();
