"use strict";

// Only this explicit action reaches the optional bridge. Preview always stays local.
function bindSeedance() {
  const button = $("#seedance");
  const storageKey = "rush.seedance.task";
  const title = "Seedance 2.5";
  const pricing = `<a target="_blank" rel="noopener noreferrer" href="https://docs.byteplus.com/en/docs/modelark/model-pricing">BytePlus pricing</a>`;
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
    const video = path.endsWith("/video");
    const res = await fetch("http://127.0.0.1:49329"+path,{
      method:body ? "POST" : "GET",
      headers:{"X-Rush":"seedance",...(body ? {"Content-Type":"application/json"} : {})},
      body:body && JSON.stringify(body), redirect:"error", cache:"no-store", credentials:"omit",
      signal:AbortSignal.any([AbortSignal.timeout(path==="/ready" ? 3000 : video ? 195000 : 70000),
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
      <p>Use an account with Seedance 2.5 access. Generating a clip sends your direction and any chosen opening frame to BytePlus. Charges may apply. ${pricing}</p>
      ${localStudio ? `<button type="button" class="primary" id="seed-retry">Check connection</button>` :
        `<a href="http://127.0.0.1:49327/" target="_blank" rel="noopener noreferrer">Open the local studio</a>
        <small>Export a backup and import it there to move this project.</small>`}`);
    if (localStudio) $("#seed-retry").onclick = open;
  }

  function compose() {
    const source = scene();
    const duration = Math.max(4,Math.min(30,Math.round(Motion.duration(source))));
    const visual = source.layers.some(l=>assetFor(l).art || assetFor(l).files.some(f=>/^(video|image)\//.test(f.type)));
    show(title,`<label>Direction<textarea name="prompt" rows="3" maxlength="4000" required>${esc(source.direction)}</textarea></label>
      ${visual ? `<label class="row"><input type="checkbox" name="frame" checked>Use opening frame</label>
        <canvas class="seed-media" id="seed-frame" width="1280" height="720"></canvas>` : ""}
      <div class="seed-options">
        <label><input type="number" name="duration" min="4" max="30" title="4–30 whole seconds" required value="${duration}">Seconds</label>
        <label><input type="checkbox" name="audio" checked>Generate audio</label>
      </div>
      <p>720p · 16:9 · MP4<br><span id="seed-share"></span> <b>Charges apply.</b> ${pricing}</p>
      <div class="row actions"><span class="spacer"></span><button type="button" data-action="close">Cancel</button>
        <button type="button" class="primary" id="seed-send">Generate clip</button></div>`);
    const form = $("dialog form"), fields = form.elements, send = $("#seed-send");
    const canvas = $("#seed-frame");
    let frame;
    function sync() {
      const checked = fields.frame?.checked;
      if (canvas) canvas.hidden = !checked;
      send.disabled = !!checked && !frame;
      $("#seed-share").textContent = checked ? "Send this direction and the displayed frame to BytePlus." :
        "Send only this direction to BytePlus.";
    }
    sync();
    if (visual) {
      fields.frame.onchange = sync;
      const film = new SceneFilm(canvas,[source]);
      const close = () => film.dispose();
      dialog.addEventListener("close",close,{once:true});
      film.prepare().then(()=>{
        if (!form.isConnected || !dialog.open) return;
        film.sync(0,false);
        frame = canvas.toDataURL("image/png");
        sync();
      }).catch(()=>{
        if (!form.isConnected || !dialog.open) return;
        fields.frame.checked = false;
        fields.frame.disabled = true;
        $("#problem").textContent = "Opening frame unavailable. You can still use text alone.";
        sync();
      }).finally(()=>{
        dialog.removeEventListener("close",close);
        film.dispose();
      });
    }
    send.onclick = async () => {
      if (submitting || !form.reportValidity()) return;
      const prompt = fields.prompt.value.trim();
      if (!prompt) return fields.prompt.focus();
      const seconds = fields.duration.valueAsNumber;
      const body = {prompt,duration:seconds,audio:fields.audio.checked,frame:fields.frame?.checked ? frame : undefined};
      const sourceInfo = {prompt,duration:seconds,projectId:project().id,sceneId:source.id,name:source.name};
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
    };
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
      <p class="direction-note">Add this clip to <b>${esc(p.name)}</b> as a new scene and a reusable environment. The original layers stay editable.</p>
      <div class="row"><button type="button" id="seed-forget">Forget clip</button><span class="spacer"></span>
        <button type="button" id="seed-download" class="outlined">${icon("download")}Download MP4</button></div>`,
      "Add as new scene",async()=>{
        const file = {id:Rush.uid(),type:clip.type,name:name+".mp4",size:clip.size};
        const asset = {id:Rush.uid(),kind:"environment",name,klass:"Video",category:"Seedance",type:"Generated clip",notes:"",files:[file]};
        const next = Rush.scene(name,Rush.addAsset([asset],[],asset));
        next.duration = job.duration;
        next.direction = job.prompt;
        const index = p.scenes.findIndex(item=>item.id === job.sceneId);
        p.scenes.splice(index < 0 ? p.scenes.length : index+1,0,next);
        state.assets.unshift(asset);
        state.current = p.id;
        p.current = next.id;
        category = "environment";
        resetFilters();
        changed(undefined,new Map([[file.id,clip]]));
        await writes;
        if (!onlineStorage) {
          notify("Scene added in memory. Export a backup or use View clip to save the MP4.");
          return;
        }
        forget();
        notify("Added the clip as a new scene");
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

  async function open() {
    if (clip) return review();
    if (!localStudio) return setup();
    show(title,`<p role="status">Checking the local connection…</p>`);
    const panel = $("dialog form");
    try { await bridge("/ready"); }
    catch { if (panel.isConnected && dialog.open) setup(); return; }
    if (!panel.isConnected || !dialog.open) return;
    if (job) monitor();
    else compose();
  }
  if (localStudio) restore();
  button.onclick = open;
}
