"use strict";
const dialog = $("dialog");
dialog.addEventListener("close", () => {
  if (!dialog.open) releasePlayback();
  dialog.querySelectorAll("audio,video").forEach(player => player.pause());
});
function show(title, body, submitText, onSave) {
  dismissSeedConfirmation();
  $("#stage video")?.pause();
  releasePlayback();
  dialog.innerHTML = `<form>
    <div class="row"><h2 id="modal-title">${esc(title)}</h2><span class="spacer"></span>${tool("close","x","Close")}</div>
    ${body}<div id="problem" role="alert"></div>
    ${submitText?`<div class="row actions"><span class="spacer"></span>
      <button type="button" data-action="close">Cancel</button>
      <button class="primary">${esc(submitText)}</button></div>`:""}
    </form>`;
  dialog.querySelectorAll("[data-action=close]").forEach(b => b.onclick = () => dialog.close());
  dialog.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    if (!onSave) return;
    const form = event.target;
    if (form.ariaBusy === "true") return;
    form.ariaBusy = "true";
    try {
      await onSave(new FormData(form));
      if (form.isConnected) dialog.close();
    } catch (err) {
      if (form.isConnected) $("#problem").textContent = err.message;
      else notify(err.message);
    } finally { form.ariaBusy = "false"; }
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector("input:not([type=file])")?.focus();
  loadMedia(dialog);
}
function field(label, name, value = "", required = false) {
  return `<label>${label}<input name="${name}" value="${esc(value)}" ${required?'required pattern=".*\\S.*"':""} maxlength="120" autocomplete="off"></label>`;
}
function choice(label,name,list,value) {
  return `<label>${label}<select name="${name}">${list.map(([k,v])=>
    `<option value="${esc(k)}" ${value===k?"selected":""}>${esc(v)}</option>`).join("")}</select></label>`;
}
function confirmRemoval(name, note, remove) {
  show("Delete “"+name+"”?",`<p>${esc(note)} This cannot be undone.</p>`,"Delete", remove);
  $("dialog .primary").className = "danger";
}
// Only materialize the scene thumbnails currently visible in a long list.
let previews;
dialog.addEventListener("close", () => previews?.disconnect());
function showPreviews(list, scenes) {
  previews?.disconnect();
  previews = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      const item = list[Number(target.closest("[data-index]").dataset.index)];
      const shot = scenes ? item : item.scenes.find(s => s.id === item.current);
      const guide = Rush.inspiration(shot,assetFor);
      target.innerHTML = guide && !layoutMode ? inspirationHTML(guide,true) :
        layersHTML(shot.layers,false) || icon("clapper");
      loadMedia(target);
      previews.unobserve(target);
    }
  },{root:dialog});
  dialog.querySelectorAll(".shot").forEach(node => previews.observe(node));
}
function manage(scenes) {
  const container = scenes ? project() : state;
  const list = scenes ? container.scenes : container.projects;
  const type = scenes ? "scene" : "project";
  show(scenes?"Scenes":"Projects",`
    <div class="entries">${list.map((item,i)=>`
      <div class="row ${item.id===container.current?"current":""}" data-index="${i}">
        <button type="button" data-action="open">
          <span class="shot" aria-hidden="true"></span>
          <span class="entry-name"><small>${scenes ? "Scene "+String(i+1).padStart(2,"0")+" · "+Number(Motion.duration(item).toFixed(2))+"s" :
            item.scenes.length + (item.scenes.length === 1 ? " scene" : " scenes")}</small>${esc(item.name)}</span>
        </button>
        ${scenes && i>0 ? tool("up","front","Move earlier"):""}
        ${scenes && i<list.length-1 ? tool("down","back","Move later"):""}
        ${tool("rename","pen","Rename "+item.name)}${tool("duplicate","copy","Duplicate "+item.name)}
        ${list.length>1?tool("delete","trash","Delete "+item.name):""}
      </div>`).join("")}</div>
    <div class="row">
      ${scenes?"":`<button type="button" class="outlined" id="import">${icon("upload")}Import</button>`}
      <span class="spacer"></span>
      <button type="button" class="primary" id="create">${icon("plus")}New ${type}</button>
    </div>`);
  showPreviews(list,scenes);
  $("#create").onclick = () => create(scenes);
  if (!scenes) $("#import").onclick = importBackup;
  $(".entries").onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    const index = Number(b.closest("[data-index]").dataset.index);
    const item = list[index];
    switch (b.dataset.action) {
      case "open":
        container.current = item.id;
        break;
      case "rename":
        return show("Rename "+type,field("Name","name",item.name,true),"Save",form=>{
          item.name = form.get("name").trim();
          changed();
        });
      case "delete":
        return confirmRemoval(item.name,scenes?"This removes the scene.":"This removes all scenes in this project. Library assets stay available.",()=>{
          list.splice(index,1);
          if (container.current === item.id) container.current = list[0].id;
          changed();
        });
      case "duplicate": {
        const copy = s => ({ ...structuredClone(s), id:Rush.uid(), layers:Rush.copyLayers(s.layers) });
        const clone = scenes ? copy(item) : { ...item,id:Rush.uid(),scenes:item.scenes.map(copy) };
        if (!scenes) clone.current = clone.scenes[item.scenes.findIndex(s=>s.id===item.current)].id;
        clone.name += " copy";
        list.splice(index+1,0,clone);
        container.current = clone.id;
        break;
      }
      default: {
        const j = index + (b.dataset.action === "up"? -1 : 1);
        [list[j],list[index]] = [list[index],list[j]];
        changed();
        return manage(true);
      }
    }
    dialog.close();
    changed();
  };
}
// Take a snapshot of the source choice. Renaming, editing or removing the
// source scene later cannot break a chain of scenes or introduce cycles.
function sceneSource(s) {
  const guide = Rush.inspiration(s,assetFor);
  if (guide) return {...guide};
  const text = s.direction.trim();
  if (text) return {text:text.slice(0,1000)};
  const layer = s.layers.find(l=>Rush.hasVisual(assetFor(l)));
  return layer ? {assetId:layer.assetId} : null;
}
function importInspiration(file) {
  if (!file?.size || !Rush.mediaTypes.test(file.type) || file.type.startsWith("audio/"))
    throw Error("Choose an image or video. Add audio through the library.");
  const media = {id:Rush.uid(),name:file.name,type:file.type,size:file.size};
  const asset = {id:Rush.uid(),name:file.name.replace(/\.[^.]+$/,"").trim() || "Inspiration",
    kind:"environment",klass:"Inspiration",category:"",type:"",notes:"",files:[media]};
  state.assets.unshift(asset);
  scene().inspiration = {assetId:asset.id};
  changed(undefined,new Map([[media.id,file]]));
}
function chooseInspiration() {
  const s = scene(), guides = new Map();
  const option = (key,label,guide) => {
    guides.set(key,guide);
    return `<option value="${esc(key)}">${esc(label)}</option>`;
  };
  const scenes = project().scenes.map((item,i)=>{
    const guide = sceneSource(item);
    return item!==s && guide ? option("scene-"+i,item.name,guide) : "";
  }).join("");
  const assets = state.assets.filter(Rush.hasVisual).map(a=>
    option("asset-"+a.id,a.name,{assetId:a.id})).join("");
  const current = s.inspiration;
  show("Scene inspiration",`
    <label>Source<select name="source">
      <option value="upload">Upload an image or video</option>
      <option value="idea">Write an idea</option>
      <option value="auto">Use the selected environment</option>
      <option value="none">None</option>
      ${scenes?`<optgroup label="Scenes">${scenes}</optgroup>`:""}
      ${assets?`<optgroup label="Library">${assets}</optgroup>`:""}
    </select></label>
    <label id="guide-upload" hidden>Image or video<input name="media" type="file" accept="image/*,video/*"></label>
    <label id="guide-idea" hidden>Inspiration<textarea name="idea" rows="4" maxlength="1000"
      placeholder="A quiet lakeside at dusk, warm light fading into mist…">${esc(current?.text || "")}</textarea></label>
    <div id="guide-preview" hidden></div>
    <small>Seedance uses this for mood and continuity. Describe the action in Scene direction.</small>`,
    "Save",form=>{
      const choice = form.get("source");
      if (choice==="upload") return importInspiration(form.get("media"));
      if (choice==="auto") delete s.inspiration;
      else if (choice==="idea") {
        const text = form.get("idea").trim();
        if (!text) throw Error("Write an idea or choose another source.");
        s.inspiration = {text};
      } else s.inspiration = guides.get(choice) || null;
      changed();
    });
  const source = $("dialog [name=source]"), preview = $("#guide-preview");
  source.value = current?.assetId ? "asset-"+current.assetId : current?.text ? "idea" :
    current===null ? "none" : Rush.inspiration(s,assetFor) ? "auto" : "upload";
  source.onchange = ()=>{
    $("#guide-upload").hidden = source.value!=="upload";
    $("#guide-idea").hidden = source.value!=="idea";
    const guide = source.value==="auto" ? Rush.inspiration({layers:s.layers},assetFor) : guides.get(source.value);
    preview.hidden = !guide;
    preview.innerHTML = guide?.text ? `<p>${esc(guide.text)}</p>` : guide ? inspirationHTML(guide) : "";
    loadMedia(preview);
  };
  source.onchange();
}
function create(scenes) {
  const name = scenes ? "Scene "+String(project().scenes.indexOf(scene())+2).padStart(2,"0") : "Untitled project";
  show(scenes?"New scene":"New project", field("Name","name",name,true)+
    (scenes && sceneSource(scene())?`<label class="row"><input type="checkbox" name="inspire">Use this scene as inspiration</label>`:"")+
    (scenes?`<label class="row"><input type="checkbox" name="continue">Keep the current arrangement</label>`:""),
    scenes?"Create scene":"Create project",form=>{
      const title = form.get("name").trim();
      if (scenes) {
        const p = project();
        const next = Rush.scene(title,form.has("continue") ? Rush.copyLayers(scene().layers) : []);
        if (form.has("inspire")) {
          next.inspiration = sceneSource(scene());
          layoutMode = false;
        }
        if (form.has("continue")) {
          next.duration = Motion.duration(scene());
          next.camera = structuredClone(scene().camera || []);
        }
        p.scenes.splice(p.scenes.indexOf(scene())+1,0,next);
        p.current = next.id;
      } else {
        const p = Rush.project(title);
        state.projects.push(p);
        state.current = p.id;
      }
      changed();
    });
  $("dialog input").select();
}
const taxonomy = [["klass","Class"],["category","Category"],["type","Type"]];
function filterLibrary() {
  const options = taxonomy.map(([key,label]) => {
    const all = [...new Set(state.assets.map(a=>a[key]).filter(Boolean))].sort();
    return choice(label,key,[["","Any"], ...all.map(v=>[v,v])],filters[key]);
  }).join("");
  show("Filter library",options,"Apply filters",form=>{
    filters = Object.fromEntries(form);
    library();
  });
}
function player(f) {
  const attrs = `data-media="${esc(f.id)}" aria-label="${esc(f.name)}"`;
  if (f.type.startsWith("image/")) return `<img ${attrs} alt="">`;
  const tag = f.type.startsWith("video/") ? "video" : "audio";
  return `<${tag} ${attrs} controls preload="metadata"></${tag}>`;
}
function editAsset(existing, config = false) {
  const a = existing || { id:Rush.uid(), kind:config?"configuration":"object", notes:"", files:[] };
  const group = a.kind === "configuration";
  const layers = existing ? a.layers : scene().layers;
  const kinds = [["object","Object"],["environment","Environment"]];
  const media = a.files.map((f,i)=>`<div class="attachment">${player(f)}
    <label class="row"><input type="checkbox" name="remove-${i}">Remove ${esc(f.name)}</label></div>`).join("");
  const locks = Rush.uses(state,a.id);
  show(existing?"Edit "+kindNames[a.kind].toLowerCase():group?"Save configuration":"Add asset",`
    ${field("Name","name",a.name,true)}
    ${existing || group ? "" : choice("Kind","kind",kinds,category==="environment"?category:a.kind)}
    <div class="fields">${taxonomy.map(([key,label])=>field(label,key,a[key])).join("")}</div>
    <label>Notes<textarea name="notes" rows="2" placeholder="Appearance, sound or behavior…">${esc(a.notes)}</textarea></label>
    ${group ? `<p>${layers.length} layers · Adding this configuration creates independent copies of its layers.</p>` :
      `${media}
       <label>Attach images, audio or video
       <input name="files" type="file" multiple accept="image/*,audio/*,video/*"></label>
       <small>${a.art?"The original artwork stays on the canvas.":"The first image or video appears on the canvas."} Play attachments here.</small>`}
    ${existing ? `<button type="button" id="delete-asset" class="danger-link" ${locks.length?"disabled":""}>${icon("trash")}Delete from library</button>
      ${locks.length?`<small>In use by ${locks.length} scene(s) or configuration(s). Remove all uses before deleting.</small>`:""}`:""}
    `,existing?"Save changes":group?"Save configuration":"Add asset",form=>{
      const files = form.getAll("files").filter(f=>f.name);
      for (const f of files) {
        if (!Rush.mediaTypes.test(f.type) || !f.size)
          throw Error("Unsupported or empty media file: "+f.name);
      }
      const add = new Map(), drop = [];
      const item = { ...a, name:form.get("name").trim(), notes:form.get("notes").trim(),
        kind:form.get("kind") || a.kind };
      for (const [key] of taxonomy) item[key] = form.get(key).trim();
      if (group) item.layers = Rush.copyLayers(layers);
      item.files = a.files.filter((f,i)=>{
        if (!form.has("remove-"+i)) return true;
        drop.push(f.id);
        return false;
      });
      for (const f of files) {
        const id = Rush.uid();
        add.set(id, f);
        item.files.push({id, name:f.name, type:f.type, size:f.size});
      }
      if (!Rush.hasVisual(item) && locks.some(s=>s.inspiration?.assetId===a.id))
        throw Error("Choose another inspiration in the scenes using this asset before removing its last visual.");
      drop.forEach(release);
      if (existing) Object.assign(a,item);
      else {
        state.assets.unshift(item);
        category = item.kind;
        resetFilters();
        $("#cards").scrollTop = 0;
      }
      changed(activeLayer,add,drop);
      notify(existing?"Changes applied across the library":"Added to library");
    });
  if (existing) $("#delete-asset").onclick = () => confirmRemoval(a.name,"All attached media will also be removed.",()=>{
    state.assets.splice(state.assets.indexOf(a),1);
    const ids = a.files.map(f=>f.id);
    ids.forEach(release);
    changed(undefined,new Map(),ids);
  });
  const files = $("dialog [name=files]");
  if (files) files.onchange = () => {
    const name = $("dialog [name=name]");
    if (!name.value.trim()) name.value = files.files[0]?.name.replace(/\.[^.]+$/,"") || "";
  };
}

function importBackup() {
  show("Import a backup",`<p>Projects and assets will be added as new copies. Your existing work stays in place.</p>
    <label>Rush file<input required type="file" name="backup" accept=".rush"></label>`,"Import",async form=>{
    const { data, files } = await Rush.unpack(form.get("backup"));
    state.assets.unshift(...data.assets);
    state.projects.push(...data.projects);
    state.current = data.current;
    resetFilters();
    changed(undefined,files);
    notify("Imported "+data.projects.length+" project(s)");
  });
}
function download(blob,name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[<>:"/\\|?*]/g,"-");
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
async function still() {
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  for (const l of scene().layers) {
    const a = assetFor(l);
    const file = a.files.find(f=>!f.type.startsWith("audio/"));
    if (!a.art && !file) continue;
    const image = new Image();
    if (!a.art && file.type.startsWith("video/")) {
      throw Error("Still export supports images only. Use a project backup to include video.");
    }
    image.src = a.art ? Artwork[a.art] : await urlFor(file.id);
    await image.decode();
    const env = a.kind === "environment";
    const width = env ? Math.max(1920,1080*image.naturalWidth/image.naturalHeight) : 19.2*l.width;
    const height = width*image.naturalHeight/image.naturalWidth;
    ctx.drawImage(image,(env?960:l.x*19.2)-width/2,(env?540:l.y*10.8)-height/2,width,height);
  }
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Image export failed"))));
}
function exportDialog() {
  const shots = Rush.timeline(project()), draft = Rush.inspirationOnly(scene());
  show("Export",`
    <label class="option"><input type="radio" name="mode" value="project" checked>
      <span>Current project · .rush<small>All scenes, directions and the assets they use.</small></span></label>
    <label class="option"><input type="radio" name="mode" value="full">
      <span>Workspace backup · .rush<small>All projects, library assets, configurations and media.</small></span></label>
    <label class="option" ${draft?"hidden":""}><input type="radio" name="mode" value="scene-video">
      <span>Scene video · .webm<small>720p · ${timecode(Motion.duration(scene()))} · Includes clip audio.</small></span></label>
    <label class="option" ${shots.length?"":"hidden"}><input type="radio" name="mode" value="project-video">
      <span>Project video · .webm<small>${shots.length===project().scenes.length?"All scenes in order":"Skips inspiration-only drafts"} · ${timecode(shots.reduce((t,s)=>t+Motion.duration(s),0))} · Records in real time.</small></span></label>
    <label class="option" ${draft?"hidden":""}><input type="radio" name="mode" value="png">
      <span>Scene image · .png<small>1920 × 1080 still. Includes image layers only.</small></span></label>`,
    "Export",async form=>{
      const mode = form.get("mode");
      if (mode==="scene-video" || mode==="project-video") return exportMovie(mode==="project-video");
      if (mode==="png") return download(await still(),scene().name+".png");
      const all = mode==="full";
      const data = structuredClone(all?state:Rush.projectOnly(state));
      download(await Rush.archive(data,fileData),(all?"Rush workspace":project().name)+".rush");
    });
}

function expand() {
  dismissSeedConfirmation();
  document.body.classList.toggle("expanded");
  const expanded = document.body.classList.contains("expanded");
  const b = $("#expand");
  b.title = expanded?"Exit expanded preview":"Expand preview";
  b.setAttribute("aria-label",b.title);
  b.innerHTML = icon(expanded?"x":"expand");
  select();
}
async function boot() {
  bindAppearance();
  document.querySelectorAll("[data-icon]").forEach(el=>el.outerHTML=icon(el.dataset.icon));
  try {
    const stored = await StorageDB.open();
    state = stored ? Rush.validate(stored) : Rush.demo();
    if (!stored) persist();
  } catch {
    onlineStorage = false;
    state = Rush.demo();
    notify("Cannot open local storage. Work is temporary until you export a backup.");
  }
  $("#search").oninput = library;
  $("nav").onclick = e => {
    if (e.target.dataset.kind === undefined) return;
    category = e.target.dataset.kind;
    library();
    $("#cards").scrollTop = 0;
  };
  $("#cards").onclick = e => {
    const item = e.target.closest("article");
    if (!item) return;
    const a = assetById(item.dataset.id);
    if (e.target.closest("[data-action=details]")) editAsset(a);
    else addToScene(a);
  };
  $("#projects").onclick = () => manage(false);
  $("#scenes").onclick = () => manage(true);
  $("#play").onclick = () => playback(Rush.inspirationOnly(scene()));
  $("#layout").onclick = () => {
    dismissSeedConfirmation();
    layoutMode = !layoutMode;
    render();
  };
  $("#inspire").onclick = chooseInspiration;
  $("#frame").ondragover = e => e.preventDefault();
  $("#frame").ondrop = e => {
    e.preventDefault();
    if (layoutMode || e.dataTransfer.files.length!==1)
      return notify("Drop a single image or video in Inspiration view.");
    try { importInspiration(e.dataTransfer.files[0]); }
    catch (err) { notify(err.message); }
  };
  $("#add-asset").onclick = () => editAsset();
  $("#config").onclick = () => editAsset(null,true);
  $("#filter").onclick = filterLibrary;
  $("#reset").onclick = () => { resetFilters(); library(); };
  $("#direction").oninput = e => {
    scene().direction = e.target.value;
    persist();
  };
  $("#direction").onfocus = () => select();
  $("#export").onclick = exportDialog;
  $("#library").onclick = () => document.body.classList.add("browsing");
  $("#close-library").onclick = () => document.body.classList.remove("browsing");
  $("#expand").onclick = expand;
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || dialog.open) return;
    if (dismissSeedConfirmation()) return $("#seedance").focus();
    if (selected()) select();
    else if (document.body.classList.contains("expanded")) expand();
    else document.body.classList.remove("browsing");
  });
  bindStage();
  bindDirection();
  bindSeedance();
  status();
  render();
}
boot();
