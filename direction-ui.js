"use strict";

// The launcher serves the studio and inference endpoint from the same loopback origin.
const localStudio = location.origin === "http://127.0.0.1:49327";
let undoDirection;
function clearDirectionUndo() {
  undoDirection = undefined;
  $("#undo-direction").hidden = true;
}
function engineStatus(ready) {
  const button = $("#engine");
  button.textContent = ready ? "Local AI · Qwen" : "Basic commands";
  button.classList.toggle("ready",ready);
}
async function checkEngine(signal) {
  if (!localStudio) return false;
  try {
    const res = await fetch("/v1/models",{signal, cache:"no-store", redirect:"error"});
    return res.ok && (await res.json()).data.some(model => model.id === "rush-qwen");
  } catch {
    return false;
  }
}
async function inferEdit(request, signal) {
  const res = await fetch("/v1/chat/completions", {
    method:"POST", headers:{"Content-Type":"application/json"}, redirect:"error",
    body:JSON.stringify(request), signal
  });
  if (!res.ok) throw Error("The model couldn’t process that direction. Try a shorter edit.");
  const answer = (await res.json()).choices[0];
  if (answer.finish_reason !== "stop") throw Error("The answer was incomplete. Try a shorter edit.");
  return JSON.parse(answer.message.content);
}

function applyDirection(proposal, asNew, direction) {
  const p = project(), s = scene(), before = {...s};
  const properties = {duration:proposal.duration,camera:proposal.camera,direction};
  let next;
  if (asNew) {
    next = Rush.scene("Scene " + String(p.scenes.indexOf(s)+2).padStart(2,"0"),Rush.copyLayers(proposal.layers));
    Object.assign(next,properties);
    if (s.inspiration !== undefined) next.inspiration = structuredClone(s.inspiration);
    p.scenes.splice(p.scenes.indexOf(s)+1,0,next);
    p.current = next.id;
  } else {
    Object.assign(s,properties,{layers:proposal.layers});
  }
  changed();
  undoDirection = () => {
    if (next) {
      p.scenes.splice(p.scenes.indexOf(next),1);
      p.current = s.id;
    } else {
      delete s.duration;
      delete s.camera;
      Object.assign(s,before);
    }
    changed();
  };
  $("#undo-direction").hidden = false;
}

async function previewDirection(example) {
  const direction = example || scene().direction.trim();
  if (!direction) {
    $("#direction").focus();
    return notify("Describe how to arrange your library assets first.");
  }
  const revision = state.revision;
  const controller = new AbortController();
  const close = () => controller.abort();
  show("Reading direction",`<p class="direction-note">${esc(direction)}</p>
    <progress id="thinking" aria-label="Planning the layout"></progress>
    <button type="button" data-action="close">Cancel</button>`);
  const busy = $("#thinking");
  const active = () => busy.isConnected && dialog.open && !controller.signal.aborted;
  dialog.addEventListener("close",close,{once:true});
  const timeout = AbortSignal.timeout(90000);
  const signal = AbortSignal.any([controller.signal,timeout]);
  let ai = false, failed = false;
  try {
    ai = await checkEngine(AbortSignal.any([signal,AbortSignal.timeout(5000)]));
    if (!active()) return;
    engineStatus(ai);
    const plan = infer => Director.direct(state.assets,scene().layers,direction,infer,scene());
    let proposal;
    try {
      proposal = await plan(ai ? async request => {
        try { return await inferEdit(request,signal); }
        catch (error) { failed = true; throw error; }
      } : undefined);
    } catch (error) {
      if (!failed || !active()) throw error;
      ai = false;
      engineStatus(false);
      proposal = await plan();
    }
    if (!active()) return;
    const engine = ai ? "Local AI · Qwen" : localStudio ? "AI unavailable · Basic commands" : "Basic commands";
    const moving = Motion.animated(proposal) || proposal.layers.some(l => assetFor(l).files.some(f=>/^(video|audio)\//.test(f.type)));
    show("Scene preview",`
      ${example ? `<p class="direction-note">${esc(example)}</p>` : ""}
      ${moving ? playerHTML() : `<div class="proposal">${layersHTML(proposal.layers,false)}</div>`}
      <p>${engine}</p>
      <ul class="edit-list">${proposal.changes.map(change => `<li>${icon("check")}${esc(change)}</li>`).join("")}</ul>
      <label class="row"><input type="checkbox" name="newScene">Apply as a new scene</label>`,
      "Apply",form => {
        if (revision !== state.revision) throw Error("The scene changed. Preview the direction again.");
        applyDirection(proposal,form.has("newScene"),example === "Clear motion" ? scene().direction : direction);
      });
    if (moving) playScenes([proposal]);
  } catch (error) {
    if (!active()) return;
    show("No changes",`<p class="direction-note" role="alert">${esc(error.message)}</p>
      <p>${ai ? "Local AI · Qwen" : localStudio ? "AI unavailable · Basic commands" : "Basic commands"}</p>
      <button type="button" class="primary" data-action="close">Edit direction</button>`);
    dialog.addEventListener("close",() => $("#direction").focus(),{once:true});
  } finally {
    dialog.removeEventListener("close",close);
  }
}

function bindDirection() {
  checkEngine(AbortSignal.timeout(5000)).then(engineStatus);
  $("#engine").onclick = () => {
    const info = $("#engine").classList.contains("ready")
      ? "Qwen runs on this computer. It reads the direction, asset names, classifications and which assets are in the scene. Media files stay out of the prompt."
      : "Basic commands match names and keywords. Open Start-Rush.cmd for local AI.";
    show("Scene direction",`<p>${info}</p>
      <p>Join short edits with commas. Use “while” to overlap motions or “then” to play them in order. Preview with Ctrl + Enter and apply here or as a new scene.</p>
      <p>Try “Drive the van in from the left over 3 seconds, then zoom in over 2 seconds.” You can also pan, bounce, spin, float, flicker or fade. Use “Clear motion” to start over.</p>
      <button type="button" class="primary" data-action="close">Got it</button>`);
  };
  $("#direct").onclick = () => previewDirection();
  $("#direction").onkeydown = event => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.repeat) {
      event.preventDefault();
      previewDirection();
    }
  };
  $("#undo-direction").onclick = () => undoDirection?.();
}
