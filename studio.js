"use strict";
const $ = selector => document.querySelector(selector);
const paths = {
  spark: "M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 1v8m-4-4h8",
  moon: "M20.7 13.8A9 9 0 0 1 10.2 3.3a9 9 0 1 0 10.5 10.5Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5",
  plus: "M5 12h14M12 5v14", x: "M6 6l12 12M6 18 18 6",
  arrow: "M5 12h14m-7-7 7 7-7 7", down: "m6 9 6 6 6-6",
  check: "M4 12l5 5L20 6", done: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9M8 12l3 3 5-6",
  folder: "M2 7V5a1 1 0 0 1 1-1h6l3 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7h20",
  download: "M12 3v12M7 10l5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4",
  upload: "M12 15V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  filter: "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  clapper: "M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10L2 6l18-4 1 4L3 10M7 5l3 3m3-4 3 3",
  layers: "M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  expand: "M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5",
  pen: "M3 21l2-6L17 3q1-1 2 0l2 2q1 1 0 2L9 19l-6 2M15 5l4 4",
  more: "M5 12h.2M12 12h.2M19 12h.2",
  box: "M12 2l9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10M8 5l8 5",
  environment: "M1 20l9-16 5 9 3-5 5 12ZM7 10l3 2 3-2",
  audio: "M3 10v4M7 6v12M12 3v18M17 8v8M21 10v4",
  library: "M3 4v16M8 4v16M13 4v16M17 5l4 15",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
  copy: "M8 8h13v13H8ZM16 5V3H3v13h2",
  front: "M12 20V5M5 12l7-7 7 7", back: "M12 4v15M5 12l7 7 7-7",
  picture: "M3 4h18v16H3ZM3 17l5-5 4 4 4-6 5 7M9 8h.2",
  play: "M6 3l14 9-14 9Z",
  pause: "M8 5v14M16 5v14",
  muted: "M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6",
  sound: "M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14",
};
function icon(key) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="${key === "more" ? 3.6 : 1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
function esc(str) {
  return String(str).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function tool(action, symbol, label) {
  return `<button type="button" class="square" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}">${icon(symbol)}</button>`;
}
const kindNames = { object: "Object", configuration: "Configuration", environment: "Environment" };
const kindIcons = { object: "box", configuration: "layers", environment: "environment" };
let state, activeLayer, category = "object", filters = {}, timer;
let layoutMode = false;
const project = () => state.projects.find(p => p.id === state.current);
const scene = () => project().scenes.find(s => s.id === project().current);
const assetById = id => state.assets.find(a => a.id === id);
const assetFor = layer => assetById(layer.assetId);
const selected = () => scene().layers.find(l => l.id === activeLayer);

function bindAppearance() {
  const root = document.documentElement;
  const button = $("#appearance");
  function sync() {
    const dark = root.dataset.appearance === "graphite";
    button.innerHTML = icon(dark ? "sun" : "moon");
    button.title = dark ? "Switch to pearl" : "Switch to graphite";
    button.setAttribute("aria-label",button.title);
    $('meta[name="theme-color"]').content = dark ? "#141820" : "#e9eef5";
  }
  button.onclick = () => {
    const appearance = root.dataset.appearance === "graphite" ? "pearl" : "graphite";
    root.dataset.appearance = appearance;
    sync();
    try { localStorage.setItem("rush.appearance",appearance); }
    catch { /* Appearance still works for this session. */ }
  };
  sync();
}

function notify(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  timer = setTimeout(() => $("#toast").hidden = true, 3700);
}

let writes = Promise.resolve(), onlineStorage = true, pending = 0;
const unsaved = new Map();
function status() {
  const el = $("#status");
  el.classList.toggle("error", !onlineStorage);
  el.innerHTML = !onlineStorage ? "Unsaved · Export a backup" :
    pending ? "Saving…" : `${icon("done")} Saved locally`;
}
function persist(additions = new Map(), deletions = []) {
  dismissSeedConfirmation();
  clearDirectionUndo();
  for (const [id, file] of additions) unsaved.set(id, file);
  for (const id of deletions) unsaved.delete(id);
  state.revision++;
  const snapshot = structuredClone(state);
  pending++;
  status();
  writes = writes.then(async () => {
    if (!onlineStorage) return;
    await StorageDB.save(snapshot, additions, deletions);
    for (const id of additions.keys()) unsaved.delete(id);
  }).catch(error => {
    onlineStorage = false;
    notify(error.message || "Local storage failed. Export a backup before closing.");
  }).finally(() => {
    pending--;
    status();
  });
}
function fileData(id) {
  return unsaved.get(id) || StorageDB.readFile(id);
}
window.addEventListener("beforeunload", event => {
  if (pending || !onlineStorage) {
    event.preventDefault();
    event.returnValue = true;
  }
});

// Lazily resolve attachments and share blob URLs between the library and preview.
const urls = new Map();
function urlFor(id) {
  if (!urls.has(id)) {
    urls.set(id, Promise.resolve(fileData(id)).then(file => URL.createObjectURL(file)));
  }
  return urls.get(id);
}
function release(id) {
  urls.get(id)?.then(url => URL.revokeObjectURL(url)).catch(() => {});
  urls.delete(id);
}
function loadMedia(container) {
  for (const node of container.querySelectorAll("[data-media]")) {
    urlFor(node.dataset.media).then(url => {
      if (node.isConnected) node.src = url;
    }).catch(() => notify("An attachment could not be loaded."));
  }
}
function visual(a, controls = false) {
  if (a.art) return `<img alt="" src="${Artwork[a.art]}" draggable="false">`;
  const file = Rush.picture(a);
  if (!file) return icon(a.files.length ? "audio" : kindIcons[a.kind]);
  const source = `data-media="${esc(file.id)}"`;
  return file.type.startsWith("image/") ? `<img alt="" ${source} draggable="false">` :
    `<video ${controls?"controls":"muted"} playsinline preload="metadata" ${source}></video>`;
}
function inspirationHTML(guide, preview = false) {
  if (guide?.assetId) {
    const asset = assetFor(guide);
    return `<div class="inspiration" aria-label="${esc(asset.name)}">${visual(asset,!preview)}</div>`;
  }
  if (preview) return icon(guide?.text ? "pen" : "clapper");
  if (guide?.text) return `<div class="concept"><p>${esc(guide.text)}</p></div>`;
  return `<div class="empty">${icon("clapper")}<strong>Start your scene</strong>
    <span>Drop an image or video here, or start with a direction.</span></div>`;
}
function layersHTML(layers, edit) {
  return layers.map(l => {
    const a = assetFor(l);
    const label = esc(a.name);
    const style = a.kind === "environment" ? "" : `left:${l.x}%;top:${l.y}%;width:${l.width}%`;
    const element = edit ? "button" : "span";
    return `<${element} class="layer ${a.kind}" style="${style}" data-id="${l.id}" aria-label="${label}">${visual(a)}</${element}>`;
  }).join("");
}
function thumb(a) {
  if (a.kind !== "configuration") return visual(a);
  return `<span class="mini">${layersHTML(a.layers, false)}</span>`;
}
function library() {
  const query = $("#search").value.toLowerCase().trim();
  const filtered = state.assets.filter(a =>
    category === a.kind &&
    Object.entries(filters).every(([key,value]) => !value || a[key] === value) &&
    [a.name,a.klass,a.category,a.type,a.notes].join(" ").toLowerCase().includes(query));
  $("#filter").classList.toggle("active", Object.values(filters).some(Boolean));
  $("#reset").hidden = !Object.values(filters).some(Boolean);
  document.querySelectorAll("[data-kind]").forEach(b => b.setAttribute("aria-pressed", b.dataset.kind === category));
  $("#cards").innerHTML = filtered.map(a => {
    const used = scene().layers.some(l => l.assetId === a.id);
    const action = used && !layoutMode ? "Remove "+a.name+" from scene" : "Add "+a.name+" to scene";
    const caption = a.type || kindNames[a.kind];
    return `<article data-id="${a.id}">
      <button class="card" title="${esc(caption+" · "+action)}" aria-label="${esc(action)}" ${layoutMode?"":`aria-pressed="${used}"`}>
        <span class="thumb ${a.kind} ${a.art || ""} ${used?"used":""}">
          ${thumb(a)}
          ${used?`<span class="check">${icon("check")}</span>`:""}
        </span>
        <span class="asset-name">${icon(kindIcons[a.kind])}<strong class="${a.name.length > 11 ? "long" : ""}">${esc(a.name)}</strong></span>
      </button>
      ${tool("details","more","Edit "+a.name)}
    </article>`;
  }).join("") || `<p class="muted">No matching assets.</p>`;
  loadMedia($("#cards"));
}
function resetFilters() {
  filters = {};
  $("#search").value = "";
}
// The editor surround echoes the environment without changing the image or exports.
function lightWorkspace() {
  const image = $("#stage .environment img, #stage .inspiration img");
  const ambient = $("#ambient");
  const source = node => node?.dataset.media || node?.getAttribute("src");
  if (source(ambient.firstElementChild) === source(image)) return;
  ambient.replaceChildren();
  if (!image) return;
  ambient.append(image.cloneNode());
  loadMedia(ambient);
}
function render() {
  const p = project(), s = scene();
  document.title = p.name + " — Rush";
  $("#project-name").textContent = p.name;
  $("#scene-name").textContent = s.name;
  $("#number").textContent = "Scene " + String(p.scenes.indexOf(s)+1).padStart(2,"0");
  $("#scene-name").hidden = s.name === $("#number").textContent;
  $("#direction").value = s.direction;
  $("#config").disabled = !s.layers.length;
  $("#config").hidden = !layoutMode;
  $("#layout").setAttribute("aria-pressed",String(layoutMode));
  $("#layout").title = layoutMode ? "Return to inspiration" : "Edit local layout";
  $("#layout").setAttribute("aria-label",$("#layout").title);
  $("#layout").innerHTML = layoutMode ? icon("picture")+"<span>Inspiration</span>" : icon("layers")+"<span>Layout</span>";
  $("#inspire").hidden = layoutMode;
  const guide = Rush.inspiration(s,assetFor);
  $("#inspire span").textContent = guide ? "Inspiration" : "Choose inspiration";
  $("#inspire").title = guide?.assetId ? assetFor(guide).name+" · Change inspiration" : "Choose inspiration";
  const draft = Rush.inspirationOnly(s);
  $("#play").hidden = draft && !Rush.timeline(p).length;
  $("#play").setAttribute("aria-label",draft ? "Play full project" : "Play local layout");
  $("#runtime").textContent = draft ? "Play project" : "Play · "+Number(Motion.duration(s).toFixed(2))+"s";
  $("#stage").innerHTML = layoutMode ? layersHTML(s.layers,true) ||
    `<div class="empty">${icon("layers")}<strong>Local layout</strong><span>Choose an asset from the library.</span></div>` : inspirationHTML(guide);
  $("#chips").innerHTML = s.layers.map(l => {
    const a = assetFor(l);
    return `<div class="chip" data-id="${l.id}">
      <button data-action="pick" title="Select ${esc(a.name)}">
        <span class="chip-art ${a.art || ""}">${visual(a)}</span><span>${esc(a.name)}</span>
      </button>${tool("remove","x","Remove "+a.name)}</div>`;
  }).join("");
  lightWorkspace();
  loadMedia($("#stage"));
  loadMedia($("#chips"));
  library();
  select(activeLayer);
}
function select(id) {
  if (!layoutMode) id = undefined;
  activeLayer = id;
  const l = selected();
  document.querySelectorAll(".layer,.chip").forEach(node =>
    node.classList.toggle("active",node.dataset.id === id));
  const bar = $("#controls");
  bar.hidden = !l;
  if (!l) return;
  const a = assetFor(l);
  bar.innerHTML = `<button data-action="edit" title="View asset and media">${icon(a.files.length?"play":"pen")}<span>${esc(a.name)}</span></button>
    ${a.kind === "object" ? `
      <input aria-label="Object width" type="range" value="${l.width}" min="1" max="100">
      ${tool("back","back","Send backward")}${tool("front","front","Bring forward")}
      ${tool("copy","copy","Duplicate object")}` : ""}
    ${tool("remove","trash","Remove from scene")}${tool("close","x","Done")}`;
}
function changed(id, additions, deletions) {
  activeLayer = id;
  persist(additions, deletions);
  render();
}
function addToScene(asset) {
  const s = scene();
  if (!layoutMode && s.layers.some(l=>l.assetId===asset.id)) {
    s.layers = s.layers.filter(l=>l.assetId!==asset.id);
  } else {
    s.layers = Rush.addAsset(state.assets,s.layers,asset);
  }
  document.body.classList.remove("browsing");
  changed(asset.kind === "object" ? s.layers.at(-1).id : undefined);
  if (asset.kind === "configuration") notify("Configuration added as editable layers");
}
function action(key, id) {
  if (!key) return;
  const list = scene().layers;
  const i = list.findIndex(l => l.id === id);
  if (i < 0) return;
  const l = list[i];
  if (key === "edit" || (key === "pick" && !layoutMode)) return editAsset(assetFor(l));
  if (key === "pick") return select(id === activeLayer ? undefined : id);
  if (key === "close") return select();
  if (key === "remove") {
    list.splice(i,1);
    return changed();
  }
  if (key === "copy") {
    const copy = { ...structuredClone(l), id: Rush.uid(), x: l.x > 88 ? l.x-10 : l.x+10 };
    list.push(copy);
    return changed(copy.id);
  }
  const j = i + (key === "front" ? 1 : -1);
  if (list[j] && assetFor(list[j]).kind === "object") {
    [list[i],list[j]] = [list[j],list[i]];
    changed(id);
  }
}

const clamp = value => Math.max(0,Math.min(100,value));
function position(node,l,x,y) {
  l.x = clamp(x);
  l.y = clamp(y);
  node.style.left = l.x+"%";
  node.style.top = l.y+"%";
}
function bindStage() {
  const stage = $("#stage");
  let drag;
  stage.onpointerdown = e => {
    if (e.button !== 0 || drag) return;
    const node = e.target.closest(".object");
    if (!node) return select();
    select(node.dataset.id);
    const l = selected();
    node.setPointerCapture(e.pointerId);
    drag = { node, l, id: e.pointerId, x:l.x, y:l.y, startX:e.clientX, startY:e.clientY };
  };
  stage.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    position(drag.node,drag.l,drag.x+100*(e.clientX-drag.startX)/stage.clientWidth,
      drag.y+100*(e.clientY-drag.startY)/stage.clientHeight);
  };
  stage.onlostpointercapture = e => {
    if (drag?.id === e.pointerId) {
      if (drag.x !== drag.l.x || drag.y !== drag.l.y) persist();
      drag = undefined;
    }
  };
  stage.onclick = e => {
    if (e.detail === 0 && e.target.closest(".layer")) select(e.target.closest(".layer").dataset.id);
  };
  stage.onkeydown = e => {
    const node = e.target.closest(".object");
    if (!node) return;
    const deltas = { ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0] };
    if (e.key === "Delete") return action("remove",node.dataset.id);
    if (!Object.hasOwn(deltas,e.key)) return;
    e.preventDefault();
    select(node.dataset.id);
    const [dx,dy] = deltas[e.key], l = selected(), step = e.shiftKey ? 5 : 1;
    position(node,l,l.x+dx*step,l.y+dy*step);
    persist();
  };
  $("#controls").oninput = e => {
    selected().width = Number(e.target.value);
    $("#stage .active").style.width = selected().width+"%";
    persist();
  };
  $("#controls").onclick = e => action(e.target.closest("button")?.dataset.action,activeLayer);
  $("#chips").onclick = e => {
    const b = e.target.closest("button");
    if (b) action(b.dataset.action,b.closest(".chip").dataset.id);
  };
}
