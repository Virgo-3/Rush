"use strict";

// The media picker is entirely local. Only the chosen files enter the multipart request.
async function inspectReference(file,name) {
  const {kind} = SeedMedia.format(file);
  const preview = URL.createObjectURL(file);
  const el = document.createElement(kind==="image" ? "img" : kind);
  let timer;
  try {
    await new Promise((resolve,reject)=>{
      timer = setTimeout(reject,15000);
      if (kind==="image") el.onload = resolve;
      else {
        el.preload = "metadata";
        el.onloadedmetadata = resolve;
      }
      el.onerror = reject;
      el.src = preview;
    });
    return {file,name,preview,width:el.naturalWidth || el.videoWidth,height:el.naturalHeight || el.videoHeight,
      seconds:el.duration};
  } catch {
    URL.revokeObjectURL(preview);
    throw Error("Cannot read this file in your browser. Try PNG, MP3, WAV or H.264 MP4.");
  } finally {
    clearTimeout(timer);
    el.removeAttribute("src");
  }
}

function seedCompose(title,pricing,connection,reconnect,submit) {
  const source = scene();
  const duration = Math.max(4,Math.min(30,Math.round(Motion.duration(source))));
  const sceneIds = new Set(source.layers.map(l=>l.assetId));
  const visual = source.layers.some(l=>assetFor(l).art || assetFor(l).files.some(f=>/^(video|image)\//.test(f.type)));
  const libraryFiles = state.assets.flatMap(a=>a.files.map(f=>({asset:a,file:f})));
  function options(onStage) {
    const entries = libraryFiles.map(({asset,file},i)=>sceneIds.has(asset.id)===onStage ?
      `<option value="${i}">${esc(asset.name)} · ${esc(file.name)}</option>` : "").join("");
    return entries ? `<optgroup label="${onStage ? "In this scene" : "Library"}">${entries}</optgroup>` : "";
  }
  show(title,`<label>Direction<textarea name="prompt" rows="3" maxlength="4000" required>${esc(source.direction)}</textarea></label>
    <div class="scope" id="seed-mode" role="group" aria-label="Seedance input">
      <button type="button" data-mode="text">Text only</button>
      ${visual ? `<button type="button" data-mode="frame">Opening frame</button>` : ""}
      <button type="button" data-mode="refs">References</button>
    </div>
    ${visual ? `<canvas class="seed-media" id="seed-frame" width="1280" height="720"></canvas>` : ""}
    <div id="seed-refs" hidden>
      <div class="row">
        <select id="seed-pick" aria-label="Add reference">
          <option value="">Add from library…</option>
          ${options(true)}${options(false)}
          ${visual ? `<option value="scene" disabled>Opening frame as an image</option>` : ""}
          <option value="link">Video link or asset ID…</option>
        </select>
        <button type="button" class="outlined" id="seed-browse">${icon("upload")}Files</button>
        <input type="file" id="seed-files" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,audio/wav,audio/mpeg,.wav,.mp3,.mp4,.mov">
      </div>
      <div class="row" id="seed-link" hidden>
        <input aria-label="Hosted video" autocomplete="off" spellcheck="false" placeholder="https://… or asset://…">
        <button type="button" class="outlined">Add</button>
      </div>
      <div id="seed-list"></div>
      <small id="seed-tip"></small>
      <small id="seed-storage"></small>
    </div>
    <div class="seed-options">
      <label><input type="number" name="duration" min="4" max="30" title="4–30 whole seconds" required value="${duration}">Seconds</label>
      <label><input type="checkbox" name="audio" checked>Generate audio</label>
    </div>
    <p>720p · 16:9 · MP4<br><span id="seed-share"></span> <b>Charges apply.</b> ${pricing}</p>
    <div id="seed-setup" hidden>
      <p>Open <b>Start-Rush.cmd</b> and <b>Start-Seedance.cmd</b>. Enter your
        <a target="_blank" rel="noopener noreferrer" href="https://ai.byteplus.com/ark/region:ap-southeast-1/apikey">ModelArk key</a>
        in the second window and keep both open.</p>
      ${localStudio ? `<button type="button" class="outlined" id="seed-retry">Check connection</button>` :
        `<a target="_blank" rel="noopener noreferrer" href="http://127.0.0.1:49327/">Open local studio</a>
        <small>Export a backup and import it there to move this project.</small>`}
    </div>
    <div id="seed-error" role="alert"></div>
    <div class="row actions"><span class="spacer"></span><button type="button" data-action="close">Cancel</button>
      <button type="button" class="primary" id="seed-send">Generate clip</button></div>`);
  const form = $("dialog form"), fields = form.elements, prompt = fields.prompt;
  const canvas = $("#seed-frame"), picker = $("#seed-pick"), files = $("#seed-files");
  const send = $("#seed-send"), list = $("#seed-list"), error = $("#seed-error");
  const link = $("#seed-link"), address = link.querySelector("input");
  let mode = visual ? "frame" : "text", frame, film, busy = false, disposed = false;
  const refs = [];
  function dispose() {
    dialog.removeEventListener("close",dispose);
    disposed = true;
    film?.dispose();
    refs.forEach(ref=>URL.revokeObjectURL(ref.preview));
  }
  dialog.addEventListener("close",dispose,{once:true});
  function sync() {
    const mixed = mode==="refs";
    for (const b of form.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed",b.dataset.mode===mode);
    if (canvas) canvas.hidden = mode!=="frame";
    $("#seed-refs").hidden = !mixed;
    $("#seed-setup").hidden = !!connection;
    const upload = refs.some(r=>r.file?.type.startsWith("video/"));
    const ready = !mixed || (refs.length && link.hidden && connection?.references && (!upload || connection.videoUpload));
    send.disabled = !connection || !ready || busy || (mode==="frame" && !frame);
    $("#seed-share").textContent = mode==="frame" ? "Send this direction and the displayed frame to BytePlus." :
      mixed ? `Send this direction and ${refs.length} full reference${refs.length===1?"":"s"} to BytePlus, including metadata.` :
      "Send only this direction to BytePlus.";
    $("#seed-tip").textContent = busy ? "Checking media…" : refs.length ?
      "Click a tag to insert it in your direction." :
      "Choose images, audio or video. MP3, WAV, MP4 and MOV clips must be 2–30 seconds.";
    $("#seed-storage").textContent = connection && !connection.references ? "Restart the updated Start-Seedance.cmd to enable references." :
      upload && connection?.videoUpload ? "Videos upload to your TOS bucket. Storage charges may apply." :
      upload ? "For local video, enter a private TOS bucket in Start-Seedance.cmd and reconnect, or use a hosted video link." :
      refs.some(r=>r.url) ? "BytePlus receives the full links. Keep all videos within 30 seconds total." : "";
    if ($("#seed-retry") && connection && upload && !connection.videoUpload) $("#seed-setup").hidden = false;
    picker.disabled = $("#seed-browse").disabled = busy;
  }
  if ($("#seed-retry")) $("#seed-retry").onclick = async e=>{
    e.target.disabled = true;
    const next = await reconnect();
    if (disposed) return;
    e.target.disabled = false;
    connection = next;
    error.textContent = next ? "" : "No local connection yet. Check the Seedance window.";
    sync();
  };
  for (const b of form.querySelectorAll("[data-mode]")) b.onclick = ()=>{
    mode = b.dataset.mode;
    error.textContent = "";
    sync();
  };

  function renderRefs() {
    const tags = SeedMedia.describe(refs);
    list.innerHTML = refs.map(({preview,name,file,seconds},i)=>{
      const {kind,tag} = tags[i];
      const detail = file ? `${(file.size/1e6).toFixed(2)} MB${seconds ? " · "+seconds.toFixed(1)+"s" : ""}` : "Hosted video";
      return `<div class="row">
        ${kind==="image" ? `<img src="${preview}" alt="">` : icon(kind==="video"?"clapper":"audio")}
        <span title="${esc(name)}">${esc(name)}<small>${detail}</small></span>
        <button type="button" data-tag="${tag}" title="Insert ${tag}">${tag}</button>
        ${tool("remove","x","Remove "+tag)}
      </div>`;
    }).join("");
    sync();
  }
  list.onclick = event=>{
    const b = event.target.closest("button");
    if (!b || busy) return;
    if (b.dataset.tag) {
      prompt.setRangeText(b.dataset.tag+" ",prompt.selectionStart,prompt.selectionEnd,"end");
      prompt.focus();
    } else {
      const i = [...list.children].indexOf(b.parentElement);
      const old = SeedMedia.describe(refs);
      const [item] = refs.splice(i,1);
      URL.revokeObjectURL(item.preview);
      // Keep mentions attached to the same file when earlier entries disappear.
      const next = SeedMedia.describe(refs);
      prompt.value = prompt.value.replace(/@(image|audio|video)\s*(\d+)\b/gi,(token,kind,n)=>{
        const index = old.findIndex(t=>t.tag===`@${kind.toLowerCase()}${n}`);
        return index<i ? token : index===i ? "" : next[index-1].tag;
      });
      error.textContent = "";
      renderRefs();
    }
  };

  async function attach(sources) {
    if (busy) return;
    busy = true;
    error.textContent = "";
    sync();
    try {
      for (const source of sources) {
        const file = await source.file;
        if (disposed) return;
        if (!file) throw Error("File unavailable. Check the original attachment.");
        if (refs.some(r=>r.file===file || (source.id && r.id===source.id))) throw Error("This file is already selected.");
        const ref = await inspectReference(file,source.name);
        try {
          if (disposed) return;
          SeedMedia.describe([...refs,ref]);
          ref.id = source.id;
          refs.push(ref);
        } finally {
          if (!refs.includes(ref)) URL.revokeObjectURL(ref.preview);
        }
      }
    } catch (e) { error.textContent = e.message; }
    finally {
      busy = false;
      if (!disposed) {
        renderRefs();
        list.scrollTop = list.scrollHeight;
      }
    }
  }
  $("#seed-browse").onclick = ()=>files.click();
  files.onchange = ()=>{
    attach([...files.files].map(file=>({file,name:file.name})));
    files.value = "";
  };
  picker.onchange = ()=>{
    const choice = picker.value;
    link.hidden = choice!=="link";
    error.textContent = "";
    sync();
    if (!choice) return;
    if (choice==="link") return address.focus();
    picker.value = "";
    if (choice==="scene") return attach([{file:frame,id:"scene",name:"Opening frame"}]);
    const {file} = libraryFiles[choice];
    attach([{file:fileData(file.id),name:file.name,id:file.id}]);
  };
  link.querySelector("button").onclick = ()=>{
    const url = address.value.trim();
    try {
      const ref = {url};
      SeedMedia.describe([...refs,ref]);
      ref.name = url.startsWith("asset://") ? url : new URL(url).hostname+" · "+new URL(url).pathname.split("/").pop();
      refs.push(ref);
      address.value = picker.value = error.textContent = "";
      link.hidden = true;
      renderRefs();
    } catch (e) { error.textContent = e.message; }
  };
  sync();
  prompt.focus({preventScroll:true});
  if (visual) {
    film = new SceneFilm(canvas,[source]);
    film.prepare().then(()=>{
      if (disposed) return;
      film.sync(0,false);
      canvas.toBlob(blob=>{
        if (disposed) return;
        frame = blob;
        picker.querySelector('[value="scene"]').disabled = !frame;
        sync();
      },"image/png");
    }).catch(()=>{
      if (disposed) return;
      if (mode==="frame") mode="text";
      form.querySelector('[data-mode="frame"]').disabled = true;
      error.textContent = "Opening frame unavailable. You can use text or individual references.";
      sync();
    }).finally(()=>film.dispose());
  }
  send.onclick = ()=>{
    if (send.disabled || !form.reportValidity()) return;
    const direction = prompt.value.trim();
    if (!direction) return prompt.focus();
    const task = {prompt:direction,duration:fields.duration.valueAsNumber,audio:fields.audio.checked};
    let body = task;
    if (mode==="frame") task.frame = canvas.toDataURL("image/png");
    if (mode==="refs") {
      const tags = SeedMedia.describe(refs);
      for (const [token,kind,n] of direction.matchAll(/@(image|audio|video)\s*(\d+)\b/gi)) {
        if (!tags.some(tag=>tag.tag===`@${kind.toLowerCase()}${n}`)) {
          error.textContent = `No file selected for ${token}. Check the reference tags.`;
          return;
        }
      }
      body = new FormData();
      const references = refs.map(({file,url,width,height,seconds},i)=>{
        if (file) body.append("ref-"+i,file,"ref-"+i+"."+tags[i].ext);
        return {url,width,height,seconds};
      });
      body.append("task",JSON.stringify({...task,references}));
    }
    dispose();
    submit(body,{prompt:direction,duration:task.duration,projectId:project().id,sceneId:source.id,name:source.name});
  };
}
