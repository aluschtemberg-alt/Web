/* Hearth map layer for uNmINeD (world: Evergarden).
   1. Permanent for everyone: biome names with a soft colour glow under each title, plus saved buildings/waypoints (read-only).
   2. Admin only: add / rename / delete buildings and waypoints. Hidden from visitors. Open with Ctrl+Alt+E (or add #admin to the link)
      and enter the passphrase set in admin.config.js. Edits only reach the public map when plan.data.js is exported and pushed to the repo. */
(function () {
    const REGIONS = [
  {
    "id": 1,
    "name": "Snowy Plains",
    "color": "#9fd3e6",
    "x": -1448,
    "z": -1312
  },
  {
    "id": 2,
    "name": "Frozen Ocean",
    "color": "#8fd8f0",
    "x": -1608,
    "z": -1732
  },
  {
    "id": 3,
    "name": "Jagged Peaks",
    "color": "#cfd8e3",
    "x": 152,
    "z": -452
  },
  {
    "id": 4,
    "name": "Forest",
    "color": "#3f8f3a",
    "x": -1408,
    "z": -252
  },
  {
    "id": 5,
    "name": "Forest",
    "color": "#3f8f3a",
    "x": 832,
    "z": -1532
  },
  {
    "id": 6,
    "name": "Plains",
    "color": "#8fbf4a",
    "x": 192,
    "z": -1212
  },
  {
    "id": 7,
    "name": "Cherry Grove",
    "color": "#f3a6d0",
    "x": -1288,
    "z": 388
  },
  {
    "id": 8,
    "name": "Badlands",
    "color": "#d35b30",
    "x": -8,
    "z": 1188
  },
  {
    "id": 9,
    "name": "Desert",
    "color": "#e3d38a",
    "x": 1392,
    "z": 268
  },
  {
    "id": 10,
    "name": "Jungle",
    "color": "#2f9e3a",
    "x": 752,
    "z": 1268
  },
  {
    "id": 11,
    "name": "Warm Ocean",
    "color": "#3fd0d0",
    "x": 1152,
    "z": 1388
  },
  {
    "id": 12,
    "name": "Ocean",
    "color": "#2f6fd6",
    "x": 1832,
    "z": -1132
  },
  {
    "id": 13,
    "name": "Deep Ocean",
    "color": "#1f4fb0",
    "x": -1768,
    "z": 1668
  }
];
    const TYPES = { building: "🏛️ Building", home: "🏠 Home / Base", shop: "🛒 Market", farm: "🌾 Farm", mine: "⛏️ Mine",
                    portal: "🌀 Portal", road: "🧭 Junction", danger: "⚠️ Danger", poi: "📍 Point of interest" };

    const css = document.createElement("style");
    css.textContent = `
    .hearth-label{pointer-events:none;user-select:none;white-space:nowrap;color:#fff;font-weight:800;letter-spacing:.05em;
        padding:.5em 2em;text-shadow:0 1px 2px rgba(0,0,0,.95),0 0 8px rgba(0,0,0,.65)}
    #hm-admin{position:fixed;top:8px;right:8px;z-index:1000;width:min(260px,80vw);background:#fff;border-radius:3px;
        box-shadow:3px 3px 2px rgba(0,0,0,.2);font-size:14px;padding:10px;display:grid;gap:6px;max-height:75vh;overflow-y:auto}
    #hm-admin .hm-head{font-weight:bold}
    #hm-admin input,#hm-admin select{width:100%;box-sizing:border-box;padding:4px;font:inherit}
    #hm-admin button{font:inherit;padding:4px 8px;cursor:pointer}
    #hm-admin .hm-btns{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
    #hm-admin .hm-row{display:flex;align-items:center;gap:6px}
    #hm-admin .hm-row button{padding:0 5px;border:0;background:none}
    #hm-admin .hm-name{flex:1;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #hm-admin .hm-none,#hm-admin .hm-note{color:#777;font-size:12px}`;
    document.head.appendChild(css);

    window.HearthMap = function (unmined) {
        const map = unmined.olMap || unmined.openlayersMap;
        if (!map) { console.error("HearthMap: OpenLayers map not found on unmined"); return; }
        const D = unmined.dataProjection, V = unmined.viewProjection, view = map.getView();
        const toView = (x, z) => ol.proj.transform([x, z], D, V);
        const toData = c => ol.proj.transform(c, V, D).map(n => Math.round(n));
        const bpd = ol.proj.transform([1, 0], V, D)[0];               // blocks per view unit
        const toast = t => { if (window.Toastify) Toastify({ text: t, duration: 3500 }).showToast(); else alert(t); };
        const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
        const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
        const $ = id => document.getElementById(id);

        // ---- 1. Permanent biome names with a soft hue ----
        const labels = REGIONS.map(r => {
            const el = document.createElement("div");
            el.className = "hearth-label"; el.textContent = r.name;
            el.style.background = `radial-gradient(ellipse closest-side, ${rgba(r.color, .5)} 0%, ${rgba(r.color, .22)} 55%, ${rgba(r.color, 0)} 100%)`;
            map.addOverlay(new ol.Overlay({ element: el, position: toView(r.x, r.z), positioning: "center-center", stopEvent: false }));
            return el;
        });
        const fit = () => { const px = Math.max(11, Math.min(30, 64 / (view.getResolution() * bpd))); labels.forEach(l => l.style.fontSize = px + "px"); };
        view.on("change:resolution", fit); fit();

        // ---- Saved buildings / waypoints (visible to everyone when zoomed in) ----
        let items = ((window.HearthPlan && window.HearthPlan.waypoints) || []).map(w => Object.assign({}, w));
        const source = new ol.source.Vector();
        const white = new ol.style.Fill({ color: "#fff" }), black = new ol.style.Stroke({ color: "#000", width: 3 });
        map.addLayer(new ol.layer.Vector({
            source, zIndex: 60,
            style: (f, res) => res * bpd > 6 ? null : new ol.style.Style({
                image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: "#ffb300" }), stroke: new ol.style.Stroke({ color: "#fff", width: 2 }) }),
                text: new ol.style.Text({ text: f.get("item").icon + " " + f.get("item").name, font: "bold 14px sans-serif", offsetY: -16, fill: white, stroke: black })
            })
        }));
        function render() {
            source.clear();
            items.forEach(w => { const f = new ol.Feature(new ol.geom.Point(toView(w.x, w.z))); f.set("item", w); source.addFeature(f); });
            renderList();
        }

        // ---- 2. Admin-only editor ----
        let panel = null, draw = null, dirty = false;
        const stop = () => { if (draw) { map.removeInteraction(draw); draw = null; } };
        document.addEventListener("keydown", e => {
            if (e.key === "Escape") stop();
            if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "e") { e.preventDefault(); panel ? lock() : unlock(); }
        });
        window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

        async function sha256(s) {
            const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
            return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
        }
        async function unlock() {
            const want = (window.HEARTH_ADMIN_HASH || "").toLowerCase();
            if (!want) { toast("Map editing is switched off."); return; }
            if (!(window.crypto && crypto.subtle)) { toast("Editing needs an https page."); return; }
            const p = prompt("Admin passphrase");
            if (!p) return;
            if (await sha256(p) !== want) { toast("Wrong passphrase."); return; }
            openPanel();
        }
        function lock() { stop(); if (panel) panel.remove(); panel = null; }
        function openPanel() {
            panel = document.createElement("div"); panel.id = "hm-admin";
            panel.innerHTML = `<div class="hm-head">🔓 Admin: buildings &amp; waypoints</div>
                <input type="text" id="hm-name" placeholder="Name, e.g. Oakvale Keep">
                <select id="hm-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
                <div class="hm-btns"><button id="hm-place">＋ Place</button><button id="hm-exp">Export</button><button id="hm-lock">Lock</button></div>
                <div id="hm-list"></div>
                <div class="hm-note">Changes stay in this browser until you Export and push plan.data.js to the repo.</div>`;
            document.body.appendChild(panel);
            $("hm-place").onclick = place; $("hm-lock").onclick = lock; $("hm-exp").onclick = exportPlan;
            $("hm-list").onclick = e => {
                const row = e.target.closest(".hm-row"); if (!row) return;
                const i = +row.dataset.i, w = items[i], act = e.target.dataset.act;
                if (act === "del") items.splice(i, 1);
                else if (act === "ren") { const n = prompt("New name", w.name); if (n) w.name = n; }
                else { view.animate({ center: toView(w.x, w.z), resolution: 2 / bpd, duration: 500 }); return; }
                dirty = true; render();
            };
            renderList();
        }
        function renderList() {
            if (!panel) return;
            $("hm-list").innerHTML = items.map((w, i) => `<div class="hm-row" data-i="${i}"><span class="hm-name">${esc(w.icon)} ${esc(w.name)}</span>
                <button data-act="ren" title="Rename">✎</button><button data-act="del" title="Delete">✕</button></div>`).join("") || "<div class='hm-none'>Nothing placed yet</div>";
        }
        function place() {
            stop();
            const name = $("hm-name").value.trim() || "New building", type = $("hm-type").value;
            draw = new ol.interaction.Draw({ type: "Point" });
            draw.on("drawend", e => {
                const [x, z] = toData(e.feature.getGeometry().getCoordinates());
                items.push({ name, type, icon: TYPES[type].split(" ")[0], x, z }); dirty = true;
                setTimeout(() => { stop(); render(); });
            });
            map.addInteraction(draw);
            toast("Click the map to place it (Esc cancels)");
        }
        function exportPlan() {
            const blob = new Blob(["window.HearthPlan = " + JSON.stringify({ waypoints: items }, null, 2) + ";\n"], { type: "text/javascript" });
            const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "plan.data.js"; a.click();
            dirty = false; toast("Saved plan.data.js. Replace the one in the repo and push it.");
        }

        render();
        if (location.hash === "#admin") unlock();
    };
})();
