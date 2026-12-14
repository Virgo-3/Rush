"use strict";
const sceneMedia = typeof module !== "undefined" ? require("./seedance-media.js") : SeedMedia;

const sceneModel = typeof module !== "undefined" ? require("./model.js") : Rush;

// The stage contributes only its image composition. Extra original images are
// opt-in. The Inspiration list is the sole source of local audio and video.
function seedSceneInputs(source,resolve) {
  const files = [], seen = new Set();
  let visual = false;
  for (const layer of source.layers) {
    if (seen.has(layer.assetId)) continue;
    seen.add(layer.assetId);
    const asset = resolve(layer);
    if (sceneModel.hasImage(asset)) visual = true;
    for (const file of asset.files) {
      if (file.type.startsWith("image/")) files.push({file,active:false});
    }
  }
  for (const ref of source.references || []) {
    const file = sceneModel.referenceFile(ref,resolve);
    files.push({file,active:true});
  }
  return {visual,files};
}

// Match the stage as composed, before any local motion or camera cues.
async function seedLayout(source) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const layout = {...source,camera:[],layers:source.layers.map(l=>({...l,motion:[]}))};
  const film = new SceneFilm(canvas,[layout]);
  try {
    await film.prepare({visualsOnly:true});
    film.sync(0,false);
    return canvas;
  } finally { film.dispose(); }
}

async function seedAttachment(meta) {
  const file = await fileData(meta.id);
  if (!file) throw Error("The original file is unavailable.");
  const {kind} = sceneMedia.format(file);
  const url = URL.createObjectURL(file);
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
      el.src = url;
    });
    return {file,width:el.naturalWidth || el.videoWidth,height:el.naturalHeight || el.videoHeight,seconds:el.duration};
  } catch {
    throw Error("Cannot read this file. Try PNG, MP3, WAV or H.264 MP4.");
  } finally {
    clearTimeout(timer);
    el.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

function seedPlan(prompt,visual,files,links) {
  const mixed = files.length+links.length>0;
  const guide = mixed && visual;
  const text = guide ? `${prompt}\nUse @image1 as the opening composition.` : prompt;
  if (!prompt.trim()) throw Error("Write a scene direction first.");
  if (text.length>4000) throw Error("Shorten the direction to fit Seedance’s 4,000 character limit.");
  if (links.some(url=>!sceneMedia.hosted(url))) throw Error("Enter a direct HTTPS video link or asset:// ID per line.");
  const mode = mixed ? "references" : visual ? "frame" : "text";
  return {mode,visual,files,links,text};
}

async function seedBody(plan,source,duration,audio) {
  const task = {prompt:plan.text,duration,audio};
  if (plan.mode==="text") return task;
  const canvas = plan.visual ? await seedLayout(source) : null;
  if (plan.mode==="frame") return {...task,frame:canvas.toDataURL("image/png")};

  const refs = [];
  if (canvas) {
    const file = await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if (!file) throw Error("Could not capture the scene layout.");
    refs.push({file,width:canvas.width,height:canvas.height});
  }
  for (const file of plan.files) {
    try {
      const ref = await seedAttachment(file);
      sceneMedia.describe([ref]);
      refs.push(ref);
    } catch (e) { throw Error(`${file.name} — ${e.message}`); }
  }
  refs.push(...plan.links.map(url=>({url})));
  const tags = sceneMedia.describe(refs);
  const body = new FormData();
  const references = refs.map(({file,url,width,height,seconds},i)=>{
    if (file) body.append("ref-"+i,file,"ref-"+i+"."+tags[i].ext);
    return {url,width,height,seconds};
  });
  body.append("task",JSON.stringify({...task,references}));
  return body;
}

if (typeof module !== "undefined") module.exports = {seedSceneInputs,seedPlan,seedBody};
