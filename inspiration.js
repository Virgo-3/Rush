"use strict";

// Scene references point at individual library files. They never create a
// canvas layer, change the environment or start a network request.
function renderInspiration() {
  const list = $("#inspiration-list");
  list.innerHTML = scene().references.map((ref,i)=>{
    const file = Rush.referenceFile(ref,assetFor);
    const type = file.type.startsWith("video/") ? "video" : "audio";
    return `<div class="chip" data-reference="${i}">
      <button type="button" data-action="listen" title="Play ${esc(file.name)}" aria-label="Play ${type} ${esc(file.name)}">
        ${icon(type==="video"?"clapper":"audio")}<span>${esc(file.name)}</span>${icon("play")}
      </button>${tool("remove","x","Remove "+file.name+" from Inspiration")}
    </div>`;
  }).join("");
  $("#inspiration-library").hidden = !state.assets.some(a=>a.files.some(Rush.isClip));
}

function addReferences(items, uploads = new Map()) {
  const refs = scene().references;
  const seen = new Set(refs.map(r=>r.fileId));
  const added = [];
  for (const {asset,file} of items) {
    if (seen.has(file.id)) continue;
    if (!Rush.isClip(file)) throw Error("Choose audio or video for Inspiration.");
    try { SeedMedia.format(file); }
    catch (err) { throw Error(file.name+" — "+err.message); }
    seen.add(file.id);
    added.push({assetId:asset.id,fileId:file.id});
  }
  if (!added.length) return notify("Already in Inspiration.");
  $("#toast").hidden = true;
  if (uploads.size) state.assets.unshift(...items.map(item=>item.asset));
  refs.push(...added);
  document.body.classList.remove("browsing");
  persist(uploads);
  renderInspiration();
  library();
  $("#inspiration").scrollIntoView({block:"nearest"});
}

function importReferences(files) {
  if (!files.length) return;
  const uploads = new Map(), items = [];
  for (const blob of files) {
    if (!Rush.mediaTypes.test(blob.type) || !Rush.isClip(blob))
      return notify("Drop MP3, WAV, MP4 or MOV files here. Add images through the library.");
    const file = {id:Rush.uid(),name:blob.name,type:blob.type,size:blob.size};
    const asset = {id:Rush.uid(),kind:"object",name:blob.name.replace(/\.[^.]+$/,"").trim() || blob.name,
      klass:"Inspiration",category:blob.type.startsWith("audio/")?"Audio":"Video",type:"",notes:"",files:[file]};
    uploads.set(file.id,blob);
    items.push({asset,file});
  }
  try { addReferences(items,uploads); }
  catch (error) { notify(error.message); }
}

function addLibraryClips(asset) {
  const clips = asset.files.filter(Rush.isClip);
  if (clips.length>1) return chooseClips([asset]);
  try { addReferences([{asset,file:clips[0]}]); }
  catch (error) { notify(error.message); }
}

function chooseClips(assets) {
  const used = new Set(scene().references.map(r=>r.fileId));
  const choices = assets.flatMap(asset=>asset.files.filter(Rush.isClip).map(file=>({asset,file})));
  show("Inspiration",`<div class="entries">${choices.map(({asset,file},i)=>
    `<label class="option"><input type="checkbox" name="clip" value="${i}" ${used.has(file.id)?"checked disabled":""}>
      <span>${esc(file.name)}<small>${esc(asset.name)} · ${file.type.startsWith("audio/")?"Audio":"Video"}</small></span></label>`
  ).join("")}</div>`,"Add to Inspiration",form=>{
    const picked = form.getAll("clip").map(i=>choices[Number(i)]);
    if (picked.length) addReferences(picked);
  });
}

function playReference(file) {
  show(file.name,`<div class="reference-player">${player(file)}</div>
    <small>Removing this clip from Inspiration keeps the original in your library.</small>`);
  const media = $("dialog .reference-player :is(audio,video)");
  media.onloadeddata = ()=>{
    if (dialog.open && media.isConnected) media.play().catch(()=>{});
  };
  media.onerror = ()=>{
    if (media.isConnected) $("#problem").textContent = "This browser can’t play the selected clip.";
  };
}

function bindInspiration() {
  const box = $("#inspiration"), input = $("#inspiration-files");
  $("#inspiration-add").onclick = ()=>input.click();
  input.onchange = ()=>{
    importReferences([...input.files]);
    input.value = "";
  };
  $("#inspiration-library").onclick = ()=>chooseClips(state.assets);
  $("#inspiration-list").onclick = event=>{
    const button = event.target.closest("button");
    if (!button) return;
    const index = Number(button.closest("[data-reference]").dataset.reference);
    const refs = scene().references;
    if (button.dataset.action==="listen") return playReference(Rush.referenceFile(refs[index],assetFor));
    refs.splice(index,1);
    persist();
    renderInspiration();
    library();
    $("#inspiration-add").focus({preventScroll:true});
  };

  let dragged;
  const cards = $("#cards");
  cards.ondragstart = event=>{
    const card = event.target.closest(".card[draggable=true]");
    if (!card) return;
    dragged = assetById(card.closest("article").dataset.id);
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-rush-asset",dragged.id);
    box.classList.add("ready");
  };
  const clear = ()=>{
    dragged = undefined;
    box.classList.remove("ready","over");
  };
  cards.ondragend = clear;
  box.ondragover = event=>{
    if (!dragged && !event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    box.classList.add("over");
  };
  box.ondragleave = event=>{
    if (!box.contains(event.relatedTarget)) box.classList.remove("over");
  };
  box.ondrop = event=>{
    event.preventDefault();
    const asset = dragged;
    clear();
    if (asset && event.dataTransfer.getData("application/x-rush-asset")===asset.id) addLibraryClips(asset);
    else importReferences([...event.dataTransfer.files]);
  };
  // A missed drop must not navigate away from the editor.
  for (const name of ["dragover","drop"]) window.addEventListener(name,event=>{
    if (!dialog.open && event.dataTransfer.types.includes("Files")) event.preventDefault();
  });
}
