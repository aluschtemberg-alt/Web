/* World Planner for uNmINeD: shaded zones, city areas and waypoints.
   Call WorldPlanner(unmined) after the map is created (see index.html).
   All coordinates are Minecraft block coordinates (x, z), same as the mouse position box. */
function WorldPlanner(unmined) {
    const map = unmined.olMap || unmined.openlayersMap;
    if (!map) { console.error("WorldPlanner: could not find the OpenLayers map on unmined"); return; }

    const ZONES = {
        city: ["City / Town", "#e74c3c"], farm: ["Farmland", "#f1c40f"], mine: ["Mining area", "#95a5a6"],
        wild: ["Wilderness", "#2ecc71"], port: ["Harbor / Coast", "#3498db"], danger: ["Danger zone", "#8e44ad"]
    };
    const WAYPOINTS = {
        home: "🏠 Home / Base", portal: "🌀 Portal", shop: "🛒 Market", farm: "🌾 Farm",
        mine: "⛏️ Mine", danger: "⚠️ Danger", road: "🧭 Junction", poi: "📍 Point of interest"
    };

    // Saved edits (this browser) win over plan.data.js; Reset goes back to the file.
    const KEY = "worldplan:" + ((window.UnminedMapProperties && UnminedMapProperties.worldName) || "world");
    let state = null;
    try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    state = state || JSON.parse(JSON.stringify(window.WorldPlan || { zones: [], waypoints: [] }));
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } };

    // Block coords <-> OpenLayers view coords
    const D = unmined.dataProjection || ol.proj.get("DATA"), V = unmined.viewProjection || ol.proj.get("VIEW");
    const toView = (x, z) => (D && V) ? ol.proj.transform([x, z], D, V) : [x, -z];
    const toData = c => ((D && V) ? ol.proj.transform(c, V, D) : [c[0], -c[1]]).map(n => Math.round(n));

    const toast = text => { if (window.Toastify) Toastify({ text, duration: 3500 }).showToast(); };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
    const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

    // ---- Map layer ----
    const show = { zones: true, waypoints: true };
    const label = (text, size, dy) => new ol.style.Text({
        text, font: `bold ${size}px sans-serif`, offsetY: dy,
        fill: new ol.style.Fill({ color: "#fff" }), stroke: new ol.style.Stroke({ color: "#000", width: 3 })
    });
    const source = new ol.source.Vector();
    const layer = new ol.layer.Vector({
        source, zIndex: 50,
        style: f => {
            const kind = f.get("kind"), d = f.get("item");
            if (!show[kind]) return null;
            if (kind === "zones") return new ol.style.Style({
                fill: new ol.style.Fill({ color: rgba(d.color, 0.3) }),
                stroke: new ol.style.Stroke({ color: d.color, width: 2 }),
                text: label(d.name, 16, 0)
            });
            return new ol.style.Style({
                image: new ol.style.Circle({
                    radius: 6, fill: new ol.style.Fill({ color: d.color }),
                    stroke: new ol.style.Stroke({ color: "#fff", width: 2 })
                }),
                text: label(d.icon + " " + d.name, 14, -16)
            });
        }
    });
    map.addLayer(layer);

    function render() {
        source.clear();
        const add = (geom, kind, item) => { const f = new ol.Feature(geom); f.set("kind", kind); f.set("item", item); source.addFeature(f); };
        state.zones.forEach(z => add(new ol.geom.Polygon([z.points.map(p => toView(p[0], p[1]))]), "zones", z));
        state.waypoints.forEach(w => add(new ol.geom.Point(toView(w.x, w.z)), "waypoints", w));
        const row = (kind, d, i) => `<div class="wp-row" data-k="${kind}" data-i="${i}">
            <span class="wp-dot" style="background:${d.color}"></span>
            <span class="wp-name">${kind === "waypoints" ? d.icon + " " : ""}${esc(d.name)}</span>
            <button data-act="ren" title="Rename">✎</button><button data-act="del" title="Delete">✕</button></div>`;
        const none = "<div class='wp-none'>Nothing yet</div>";
        $("wp-list").innerHTML = "<h4>Zones</h4>" + (state.zones.map((d, i) => row("zones", d, i)).join("") || none) +
            "<h4>Waypoints</h4>" + (state.waypoints.map((d, i) => row("waypoints", d, i)).join("") || none);
    }

    function fly(kind, d) {
        const view = map.getView();
        if (kind === "zones") view.fit(new ol.geom.Polygon([d.points.map(p => toView(p[0], p[1]))]).getExtent(), { duration: 500, padding: [80, 80, 80, 80] });
        else view.animate({ center: toView(d.x, d.z), duration: 500 });
    }

    // ---- Panel ----
    const style = document.createElement("style");
    style.textContent = `
    #wp-panel{position:fixed;top:8px;right:8px;z-index:1000;width:min(260px,80vw);background:#fff;border-radius:3px;
        box-shadow:3px 3px 2px rgba(0,0,0,.2);font-size:14px}
    #wp-panel .wp-head{padding:8px 10px;font-weight:bold;cursor:pointer;display:flex;justify-content:space-between}
    #wp-panel .wp-body{padding:0 10px 10px;display:grid;gap:6px;max-height:75vh;overflow-y:auto}
    #wp-panel.closed .wp-body{display:none}
    #wp-panel input[type=text],#wp-panel select{width:100%;box-sizing:border-box;padding:4px;font:inherit}
    #wp-panel .wp-line{display:flex;gap:6px}
    #wp-panel input[type=color]{width:44px;padding:0;border:1px solid #aaa;background:none}
    #wp-panel button{font:inherit;padding:4px 8px;cursor:pointer}
    #wp-panel .wp-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    #wp-panel h4{margin:6px 0 2px}
    #wp-panel .wp-row{display:flex;align-items:center;gap:6px;padding:2px 0}
    #wp-panel .wp-row button{padding:0 5px;border:0;background:none}
    #wp-panel .wp-name{flex:1;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #wp-panel .wp-dot{width:12px;height:12px;border-radius:50%;flex:none}
    #wp-panel .wp-none{color:#777}`;
    document.head.appendChild(style);

    const panel = document.createElement("div");
    panel.id = "wp-panel";
    panel.innerHTML = `
      <div class="wp-head"><span>🗺️ World Planner</span><span>▾</span></div>
      <div class="wp-body">
        <input type="text" id="wp-name" placeholder="Name, e.g. Oakvale">
        <div class="wp-line"><select id="wp-ztype">${Object.entries(ZONES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select>
            <input type="color" id="wp-color" value="${ZONES.city[1]}" title="Colour"></div>
        <select id="wp-wtype">${Object.entries(WAYPOINTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <div class="wp-btns">
          <button id="wp-zone">＋ Zone</button><button id="wp-way">＋ Waypoint</button>
          <button id="wp-exp">Export</button><button id="wp-reset">Reset</button>
        </div>
        <div class="wp-line"><label><input type="checkbox" id="wp-showz" checked> Zones</label>
            <label><input type="checkbox" id="wp-showw" checked> Waypoints</label></div>
        <div id="wp-list"></div>
      </div>`;
    document.body.appendChild(panel);
    function $(id) { return document.getElementById(id); }

    panel.querySelector(".wp-head").onclick = () => panel.classList.toggle("closed");
    $("wp-ztype").onchange = e => { $("wp-color").value = ZONES[e.target.value][1]; };
    $("wp-showz").onchange = e => { show.zones = e.target.checked; layer.changed(); };
    $("wp-showw").onchange = e => { show.waypoints = e.target.checked; layer.changed(); };

    // ---- Drawing ----
    let draw = null;
    const stopDraw = () => { if (draw) { map.removeInteraction(draw); draw = null; } };
    function startDraw(kind) {
        stopDraw();
        const name = $("wp-name").value.trim() || (kind === "zones" ? "New zone" : "New waypoint");
        draw = new ol.interaction.Draw({ type: kind === "zones" ? "Polygon" : "Point" });
        draw.on("drawend", e => {
            const g = e.feature.getGeometry(), color = $("wp-color").value;
            if (kind === "zones") {
                state.zones.push({ name, type: $("wp-ztype").value, color, points: g.getCoordinates()[0].slice(0, -1).map(c => toData(c)) });
            } else {
                const [x, z] = toData(g.getCoordinates()), type = $("wp-wtype").value;
                state.waypoints.push({ name, type, icon: WAYPOINTS[type].split(" ")[0], color, x, z });
            }
            setTimeout(() => { stopDraw(); save(); render(); });
        });
        map.addInteraction(draw);
        toast(kind === "zones" ? "Click each corner, double-click to finish (Esc cancels)" : "Click the map to place it (Esc cancels)");
    }
    $("wp-zone").onclick = () => startDraw("zones");
    $("wp-way").onclick = () => startDraw("waypoints");
    document.addEventListener("keydown", e => { if (e.key === "Escape") stopDraw(); });

    // ---- List, export, reset ----
    $("wp-list").onclick = e => {
        const row = e.target.closest(".wp-row");
        if (!row) return;
        const kind = row.dataset.k, i = +row.dataset.i, d = state[kind][i], act = e.target.dataset.act;
        if (act === "del") state[kind].splice(i, 1);
        else if (act === "ren") { const n = prompt("New name", d.name); if (n) d.name = n; }
        else return fly(kind, d);
        save(); render();
    };
    $("wp-exp").onclick = () => {
        const blob = new Blob(["window.WorldPlan = " + JSON.stringify(state, null, 2) + ";\n"], { type: "text/javascript" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "plan.data.js"; a.click();
        toast("Saved plan.data.js. Put it next to index.html to share the plan.");
    };
    $("wp-reset").onclick = () => {
        if (!confirm("Discard changes made in this browser and reload plan.data.js?")) return;
        try { localStorage.removeItem(KEY); } catch (e) { }
        location.reload();
    };

    render();
}
