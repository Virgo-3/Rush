"use strict";

let stopPlayback;
function releasePlayback() {
  stopPlayback?.();
  stopPlayback = undefined;
}
function timecode(time) {
  const ticks = Math.round(time*10);
  return `${Math.floor(ticks/600)}:${String(Math.floor(ticks/10)%60).padStart(2,"0")}.${ticks%10}`;
}
function playerHTML() {
  return `<div class="player">
    <canvas class="proposal" id="movie" width="1280" height="720" aria-label="Animation preview"></canvas>
    <div class="transport">
      <button type="button" class="square" id="toggle-play" aria-label="Play" disabled>${icon("play")}</button>
      <input id="scrub" type="range" min="0" step="0.01" value="0" aria-label="Playback position" disabled>
      <output id="counter">Loading…</output>
      <button type="button" class="square" id="sound" aria-label="Unmute" hidden>${icon("muted")}</button>
    </div></div>`;
}
async function playScenes(scenes, muted = true) {
  releasePlayback();
  const film = new SceneFilm($("#movie"),scenes);
  const toggle = $("#toggle-play"), slider = $("#scrub"), clock = $("#counter");
  const caption = $("#now-playing"), sound = $("#sound");
  let frame, origin;
  const seek = (at,playing) => {
    cancelAnimationFrame(frame);
    const time = Math.min(film.total,Math.max(0,at));
    const run = playing && time < film.total;
    if (run !== film.running) {
      toggle.innerHTML = icon(run ? "pause" : "play");
      toggle.setAttribute("aria-label", run ? "Pause" : time >= film.total ? "Replay" : "Play");
    }
    film.sync(time,run);
    slider.value = time;
    slider.style.setProperty("--played",time/film.total*100+"%");
    const value = `${timecode(time)} / ${timecode(film.total)}`;
    if (clock.textContent !== value) clock.textContent = value;
    if (caption && caption.dataset.index !== String(film.index)) {
      caption.dataset.index = film.index;
      caption.textContent = scenes[film.index].name;
    }
    if (run) frame = requestAnimationFrame(now=>seek((now-origin)/1000,true));
  };
  const start = time => {
    origin = performance.now()-time*1000;
    seek(time,true);
  };
  const visibility = () => { if (document.hidden) seek(film.time,false); };
  stopPlayback = () => {
    document.removeEventListener("visibilitychange",visibility);
    cancelAnimationFrame(frame);
    film.dispose();
  };
  try {
    await film.prepare();
    if (film.controller.signal.aborted) return;
    slider.max = film.total;
    slider.disabled = toggle.disabled = false;
    toggle.onclick = () => {
      if (film.running) seek(film.time,false);
      else start(film.time >= film.total ? 0 : film.time);
    };
    slider.oninput = () => seek(Number(slider.value),false);
    const setMute = value => {
      film.mute(value);
      sound.setAttribute("aria-label",value ? "Unmute" : "Mute");
      sound.innerHTML = icon(value ? "muted" : "sound");
    };
    sound.hidden = !film.media.size;
    sound.onclick = () => setMute(!film.muted);
    setMute(muted);
    document.addEventListener("visibilitychange",visibility);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) seek(0,false);
    else start(0);
  } catch (error) {
    if (!film.controller.signal.aborted) {
      clock.textContent = "Unavailable";
      $("#problem").textContent = error.message;
      if ($("dialog .actions .primary")) $("dialog .actions .primary").disabled = true;
      releasePlayback();
    }
  }
}

function playback(all = false) {
  const s = scene();
  const scenes = all ? Rush.timeline(project()) : [s];
  const first = s.layers.map(assetFor).find(a => a.kind === "object");
  const sample = first?.art === "camper" ? `Drive ${first.name} in from the left over 4 seconds while the camera zooms in over 6 seconds.` :
    first ? `Fade in ${first.name} over 2 seconds, then slowly zoom in.` : "Slowly zoom in over 5 seconds.";
  show("Playback",`
    <div class="scope">
      <button type="button" aria-pressed="${!all}" id="play-scene" ${Rush.inspirationOnly(s)?"disabled":""}>This scene</button>
      <button type="button" aria-pressed="${all}" id="play-project">Full project</button>
    </div>
    ${playerHTML()}
    <div class="row playback-info">
      <strong id="now-playing"></strong><span class="spacer"></span>
      ${all ? `<small>${scenes.length} ${scenes.length === 1 ? "scene" : "scenes"}</small>` :
        `<label class="row">Seconds <input type="number" id="length" step="any" min=".5" max="120" value="${Motion.duration(s)}"></label>`}
    </div>
    ${!all && s.layers.length ? `<div class="row motion-options">
      ${Motion.animated(s) ? '<button type="button" id="clear-motion">Clear motion</button>' : ""}
      <span class="spacer"></span><button type="button" id="sample-motion" class="outlined">Try an example</button>
    </div>` : ""}`);
  $("#play-scene").onclick = () => playback(false);
  $("#play-project").onclick = () => playback(true);
  if ($("#length")) $("#length").onchange = event => {
    const value = event.target.valueAsNumber;
    if (!Motion.validTime(value)) {
      event.target.value = Motion.duration(s);
      $("#problem").textContent = "Use 0.5 to 120 seconds.";
      return;
    }
    $("#problem").textContent = "";
    if (Motion.duration(s) === value) return;
    s.duration = value;
    changed();
    playScenes(scenes,false);
  };
  if ($("#clear-motion")) $("#clear-motion").onclick = () => previewDirection("Clear motion");
  if ($("#sample-motion")) $("#sample-motion").onclick = () => previewDirection(sample);
  playScenes(scenes,false);
}

// Chromium's streaming WebM omits the duration. Add it only for its known open-ended
// Segment and millisecond timestamp scale. Other encoders' headers are left intact.
// https://www.matroska.org/technical/elements.html#Duration
async function timedWebM(blob,seconds) {
  const head = new Uint8Array(await blob.slice(0,256).arrayBuffer());
  const bytes = String.fromCharCode(...head);
  const segment = "\x18\x53\x80\x67\x01\xff\xff\xff\xff\xff\xff\xff\x15\x49\xa9\x66";
  const pos = bytes.indexOf(segment);
  if (pos < 0) return blob;
  const sizeAt = pos+segment.length;
  const size = head[sizeAt]-128;
  if (size < 7 || size > 115 || sizeAt+1+size > head.length) return blob;
  const info = bytes.slice(sizeAt+1,sizeAt+1+size);
  if (!info.startsWith("\x2a\xd7\xb1\x83\x0f\x42\x40") || info.includes("\x44\x89")) return blob;
  const duration = new Uint8Array(11);
  duration.set([0x44,0x89,0x88]);
  new DataView(duration.buffer).setFloat64(3,seconds*1000);
  head[sizeAt] += duration.length;
  const end = sizeAt+1+size;
  return new Blob([head.subarray(0,end),duration,blob.slice(end)],{type:blob.type});
}

// Record the same canvas and local clip audio used in playback. No microphone or screen capture.
async function exportMovie(all) {
  const scenes = all ? Rush.timeline(project()) : [scene()];
  const name = all ? project().name : scene().name;
  const mime = ["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"]
    .find(type=>window.MediaRecorder?.isTypeSupported(type));
  if (!mime || !HTMLCanvasElement.prototype.captureStream) throw Error("WebM export requires a compatible desktop browser.");
  show("Exporting video",`
    <canvas id="movie" class="proposal" width="1280" height="720" aria-label="Video export"></canvas>
    <progress id="export-progress" aria-label="Video progress"></progress>
    <p id="export-status">Preparing media… Keep this tab visible until export finishes.</p>
    <button type="button" data-action="close">Cancel</button>`);
  const film = new SceneFilm($("#movie"),scenes);
  const signal = film.controller.signal;
  const audio = scenes.some(s => s.layers.some(l=>assetFor(l).files.some(f=>/^(audio|video)\//.test(f.type)))) ?
    new AudioContext() : null;
  let recorder, stream, frame;
  const visibility = () => { if (document.hidden) fail("Export paused by the browser. Keep the tab visible and try again."); };
  function fail(message) {
    if (signal.aborted) return;
    releasePlayback();
    show("Video export stopped",`<p>${esc(message)}</p><button type="button" data-action="close">Close</button>`);
  }
  stopPlayback = () => {
    document.removeEventListener("visibilitychange",visibility);
    cancelAnimationFrame(frame);
    film.dispose();
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach(track=>track.stop());
    audio?.close();
  };
  try {
    document.addEventListener("visibilitychange",visibility);
    await film.prepare();
    if (signal.aborted) return;
    if (document.hidden) return visibility();
    stream = film.canvas.captureStream(30);
    if (audio && film.media.size) {
      const output = audio.createMediaStreamDestination();
      for (const el of film.media) audio.createMediaElementSource(el).connect(output);
      stream.addTrack(output.stream.getAudioTracks()[0]);
      film.mute(false);
      await audio.resume();
      if (signal.aborted) return;
    }
    const chunks = [];
    recorder = new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5500000});
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onerror = () => fail("The browser couldn’t encode this video.");
    recorder.onstop = async () => {
      if (signal.aborted) return;
      if (!chunks.length) return fail("The browser didn’t produce any frames.");
      const movie = new Blob(chunks,{type:"video/webm"});
      const file = await timedWebM(movie,film.total).catch(()=>movie);
      if (signal.aborted) return;
      download(file,name+".webm");
      releasePlayback();
      dialog.close();
      notify("Video exported");
    };
    const progress = $("#export-progress"), status = $("#export-status");
    progress.max = film.total;
    film.sync(0,false);
    recorder.start(1000);
    const origin = performance.now();
    function advance(now) {
      const elapsed = Math.max(0,Math.min(film.total,(now-origin)/1000));
      film.sync(elapsed,elapsed < film.total);
      progress.value = elapsed;
      status.textContent = `${timecode(elapsed)} / ${timecode(film.total)} · Keep this tab visible.`;
      if (elapsed >= film.total) recorder.stop();
      else frame = requestAnimationFrame(advance);
    }
    advance(origin);
  } catch (error) {
    fail(error.message);
  }
}
