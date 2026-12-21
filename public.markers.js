/* Public marker system for the Hearth map.
   Visitors place markers that everyone can see. Data lives in a free Firebase Realtime Database (no server needed).
   Visitors can delete only their own markers. You can delete any marker in the Firebase console (Realtime Database -> Data).
   Setup: fill in CONFIG below (see the setup steps). Until both values are filled, this file does nothing. */
(function () {
    const CONFIG = {
        databaseURL: "https://evergarden-it-1c-default-rtdb.asia-southeast1.firebasedatabase.app",   // e.g. "https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app"
        apiKey: "AIzaSyBdTSnTmq_GEyWmX49N-fClzzPUTKpVTdQ"         // Firebase web API key (Project settings -> General -> Your apps)
    };

    const TYPES = { home: "🏠 Home / Base", building: "🏛️ Building", shop: "🛒 Market", farm: "🌾 Farm",
                    mine: "⛏️ Mine", portal: "🌀 Portal", danger: "⚠️ Danger", poi: "📍 Point of interest" };
    const AUTH_KEY = "hearth.public.auth", POLL_MS = 45000;
    const MAX_NAME = 40, MAX_NOTE = 120;

    const prev = window.HearthMap;
    window.HearthMap = function (unmined) {
        if (prev) prev.apply(this, arguments);
        try { init(unmined); } catch (e) { console.error("PublicMarkers:", e); }
    };

    function init(unmined) {
        if (!CONFIG.databaseURL || !CONFIG.apiKey) { console.info("PublicMarkers: not configured, skipping."); return; }
        const map = unmined.olMap || unmined.openlayersMap;
        if (!map) { console.error("PublicMarkers: OpenLayers map not found"); return; }
        const D = unmined.dataProjection, V = unmined.viewProjection;
        const toView = (x, z) => ol.proj.transform([x, z], D, V);
        const toData = c => ol.proj.transform(c, V, D).map(n => Math.round(n));
        const bpd = ol.proj.transform([1, 0], V, D)[0];            // blocks per view unit
        const toast = t => { if (window.Toastify) Toastify({ text: t, duration: 3500 }).showToast(); else alert(t); };
        const $ = id => document.getElementById(id);

        // ---------- anonymous sign-in (so visitors can delete only their own markers) ----------
        let auth = null;
        try { const s = JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); if (s && s.uid && s.refreshToken) auth = s; } catch (e) {}
        const saveAuth = () => { try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) {} };
        async function signUp() {
            const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + encodeURIComponent(CONFIG.apiKey),
                { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
            if (!r.ok) throw new Error("sign-in failed (is Anonymous sign-in enabled?)");
            const j = await r.json();
            auth = { idToken: j.idToken, refreshToken: j.refreshToken, uid: j.localId, exp: Date.now() + (+j.expiresIn) * 1000 - 60000 };
            saveAuth();
        }
        async function token() {
            if (!auth) await signUp();
            if (!auth.idToken || Date.now() > auth.exp) {
                const r = await fetch("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(CONFIG.apiKey), {
                    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(auth.refreshToken) });
                if (!r.ok) { auth = null; try { localStorage.removeItem(AUTH_KEY); } catch (e) {} await signUp(); return auth.idToken; }
                const j = await r.json();
                auth.idToken = j.id_token; auth.refreshToken = j.refresh_token; auth.exp = Date.now() + (+j.expires_in) * 1000 - 60000;
                saveAuth();
            }
            return auth.idToken;
        }

        // ---------- database (REST) ----------
        const base = CONFIG.databaseURL.replace(/\/+$/, "");
        async function dbGet() {
            const r = await fetch(base + "/markers.json");
            if (!r.ok) throw new Error("could not load markers (" + r.status + ")");
            return (await r.json()) || {};
        }
        async function dbPost(m) {
            const t = await token();
            const r = await fetch(base + "/markers.json?auth=" + encodeURIComponent(t), { method: "POST", body: JSON.stringify(m) });
            if (!r.ok) throw new Error("save refused (" + r.status + ")");
        }
        async function dbDelete(id) {
            const t = await token();
            const r = await fetch(base + "/markers/" + encodeURIComponent(id) + ".json?auth=" + encodeURIComponent(t), { method: "DELETE" });
            if (!r.ok) throw new Error("delete refused (" + r.status + ")");
        }

        // ---------- map layer ----------
        let items = [];
        const source = new ol.source.Vector();
        const white = new ol.style.Fill({ color: "#fff" }), black = new ol.style.Stroke({ color: "#000", width: 3 });
        const icon = m => (TYPES[m.type] || "📍").split(" ")[0];
        const layer = new ol.layer.Vector({
            source, zIndex: 61,
            style: (f, res) => {
                const m = f.get("m"), near = res * bpd <= 6;
                return new ol.style.Style({
                    image: new ol.style.Circle({ radius: near ? 6 : 4, fill: new ol.style.Fill({ color: "#29b6f6" }), stroke: new ol.style.Stroke({ color: "#fff", width: 2 }) }),
                    text: near ? new ol.style.Text({ text: icon(m) + " " + m.name, font: "bold 14px sans-serif", offsetY: -16, fill: white, stroke: black }) : undefined
                });
            }
        });
        map.addLayer(layer);
        function render() {
            source.clear();
            items.forEach(m => { const f = new ol.Feature(new ol.geom.Point(toView(m.x, m.z))); f.set("m", m); source.addFeature(f); });
        }
        async function load() {
            try {
                const data = await dbGet();
                items = Object.entries(data).map(([id, m]) => Object.assign({ id }, m))
                    .filter(m => m && typeof m.name === "string" && Number.isFinite(m.x) && Number.isFinite(m.z));
                render();
            } catch (e) { console.warn("PublicMarkers:", e.message); }
        }

        // ---------- popup (text is always inserted as plain text) ----------
        const css = document.createElement("style");
        css.textContent = `
        #pm-box{position:fixed;right:10px;bottom:28px;z-index:900;font:14px sans-serif;display:grid;gap:6px;justify-items:end}
        #pm-form{background:#fff;border-radius:4px;box-shadow:3px 3px 6px rgba(0,0,0,.3);padding:10px;width:min(250px,80vw);display:none;gap:6px}
        #pm-form.open{display:grid}
        #pm-form input,#pm-form select{width:100%;box-sizing:border-box;padding:4px;font:inherit}
        #pm-form button,#pm-add{font:inherit;padding:6px 10px;cursor:pointer}
        #pm-add{background:#fff;border:1px solid #888;border-radius:4px;box-shadow:2px 2px 4px rgba(0,0,0,.25)}
        .pm-btns{display:flex;gap:6px}.pm-btns button{flex:1}
        .pm-head{font-weight:bold}.pm-note{color:#666;font-size:12px}
        .pm-pop{background:#fff;border-radius:4px;box-shadow:2px 2px 6px rgba(0,0,0,.4);padding:8px 10px;font:13px sans-serif;max-width:220px;display:grid;gap:4px}
        .pm-pop b{word-break:break-word}.pm-pop span{color:#666;font-size:12px;word-break:break-word}`;
        document.head.appendChild(css);

        const popEl = document.createElement("div"); popEl.className = "pm-pop";
        const popup = new ol.Overlay({ element: popEl, positioning: "bottom-center", offset: [0, -14], stopEvent: true });
        map.addOverlay(popup);
        const myUid = () => (auth && auth.uid) || null;
        function openPopup(m) {
            popEl.textContent = "";
            const t = document.createElement("b"); t.textContent = icon(m) + " " + m.name; popEl.appendChild(t);
            const ty = document.createElement("span"); ty.textContent = (TYPES[m.type] || "").replace(/^\S+\s/, "") + "  (" + m.x + ", " + m.z + ")"; popEl.appendChild(ty);
            if (m.note) { const n = document.createElement("span"); n.textContent = m.note; popEl.appendChild(n); }
            if (myUid() && m.uid === myUid()) {
                const b = document.createElement("button"); b.textContent = "Delete my marker";
                b.onclick = async () => {
                    if (!confirm("Delete this marker?")) return;
                    try { await dbDelete(m.id); popup.setPosition(undefined); toast("Marker deleted."); await load(); }
                    catch (e) { toast("Couldn't delete: " + e.message); }
                };
                popEl.appendChild(b);
            }
            popup.setPosition(toView(m.x, m.z));
        }

        // ---------- add-marker form ----------
        const box = document.createElement("div"); box.id = "pm-box";
        box.innerHTML = `<div id="pm-form">
                <div class="pm-head">📍 Add a marker</div>
                <input id="pm-name" type="text" maxlength="${MAX_NAME}" placeholder="Name, e.g. Oakvale Farm">
                <select id="pm-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
                <input id="pm-note" type="text" maxlength="${MAX_NOTE}" placeholder="Short note (optional)">
                <div class="pm-btns"><button id="pm-place">Place on map</button><button id="pm-close">Close</button></div>
                <div class="pm-note">Everyone can see markers. You can delete only your own.</div>
            </div><button id="pm-add">📍 Add marker</button>`;
        document.body.appendChild(box);

        let draw = null, placing = false;
        const stopDraw = () => { if (draw) { map.removeInteraction(draw); draw = null; } setTimeout(() => { placing = false; }, 400); };
        document.addEventListener("keydown", e => { if (e.key === "Escape") { stopDraw(); popup.setPosition(undefined); } });
        $("pm-add").onclick = () => $("pm-form").classList.toggle("open");
        $("pm-close").onclick = () => { stopDraw(); $("pm-form").classList.remove("open"); };
        $("pm-place").onclick = () => {
            const name = $("pm-name").value.trim().slice(0, MAX_NAME), type = $("pm-type").value, note = $("pm-note").value.trim().slice(0, MAX_NOTE);
            if (!name) { toast("Enter a name first."); return; }
            stopDraw(); placing = true;
            draw = new ol.interaction.Draw({ type: "Point" });
            draw.on("drawend", e => {
                const [x, z] = toData(e.feature.getGeometry().getCoordinates());
                setTimeout(() => { stopDraw(); submit(name, type, note, x, z); });
            });
            map.addInteraction(draw);
            toast("Click the map to place it (Esc cancels).");
        };
        async function submit(name, type, note, x, z) {
            try {
                await token();
                const m = { name, type, x, z, uid: auth.uid, t: { ".sv": "timestamp" } };
                if (note) m.note = note;
                await dbPost(m);
                $("pm-name").value = ""; $("pm-note").value = "";
                toast("Marker placed. Everyone can see it now.");
                await load();
            } catch (e) { toast("Couldn't save: " + e.message); }
        }

        map.on("singleclick", ev => {
            if (placing) return;
            const f = map.forEachFeatureAtPixel(ev.pixel, ft => ft, { layerFilter: l => l === layer, hitTolerance: 6 });
            if (f) openPopup(f.get("m")); else popup.setPosition(undefined);
        });

        load();
        setInterval(load, POLL_MS);
    }
})();
