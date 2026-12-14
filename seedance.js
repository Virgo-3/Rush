"use strict";

function dismissSeedConfirmation() {
  const box = $("#seed-confirm");
  if (box.hidden) return false;
  box.hidden = true;
  box.replaceChildren();
  $("#direction-actions").hidden = false;
  return true;
}

// One inline cost check. Only checked references leave the studio on Confirm.
function confirmSeedScene(connect,submit,pricing) {
  const source = scene(), revision = state.revision;
  const prompt = source.direction.trim();
  if (!prompt || prompt.length>4000) {
    $("#direction").focus();
    return notify(prompt ? "Shorten the scene direction to 4,000 characters." : "Write a scene direction first.");
  }
  const {concept,files} = seedSceneInputs(source,assetFor);
  const seconds = Math.max(4,Math.min(30,Math.round(Motion.duration(source))));
  const box = $("#seed-confirm");
  $("#toast").hidden = true;
  box.innerHTML = `<div class="seed-line">
    <div class="seed-info">
      <button type="button" id="seed-settings" aria-controls="seed-advanced" aria-expanded="false" title="Generation settings">
        <span></span>${icon("down")}</button>
      <div id="seed-share"></div>
    </div>
    <div class="direction-actions">
      <button type="button" id="seed-cancel">Cancel</button>
      <button type="button" class="primary" id="seed-send" disabled>Checking…</button>
    </div>
  </div>
  <div id="seed-advanced" hidden>
    <div class="seed-options">
      <label>Seconds<input type="number" name="duration" min="4" max="30" required value="${seconds}"></label>
      <label><input type="checkbox" name="audio" checked>Generate audio</label>
    </div>
    ${files.length ? `<fieldset><legend>References to send</legend>
      ${files.map(({name,kind,active,inspiration},i)=>`<label><input type="checkbox" data-file="${i}" ${active?"checked":""}>${inspiration?"Inspiration · ":""}${esc(name)}</label>
        ${kind==="video" ? `<label class="clip-choice"><input type="checkbox" data-full="${i}" ${inspiration?"":"checked"}>Send full video instead of final still</label>` : ""}`).join("")}
      </fieldset>` : ""}
    <label>Hosted video <textarea rows="1" name="links" autocomplete="off" spellcheck="false" placeholder="HTTPS link or asset:// ID, one per line"></textarea></label>
  </div>
  <div role="status" id="seed-notice"></div>`;
  $("#direction-actions").hidden = true;
  box.hidden = false;
  const send = $("#seed-send"), settings = $("#seed-settings"), advanced = $("#seed-advanced");
  const secondsInput = box.querySelector("[name=duration]"), audio = box.querySelector("[name=audio]");
  const linkInput = box.querySelector("[name=links]"), notice = $("#seed-notice"), share = $("#seed-share");
  let connection, checking = false, preparing = false;
  const current = ()=>send.isConnected && state.revision===revision && scene()===source;
  const reveal = ()=>box.scrollIntoView({block:"nearest"});
  function toggle(expanded) {
    advanced.hidden = !expanded;
    settings.setAttribute("aria-expanded",String(expanded));
    reveal();
  }
  function update() {
    const duration = secondsInput.valueAsNumber;
    settings.querySelector("span").textContent = `Seedance 2.5 · ${secondsInput.validity.valid?duration+"s":"4–30s"} · 720p · ${audio.checked?"Audio":"Silent"}`;
    const chosen = [];
    for (const el of advanced.querySelectorAll("[data-file]")) {
      const full = advanced.querySelector(`[data-full="${el.dataset.file}"]`);
      if (full) full.disabled = !el.checked;
      if (el.checked) chosen.push({...files[el.dataset.file],full:!!full?.checked});
    }
    const links = linkInput.value.split(/\r?\n/).map(url=>url.trim()).filter(Boolean);
    let plan;
    try {
      if (!secondsInput.validity.valid) throw Error("Choose 4–30 whole seconds.");
      plan = seedPlan(prompt,concept,chosen,links);
    } catch (e) {
      share.textContent = e.message;
      send.disabled = true;
      notice.textContent = "";
      return;
    }
    const inputs = ["your direction"];
    if (concept) inputs.push("written inspiration (“"+concept+"”)");
    for (const item of chosen) {
      const kind = item.kind==="video" ? (item.full?"full video":"final still") :
        item.kind==="audio" ? "full audio" : "image";
      inputs.push((item.inspiration?"inspiration · ":"")+item.name+" ("+kind+")");
    }
    if (links.length) inputs.push(`${links.length} full video link${links.length===1?"":"s"}`);
    const summary = new Intl.ListFormat("en").format(inputs);
    share.innerHTML = `Send ${esc(summary)} to BytePlus. ${pricing}`;
    const upload = chosen.some(item=>item.full);
    notice.textContent = "";
    if (checking) {
      send.textContent = "Checking…";
      send.disabled = true;
    } else if (!localStudio) {
      notice.innerHTML = `Run Start-Rush.cmd and Start-Seedance.cmd, then <a href="http://127.0.0.1:49327/" target="_blank" rel="noopener noreferrer">open the local studio</a>. Use a backup to move projects.`;
      send.disabled = true;
      send.textContent = "Confirm";
    } else if (!connection || (plan.mode==="references" && !connection.references) || (upload && !connection.videoUpload)) {
      notice.innerHTML = !connection ? `Run <b>Start-Seedance.cmd</b> and enter your <a target="_blank" rel="noopener noreferrer" href="https://ai.byteplus.com/ark/region:ap-southeast-1/apikey">ModelArk key</a>.` :
        !connection.references ? "Restart the updated Start-Seedance.cmd to use references." :
        "Set up a private TOS bucket in Start-Seedance.cmd or uncheck full video in settings to send a still.";
      send.disabled = false;
      send.textContent = "Reconnect";
    } else {
      if (upload) notice.textContent = "Video uploads use your TOS bucket. Storage charges may apply.";
      send.textContent = "Confirm";
      send.disabled = false;
      return plan;
    }
  }
  async function check() {
    checking = true;
    update();
    reveal();
    connection = await connect();
    if (!current()) return;
    checking = false;
    update();
    reveal();
  }
  $("#seed-cancel").onclick = ()=>{ dismissSeedConfirmation(); $("#seedance").focus(); };
  settings.onclick = ()=>toggle(advanced.hidden);
  advanced.oninput = ()=>{ update(); reveal(); };
  send.onclick = async event=>{
    if (event.detail>1 || checking || preparing || !current()) return;
    const plan = update();
    if (!plan) return check();
    const duration = secondsInput.valueAsNumber;
    preparing = true;
    settings.disabled = send.disabled = true;
    send.textContent = "Preparing…";
    toggle(false);
    try {
      const body = await seedBody(plan,duration,audio.checked);
      if (!current()) return;
      dismissSeedConfirmation();
      submit(body,{prompt,duration,projectId:project().id,sceneId:source.id,name:source.name});
    } catch (error) {
      if (!current()) return;
      preparing = settings.disabled = false;
      update();
      notice.textContent = error.message;
      toggle(true);
    }
  };
  $("#seed-cancel").focus({preventScroll:true});
  check();
}

// Only this explicit action reaches the optional bridge. Preview always stays local.
function bindSeedance() {
  const button = $("#seedance");
  const storageKey = "rush.seedance.task";
  const title = "Seedance 2.5";
  const pricing = `<a target="_blank" rel="noopener noreferrer" href="https://docs.byteplus.com/en/docs/modelark/model-pricing">Charges apply</a>`;
  let job, submitting = false, clip;
  function update() {
    $("#seedance span").textContent = submitting ? "Sending…" : clip ? "View clip" : job ? "Check clip" : "Generate";
    button.classList.toggle("active",!!job);
    button.disabled = submitting;
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && /^[\w-]{1,128}$/.test(saved.id) && typeof saved.prompt === "string" &&
          Number.isInteger(saved.duration) && saved.duration >= 4 && saved.duration <= 30) job = saved;
    } catch { /* A session can still hold a result in memory. */ }
    update();
  }
  function forget() {
    try {
      if (JSON.parse(localStorage.getItem(storageKey))?.id === job.id) localStorage.removeItem(storageKey);
    } catch { /* Storage is unavailable. */ }
    job = clip = null;
    update();
  }
  async function bridge(path,body,signal) {
    const video = path.endsWith("/video"), multipart = body instanceof FormData;
    const res = await fetch("http://127.0.0.1:49329"+path,{
      method:body ? "POST" : "GET",
      headers:{"X-Rush":"seedance",...(body && !multipart ? {"Content-Type":"application/json"} : {})},
      body:multipart ? body : body && JSON.stringify(body), redirect:"error", cache:"no-store", credentials:"omit",
      signal:AbortSignal.any([AbortSignal.timeout(path==="/ready" ? 3000 : video ? 195000 : multipart ? 1500000 : body ? 195000 : 70000),
        ...(signal ? [signal] : [])])
    });
    if (!res.ok) throw Error((await res.json()).error || "The Seedance connection failed.");
    if (!video) return res.json();
    const blob = await res.blob();
    if (blob.type !== "video/mp4" || await blob.slice(4,8).text() !== "ftyp")
      throw Error("The download was not a valid MP4. Check the task in BytePlus.");
    return blob;
  }
  function setup() {
    show(title,`<p>Run <b>Start-Rush.cmd</b>, then open <b>Start-Seedance.cmd</b> in the same folder. Enter your
      <a target="_blank" rel="noopener noreferrer" href="https://ai.byteplus.com/ark/region:ap-southeast-1/apikey">BytePlus ModelArk key</a>
      in the second window. Keep both windows open.</p>
      <p>Reconnect with the same account to check this clip. Checking an existing task does not start a new generation.</p>
      ${localStudio ? `<button type="button" class="primary" id="seed-retry">Check connection</button>` :
        `<a href="http://127.0.0.1:49327/" target="_blank" rel="noopener noreferrer">Open the local studio</a>
        <small>Export a backup and import it there to move this project.</small>`}`);
    if (localStudio) $("#seed-retry").onclick = open;
  }

  async function submit(body,sourceInfo) {
    if (submitting) return;
    submitting = true;
    update();
    show(title,`<p role="status">Submitting your clip to BytePlus…</p>
      <p>Keep this tab open until Rush receives a task ID.</p>`);
    const sending = $("dialog form");
    try {
      await navigator.locks.request(storageKey,async()=>{
        restore();
        if (job) return;
        const result = await bridge("/tasks",body);
        job = {...sourceInfo,id:result.id};
        try { localStorage.setItem(storageKey,JSON.stringify(job)); }
        catch { notify("Keep this tab open until you save the clip."); }
      });
      if (sending.isConnected && dialog.open) monitor();
      else notify("Seedance task submitted. Choose Check clip to follow it.");
    } catch (e) {
      const message = e.name === "Error" ? e.message :
        "Submission unconfirmed. Check your BytePlus task history before generating again to avoid a second charge.";
      if (sending.isConnected && dialog.open) show(title,`<p role="alert">${esc(message)}</p>`);
      else notify(message);
    } finally { submitting = false; update(); }
  }

  function removeTask() {
    show("Forget clip?",`<p>This removes the task from Rush. Any generation and charges at BytePlus will continue.
      Download the MP4 first if you want to keep it.</p>`,"Forget clip",forget);
  }
  function monitor() {
    show(title,`<p class="direction-note">${esc(job.prompt)}</p>
      <strong id="seed-status" role="status">Checking task…</strong>
      <small class="direction-note">Task ${esc(job.id)}</small>
      <p>Close this panel to keep editing. Choose <b>Check clip</b> to resume. Closing Rush does not cancel charges. Save the result promptly as download links expire.</p>
      <div class="row"><button type="button" id="seed-forget">Forget clip</button><span class="spacer"></span>
      <button type="button" class="outlined" id="seed-resume" hidden>Resume</button>
      <button type="button" class="primary" data-action="close">Close</button></div>`);
    const controller = new AbortController();
    const status = $("#seed-status"), path = "/tasks/"+job.id;
    const deadline = Date.now()+30*60*1000;
    let timer, delay = 3000;
    function stop() {
      controller.abort();
      clearTimeout(timer);
      dialog.removeEventListener("close",stop);
    }
    dialog.addEventListener("close",stop,{once:true});
    $("#seed-forget").onclick = () => { stop(); removeTask(); };
    $("#seed-resume").onclick = () => { stop(); open(); };
    async function poll() {
      try {
        const result = await bridge(path,null,controller.signal);
        if (controller.signal.aborted) return;
        if (["queued","running"].includes(result.status)) {
          if (Date.now() >= deadline) throw Error("Still waiting for BytePlus. Resume to keep checking this task.");
          status.textContent = result.status === "queued" ? "Queued at BytePlus…" : "Generating video…";
          timer = setTimeout(poll,delay);
          delay = Math.min(15000,delay*1.5);
        } else if (result.status === "succeeded") {
          status.textContent = "Downloading MP4…";
          const movie = await bridge(path+"/video",null,controller.signal);
          if (controller.signal.aborted) return;
          stop();
          clip = movie;
          update();
          review();
        } else {
          stop();
          const id = job.id;
          forget();
          show(title,`<p role="alert">Generation ${esc(result.status)}. Check your task in BytePlus for details.</p>
            <small class="direction-note">Task ${esc(id)}</small>`);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        status.textContent = error.name === "Error" ? error.message : "Connection interrupted. Reopen Start-Seedance.cmd and resume.";
        $("#seed-resume").hidden = false;
      }
    }
    poll();
  }

  function review() {
    const p = state.projects.find(item=>item.id === job.projectId) || project();
    const name = `${job.name} · Seedance`;
    show(title,`<video class="seed-media" controls playsinline></video>
      <p class="direction-note">${esc(job.prompt)}</p>
      <p class="direction-note">Save this clip in <b>${esc(p.name)}</b> and your library. The original scene stays editable.</p>
      <label class="row"><input type="checkbox" name="followup">Start the next scene with this clip as inspiration</label>
      <div class="row"><button type="button" id="seed-forget">Forget clip</button><span class="spacer"></span>
        <button type="button" id="seed-download" class="outlined">${icon("download")}Download MP4</button></div>`,
      "Add as new scene",async form=>{
        const file = {id:Rush.uid(),type:clip.type,name:name+".mp4",size:clip.size};
        const asset = {id:Rush.uid(),kind:"environment",name,klass:"Video",category:"Seedance",type:"Generated clip",notes:"",files:[file]};
        const next = Rush.scene(name,Rush.addAsset([asset],[],asset));
        next.duration = job.duration;
        next.direction = job.prompt;
        const index = p.scenes.findIndex(item=>item.id === job.sceneId);
        const insertAt = index < 0 ? p.scenes.length : index+1;
        const additions = [next];
        if (form.has("followup")) {
          const followup = Rush.scene("Scene "+String(insertAt+2).padStart(2,"0"));
          followup.inspiration = {assetId:asset.id};
          additions.push(followup);
        }
        p.scenes.splice(insertAt,0,...additions);
        state.assets.unshift(asset);
        state.current = p.id;
        p.current = additions.at(-1).id;
        layoutMode = false;
        category = form.has("followup") ? "object" : "environment";
        resetFilters();
        changed(undefined,new Map([[file.id,clip]]));
        await writes;
        if (!onlineStorage) {
          notify("Scene added in memory. Export a backup or use View clip to save the MP4.");
          return;
        }
        forget();
        notify(form.has("followup") ? "Clip saved. Describe what happens next." : "Added the clip as a new scene");
      });
    const video = $("dialog video");
    video.onerror = () => {
      if (video.isConnected) $("#problem").textContent = "Playback unavailable in this browser. Download the original MP4 to keep it.";
    };
    video.src = URL.createObjectURL(clip);
    const release = () => {
      dialog.removeEventListener("close",release);
      video.pause();
      URL.revokeObjectURL(video.src);
    };
    dialog.addEventListener("close",release,{once:true});
    $("#seed-download").onclick = ()=>download(clip,name+".mp4");
    $("#seed-forget").onclick = ()=>{ release(); removeTask(); };
  }

  async function connect() {
    if (!localStudio) return null;
    try { return await bridge("/ready"); }
    catch { return null; }
  }
  async function open() {
    if (clip) return review();
    if (!job) return confirmSeedScene(connect,submit,pricing);
    const previous = dialog.open ? $("dialog form") : null;
    const connection = await connect();
    if (!job || (previous ? !previous.isConnected || !dialog.open : dialog.open)) return;
    if (connection) monitor();
    else setup();
  }
  if (localStudio) restore();
  button.onclick = open;
}
