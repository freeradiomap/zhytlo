"use strict";
/* Мапа «безхазяйного» житла.
   Дані: data/buildings.js, data/outlines.js і data/oblast.js, створені скриптами. Вручну не редагувати.
   Кольори й межі класів — у CLASSES, з них будуються і мапа, і легенда. */

const CLASSES = [
  { from: 1, label: "1", color: "#fcae91", r: 2.2 },
  { from: 2, label: "2–5", color: "#fb6a4a", r: 2.8 },
  { from: 6, label: "6–20", color: "#ef3b2c", r: 3.6 },
  { from: 21, label: "21–50", color: "#cb181d", r: 4.6 },
  { from: 51, label: "51–100", color: "#99000d", r: 5.8 },
  { from: 101, label: "понад 100", color: "#4d0008", r: 7.2 },
];
const STATUS = [ // порядок як у полі «c»
  ["виявлено", "#f4a08a"], ["на обліку", "#e2543f"], ["визнано «безхазяйним»", "#a50f15"],
  ["муніципальна власність", "#4d0008"], ["процедуру припинено", "#8b9399"], ["стадію не вказано", "#cfc4c1"],
];
const ROUGH = "#1552a0"; // приблизні адреси; той самий колір у style.css (--blue)
const OUTLINE_ZOOM = 13.5;
const REGION = [[36.54, 46.86], [39.1, 49.24]]; // уся Донецька область
const DATA = window.HOUSING, B = DATA.buildings;
const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat("uk-UA");
const small = () => matchMedia("(max-width: 760px)").matches;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function plural(n, one, few, many) {
  const a = n % 100, b = n % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}
const homes = (n) => plural(n, "помешкання", "помешкання", "помешкань");
const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const date = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const title = (b) => b.u || b.a;
// приблизні адреси однієї вулиці стоять в одній точці: pile(i) — усі, що лежать разом з i
const PILES = new Map();
B.forEach((b, i) => { if (b.t > 2) { const k = b.p.join(); PILES.has(k) ? PILES.get(k).push(i) : PILES.set(k, [i]); } });
const pile = (i) => (B[i].t > 2 ? PILES.get(B[i].p.join()) : [i]);
const sum = (ids) => ids.reduce((s, i) => s + B[i].n, 0);
const street = (b) => title(b).replace(/,[^,]*$/, "");
const pileName = (ids) => (new Set(ids.map((i) => street(B[i]))).size === 1 ? street(B[ids[0]]) : B[ids[0]].t === 4 ? "Вулиці не знайдено" : "Різні назви однієї вулиці");
const addresses = (n) => plural(n, "адреса", "адреси", "адрес");

/* ---------- Мапа ---------- */

const color = ["step", ["get", "n"], CLASSES[0].color, ...CLASSES.slice(1).flatMap((c) => [c.from, c.color])];
const radius = (k) => ["step", ["get", "n"], CLASSES[0].r * k, ...CLASSES.slice(1).flatMap((c) => [c.from, c.r * k])];
const point = (b, i) => ({ type: "Feature", id: i, properties: { i, n: b.n, o: b.o || 0 }, geometry: { type: "Point", coordinates: b.p } });
const collection = (features) => ({ type: "FeatureCollection", features });

const map = new maplibregl.Map({
  container: "map", style: "https://tiles.openfreemap.org/styles/positron",
  bounds: REGION, fitBoundsOptions: { padding: pad() }, minZoom: 6, maxZoom: 19, dragRotate: false, pitchWithRotate: false,
  maxBounds: [[33, 45], [42.5, 50.5]], attributionControl: { compact: true, customAttribution: "Контури будинків і межа області © OpenStreetMap" },
});
map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

function rhomb() {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 48;
  g.moveTo(24, 4); g.lineTo(44, 24); g.lineTo(24, 44); g.lineTo(4, 24); g.closePath();
  g.fillStyle = ROUGH; g.fill();
  g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = "#fff"; g.stroke();
  return g.getImageData(0, 0, 48, 48);
}

function pad() {
  const shut = $("panel").hidden;
  return small() ? { top: shut ? 70 : 190, bottom: 30, left: 20, right: 20 } : { top: 40, bottom: 40, left: shut ? 40 : 390, right: 40 };
}

map.once("load", () => { if (small()) document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"); });
map.on("error", (e) => console.error(e.error?.message || e));

map.on("style.load", () => {
  // підписи підкладки українською
  for (const l of map.getStyle().layers) {
    if (l.type === "symbol" && JSON.stringify(l.layout?.["text-field"] ?? "").includes("name")) {
      map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:uk"], ["get", "name"]]);
    }
  }
  map.addSource("points", { type: "geojson", data: collection(B.map(point).filter((_, i) => B[i].t < 3)) });
  map.addSource("rough", { type: "geojson", data: collection(B.map(point).filter((_, i) => B[i].t > 2)) });
  map.addSource("outlines", { type: "geojson", data: collection(window.OUTLINES.map(([i, ring]) => ({
    type: "Feature", id: i, properties: { i, n: B[i].n }, geometry: { type: "Polygon", coordinates: [ring] } }))) });
  map.addSource("communities", { type: "geojson", data: collection(DATA.communities.map((c) => ({
    type: "Feature", properties: { text: `${c.name}\n${nf.format(c.n)}`, n: c.n }, geometry: { type: "Point", coordinates: c.p } }))) });

  map.addSource("oblast", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: window.OBLAST } } });
  map.addLayer({ id: "oblast", type: "line", source: "oblast", maxzoom: 13, layout: { "line-join": "round", "line-cap": "round" }, paint: {
    "line-color": "#b3121d", "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.8, 10, 3],
    "line-opacity": ["interpolate", ["linear"], ["zoom"], 11, 1, 13, 0] } });

  // приблизні адреси: сині ромби, щоб не плутати з будинками
  map.addImage("rhomb", rhomb(), { pixelRatio: 2 });
  const grow = (k) => ["step", ["get", "n"], k, 6, k * 1.25, 21, k * 1.5];
  map.addLayer({ id: "rough", type: "symbol", source: "rough", layout: { visibility: "none", "symbol-sort-key": ["get", "n"],
    "icon-image": "rhomb", "icon-allow-overlap": true, "icon-ignore-placement": true,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 7, grow(0.42), 10, grow(0.6), 14, grow(0.95)] } });
  map.addLayer({ id: "outlines", type: "fill", source: "outlines", minzoom: OUTLINE_ZOOM, paint: { "fill-color": color } });
  map.addLayer({ id: "outlines-edge", type: "line", source: "outlines", minzoom: OUTLINE_ZOOM, paint: {
    "line-color": "#3b0006", "line-width": ["case", ["boolean", ["feature-state", "on"], false], 3, 0.7] } });
  map.addLayer({ id: "points", type: "circle", source: "points", maxzoom: OUTLINE_ZOOM,
    layout: { "circle-sort-key": ["get", "n"] }, paint: {
      "circle-color": color, "circle-stroke-color": "#fff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8, 0.3, 13, 1],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, radius(0.75), 10, radius(1), 13.5, radius(1.7)] } });
  // зблизька точками лишаються тільки будинки без контуру
  map.addLayer({ id: "no-outline", type: "circle", source: "points", minzoom: OUTLINE_ZOOM, filter: ["==", ["get", "o"], 0],
    paint: { "circle-color": color, "circle-radius": 8, "circle-stroke-color": "#3b0006", "circle-stroke-width": 1.2 } });
  map.addLayer({ id: "picked", type: "circle", source: "points", maxzoom: OUTLINE_ZOOM, filter: ["==", ["get", "i"], -1],
    paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 13, "circle-stroke-color": "#23191a", "circle-stroke-width": 2.5 } });
  map.addLayer({ id: "counts", type: "symbol", source: "points", minzoom: 15.3, filter: [">", ["get", "n"], 1],
    layout: { "text-field": ["to-string", ["get", "n"]], "text-font": ["Noto Sans Bold"], "text-size": 13, "symbol-sort-key": ["-", ["get", "n"]] },
    paint: { "text-color": "#3b0006", "text-halo-color": "#fff", "text-halo-width": 1.8 } });
  map.addLayer({ id: "communities", type: "symbol", source: "communities", maxzoom: 10.5,
    layout: { "text-field": ["get", "text"], "text-font": ["Noto Sans Bold"], "text-size": ["step", ["get", "n"], 12, 1000, 14, 10000, 17],
      "symbol-sort-key": ["-", ["get", "n"]], "text-variable-anchor": ["bottom", "left", "right", "top"], "text-radial-offset": 0.9, "text-justify": "auto" },
    paint: { "text-color": "#4d0008", "text-halo-color": "#fff", "text-halo-width": 2 } });
  // однакові підписи міст із підкладки заважали б нашим
  const ours = DATA.communities.map((c) => c.name.replace(/ \(.*/, "")).concat("Нікольське", "Чистякове");
  for (const id of ["label_city", "label_town", "label_village"]) {
    if (map.getLayer(id)) {
      const name = ["coalesce", ["get", "name:uk"], ["get", "name"]];
      map.setLayoutProperty(id, "text-field", ["step", ["zoom"], ["case", ["in", name, ["literal", ours]], "", name], 10.5, name]);
    }
  }
  $("rough").dispatchEvent(new Event("change"));
  fromHash();
});

const CLICKABLE = ["no-outline", "outlines", "points", "rough"];
function hit(e) {
  const s = matchMedia("(pointer: coarse)").matches ? 12 : 4, { x, y } = e.point;
  const layers = CLICKABLE.filter((l) => map.getLayer(l));
  const f = map.queryRenderedFeatures([[x - s, y - s], [x + s, y + s]], { layers });
  return f.length ? (map.queryRenderedFeatures(e.point, { layers })[0] || f[0]).properties.i : null;
}
map.on("click", (e) => {
  const i = hit(e);
  flat = "";
  if (i === null) return close();
  pile(i).length > 1 ? openPile(i) : open(i);
  // якщо картка закрила сам будинок, зсуваємо мапу
  const card = $("card").getBoundingClientRect(), { x, y } = e.point;
  if (small() ? y > card.top - 20 : x > card.left - 20 && y < card.bottom + 20) {
    map.panBy(small() ? [0, y - card.top / 2 - 100] : [x - card.left + 140, 0], { duration: calm() ? 0 : 500 });
  }
});
map.on("mousemove", (e) => {
  const i = hit(e), tip = $("tip");
  map.getCanvas().style.cursor = i === null ? "" : "pointer";
  tip.hidden = i === null || matchMedia("(pointer: coarse)").matches;
  if (tip.hidden) return;
  const all = pile(i), n = sum(all);
  tip.innerHTML = all.length > 1 ? `${esc(pileName(all))}<br><b>${all.length}</b> ${addresses(all.length)}, <b>${n}</b> ${homes(n)}`
    : `${esc(title(B[i]))}<br><b>${n}</b> ${homes(n)}`;
  tip.style.left = `${Math.min(Math.max(e.point.x, 130), innerWidth - 130)}px`;
  tip.style.top = `${e.point.y}px`;
});
map.on("mouseout", () => { $("tip").hidden = true; });

/* ---------- Картка будинку ---------- */

const PLACE_NOTE = {
  1: "Точного номера немає в OpenStreetMap, тому показано сусідній основний будинок.",
  2: "Будинку немає в OpenStreetMap, тому місце обчислено за сусідніми номерами.",
  3: "Відома лише вулиця. Точка стоїть посередині вулиці, а не на будинку.",
  4: "Вулицю не знайдено. Точка показує лише населений пункт.",
};
let current = null, shown = 8, flat = "";

function open(i, { fly = false } = {}) {
  mark(i);
  shown = 8;
  render();
  showCard(`#${B[i].id}`);
  if (fly) {
    if (B[i].t > 2 && !$("rough").checked) { $("rough").checked = true; $("rough").dispatchEvent(new Event("change")); }
    const p = small() ? { top: $("panel").hidden ? 60 : 150, bottom: innerHeight * 0.5, left: 0, right: 0 } : { top: 0, bottom: 0, left: $("panel").hidden ? 0 : 360, right: 380 };
    map.flyTo({ center: B[i].p, zoom: B[i].t > 2 ? 14 : 16.5, padding: p, duration: calm() ? 0 : 1600 });
  }
}

function showCard(hash) {
  const card = $("card");
  card.hidden = false;
  card.scrollTop = 0;
  card.focus({ preventScroll: true });
  fold(false);
  history.replaceState(null, "", hash || location.pathname + location.search);
}

// список усіх адрес, що стоять в одній точці
function openPile(i) {
  const ids = [...pile(i)].sort((x, y) => title(B[x]).localeCompare(title(B[y]), "uk", { numeric: true }));
  const b = B[i], n = sum(ids), names = ids.map((k) => title(B[k]).toLowerCase());
  const twin = (k) => names.filter((x) => x === title(B[k]).toLowerCase()).length > 1; // схожі підписи розрізняємо записом зі списку
  mark(null);
  $("card").innerHTML = `
    <button class="x" type="button" aria-label="Закрити картку">×</button>
    <h2>${esc(pileName(ids))}</h2>
    <p class="sub">${esc(DATA.communities[b.g].name)}${b.t === 4 && b.s ? `. Населений пункт у списках: ${esc(b.s)}` : ""}</p>
    <p class="count"><strong>${nf.format(n)}</strong> ${homes(n)} у списках</p>
    <p class="note">${b.t === 4 ? "Цих вулиць немає в OpenStreetMap, тому адреси стоять в одній точці населеного пункту." : "Місце будинків невідоме, тому всі ці адреси стоять в одній точці посередині вулиці."}</p>
    <h3>Адреси: ${ids.length}</h3>
    <ul class="places pile">${ids.map((k) => `<li><button type="button" data-i="${k}"><span>${esc(title(B[k]))}${
      title(B[k]).includes(",") ? "" : " (без номера будинку)"}${twin(k) ? `<small>У списках: ${esc(B[k].a)}</small>` : ""}</span><span aria-label="${B[k].n} ${homes(B[k].n)}">${nf.format(B[k].n)}</span></button></li>`).join("")}</ul>`;
  $("card").querySelector(".x").onclick = close;
  $("card").querySelector(".pile").onclick = (e) => { const t = e.target.closest("button"); if (t) { flat = ""; open(+t.dataset.i); } };
  showCard("");
}

function mark(i) {
  if (current !== null && map.getSource("outlines")) map.removeFeatureState({ source: "outlines", id: current });
  current = i;
  if (!map.getLayer("picked")) return;
  map.setFilter("picked", ["==", ["get", "i"], i ?? -1]);
  if (i !== null) map.setFeatureState({ source: "outlines", id: i }, { on: true });
}

function close() {
  mark(null);
  $("card").hidden = true;
  history.replaceState(null, "", location.pathname + location.search);
}

// номери квартир; якщо в пошуку вказали квартиру, відповідаємо саме про неї
function flats(b) {
  if (!b.k) return "";
  const all = b.k.split(", "), mine = flat && all.find((k) => norm(k) === flat);
  const ended = new Set((b.e || "").split(", "));
  const answer = !flat ? "" : mine ? `<p class="note"><b>Квартира ${esc(mine)} є у списках.</b>${ended.has(mine) ? " За останньою публікацією, процедуру щодо неї припинено." : ""}</p>`
    : `<p class="note">Квартири ${esc(flat)} у зібраних списках немає. Це не доводить, що її не оголошували «безхазяйною».</p>`;
  return `${answer}<h3>Номери квартир</h3><p class="flats">${all.map((k) => { const t = ended.has(k) ? `<s>${esc(k)}</s>` : esc(k); return k === mine ? `<mark>${t}</mark>` : t; }).join(", ")}</p>${
    b.e ? `<p class="hint">Закреслено ті, щодо яких процедуру припинено.</p>` : ""}`;
}

function render() {
  const b = B[current], place = DATA.communities[b.g].name;
  const parts = b.c.map((n, k) => ({ n, name: STATUS[k][0], color: STATUS[k][1] })).filter((s) => s.n);
  const pubs = [...b.q].sort((x, y) => (y[0] || "0").localeCompare(x[0] || "0"));
  const signers = [...new Set(b.q.map((q) => DATA.sources[q[3]][3]).filter(Boolean))];
  const first = b.d ? date(b.d) : b.r ? `не пізніше ${date(b.r)}` : "невідома";
  $("card").innerHTML = `
    <button class="x" type="button" aria-label="Закрити картку">×</button>
    ${pile(current).length > 1 ? `<button class="link back" type="button" id="back">← Усі адреси тут: ${pile(current).length}</button>` : ""}
    <h2>${esc(title(b))}</h2>
    <p class="sub">${esc(place)}${b.u ? `. У списках: ${esc(b.a)}` : ""}</p>
    <p class="count"><strong>${nf.format(b.n)}</strong> ${homes(b.n)} у списках</p>
    <div class="bar" aria-hidden="true">${parts.map((s) => `<i style="flex:${s.n};background:${s.color}"></i>`).join("")}</div>
    <ul class="stages">${parts.map((s) => `<li><i style="background:${s.color}"></i><span>${s.name}</span><span>${nf.format(s.n)}</span></li>`).join("")}</ul>
    ${flats(b)}
    <dl>
      <div><dt>Перша публікація</dt><dd>${first}</dd></div>
      <div><dt>Хто підписав постанови</dt><dd>${signers.length ? signers.map(esc).join("<br>") : "у зібраних документах не вказано"}</dd></div>
    </dl>
    ${PLACE_NOTE[b.t] ? `<p class="note">${PLACE_NOTE[b.t]}</p>` : ""}
    <h3>Джерела: ${pubs.length}</h3>
    <ul class="pubs">${pubs.slice(0, shown).map(([d, s, n, k]) => {
      const [url, who, num, signer] = DATA.sources[k];
      return `<li><time>${d ? date(d) : "Без дати"}</time>: ${esc(DATA.stages[s])}${n ? `, ${n}&nbsp;кв.` : ""}
        <p>${num ? `Постанова № ${esc(num)}${signer ? `, ${esc(signer)}` : ""}. ` : ""}<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(who)}</a></p></li>`; }).join("")}</ul>
    ${pubs.length > shown ? `<button class="link" type="button" id="all">Показати ще ${pubs.length - shown}</button>` : ""}`;
  $("card").querySelector(".x").onclick = close;
  if ($("back")) $("back").onclick = () => openPile(current);
  if ($("all")) $("all").onclick = () => { shown = Infinity; render(); };
}

/* ---------- Пошук ---------- */

const TYPES = new Set("вулиця вул улица ул проспект просп пр пркт бульвар бульв бул б провулок пров переулок пер площа площадь пл проїзд проезд шосе шоссе будинок буд дом д місто м город г мкр мікрорайон микрорайон квартал квл".split(" "));
// українське й російське написання зводяться до одного
const norm = (s) => s.toLowerCase().replace(/[''ʼ`"«»]/g, "").replace(/ё|є|э/g, "е").replace(/[іїы]/g, "и").replace(/ґ/g, "г").replace(/[ьъ]/g, "");
const words = (s) => norm(s).replace(/(\d)\s*[-–]\s*(\d)/g, "$1-$2").split(/[\s,.;()]+/).filter(Boolean);
const TYPES_N = new Set([...TYPES].map(norm));
// «Шевченка» знаходить і «Шевченко»: порівнюємо без кінцевих голосних
const stem = (w) => (w.length > 4 ? w.replace(/[аоуеиюяй]+$/, "") : w);
const INDEX = B.map((b) => {
  const w = words([b.a, b.u, b.x, DATA.communities[b.g].name, b.s].filter(Boolean).join(" "));
  const house = (t) => (t || "").split(",").pop().trim();
  return { w: [...new Set(w)], h: new Set([house(b.a), house(b.u)].filter(Boolean).map(norm)) };
});

function find(q) {
  let qs = words(q);
  const kept = qs.filter((w) => !TYPES_N.has(w));
  if (kept.length) qs = kept;
  if (!qs.length || qs.join("").length < 2) return null;
  const out = [];
  INDEX.forEach((x, i) => {
    let score = 0;
    for (const w of qs) {
      if (/^\d/.test(w)) {
        if (x.h.has(w)) score += 6; else if ([...x.h].some((h) => h.startsWith(w) && !/^\d/.test(h.slice(w.length)))) score += 3;
        else if (x.w.includes(w)) score += 2; else return;
      } else if (x.w.includes(w)) score += 3; else if (x.w.some((y) => y.startsWith(w))) score += 2;
      else if (stem(w).length > 3 && x.w.some((y) => stem(y) === stem(w))) score += 1; else return;
    }
    out.push([score, B[i].n, i]);
  });
  return out.sort((a, b) => b[0] - a[0] || b[1] - a[1]).map((x) => x[2]);
}

const q = $("q"), list = $("results");
let found = [], active = -1;
const FLAT = /[\s,]*(?:квартира|кв)[.\s]*(\d[^\s,]*)\s*$/i; // «Казанцева 31, кв. 5»
function search() {
  flat = norm(q.value.match(FLAT)?.[1] || "");
  const r = find(q.value.replace(FLAT, ""));
  $("clear").hidden = !q.value;
  found = (r || []).slice(0, 30);
  active = found.length ? 0 : -1;
  list.innerHTML = found.map((i, k) => `<li role="option" id="r${k}" data-k="${k}" aria-selected="${k === active}">
    <b>${esc(title(B[i]))}</b><small>${esc([DATA.communities[B[i].g].name, B[i].u && B[i].a].filter(Boolean).join(" · "))}</small>
    <span class="n" aria-label="${B[i].n} ${homes(B[i].n)}">${nf.format(B[i].n)}</span></li>`).join("");
  show(found.length > 0);
  $("empty").hidden = !(r && !r.length);
}
function show(on) {
  list.hidden = !on;
  q.setAttribute("aria-expanded", on);
  on && active >= 0 ? q.setAttribute("aria-activedescendant", `r${active}`) : q.removeAttribute("aria-activedescendant");
}
function choose(k) {
  if (!found.length) return;
  const i = found[k];
  q.value = title(B[i]);
  show(false);
  if (small()) q.blur();
  open(i, { fly: true });
}
q.addEventListener("input", search);
q.addEventListener("focus", () => { if (q.value && found.length) show(true); });
q.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { list.hidden ? clear() : show(false); return; }
  if (list.hidden || !found.length) return;
  if (e.key === "Enter") { e.preventDefault(); choose(active); return; }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  list.children[active]?.setAttribute("aria-selected", "false");
  active = (active + step + found.length) % found.length;
  list.children[active].setAttribute("aria-selected", "true");
  list.children[active].scrollIntoView({ block: "nearest" });
  show(true);
});
list.addEventListener("mousedown", (e) => e.preventDefault());
list.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) choose(+li.dataset.k); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".search")) show(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && e.target !== q) close(); });
function clear() { q.value = ""; search(); q.focus(); }
$("clear").onclick = clear;

/* ---------- Панель ---------- */

const total = DATA.total;
const roughTotal = B.reduce((s, b) => s + (b.t > 2 ? b.n : 0), 0);
$("total").textContent = nf.format(total);
$("totalWord").textContent = homes(total);
$("roughN").textContent = `${nf.format(roughTotal)} ${homes(roughTotal)}`;
$("updated").textContent = date(DATA.updated);
$("legend").innerHTML = CLASSES.map((c) => `<li><i style="background:${c.color}"></i>${c.label.replace("понад ", ">")}</li>`).join("");
$("rough").addEventListener("change", (e) => {
  if (map.getLayer("rough")) map.setLayoutProperty("rough", "visibility", e.target.checked ? "visible" : "none");
});
$("places").innerHTML = DATA.communities.map((c, i) => [c, i]).sort((a, b) => b[0].n - a[0].n)
  .map(([c, i]) => `<li><button type="button" data-i="${i}"><span>${esc(c.name)}</span><span>${nf.format(c.n)}</span></button></li>`).join("");
$("places").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const c = DATA.communities[b.dataset.i];
  if (c.m < c.n / 2 && !$("rough").checked) { $("rough").checked = true; $("rough").dispatchEvent(new Event("change")); }
  close();
  fold(false);
  map.flyTo({ center: c.p, zoom: 11.7, padding: pad(), duration: calm() ? 0 : 1400 });
});
// панель можна закрити, щоб бачити всю мапу
function panel(on) {
  $("panel").hidden = !on;
  $("reopen").hidden = on;
  (on ? q : $("reopen")).focus({ preventScroll: true }); // «Знайти адресу» одразу ставить курсор у пошук
}
$("hide").onclick = () => panel(false);
$("reopen").onclick = () => panel(true);

// на телефоні легенда й громади сховані за кнопкою
function fold(on) {
  $("panel").classList.toggle("open", on);
  $("toggle").textContent = on ? "Згорнути" : "Легенда, громади, джерела";
  $("toggle").setAttribute("aria-expanded", on);
}
$("toggle").onclick = () => fold(!$("panel").classList.contains("open"));

function fromHash() {
  const id = decodeURIComponent(location.hash.slice(1)), i = id ? B.findIndex((b) => b.id === id) : -1;
  if (i >= 0) open(i, { fly: true });
}
addEventListener("hashchange", fromHash);
