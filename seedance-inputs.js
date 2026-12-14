"use strict";
const sceneMedia = typeof module !== "undefined" ? require("./seedance-media.js") : SeedMedia;
const sceneModel = typeof module !== "undefined" ? require("./model.js") : Rush;

// Only the guide's visual is shared. Other attachments require an asset in the
// scene. Keep the guide first so its tag is stable across optional selections.
function seedSceneInputs(source,resolve) {
  const guide = sceneModel.inspiration(source,resolve);
  const files = [], seen = new Set();
  function add(asset,inspiration) {
    if (seen.has(asset.id)) return;
    seen.add(asset.id);
    const picture = !asset.art && sceneModel.picture(asset);
    const sound = asset.files.find(f=>f.type.startsWith("audio/"));
    if (asset.art || picture) {
      const video = picture && picture.type.startsWith("video/");
      files.push({name:picture?.name || asset.name,art:asset.art,file:picture || undefined,
        kind:video?"video":"image",active:true,inspiration});
    }
    if (inspiration && !source.layers.some(l=>l.assetId===asset.id)) return;
    for (const file of asset.files) {
      if (file!==picture) files.push({file,name:file.name,kind:file.type.split("/")[0],active:file===sound});
    }
  }
  if (guide?.assetId) add(resolve(guide),true);
  for (const l of source.layers) add(resolve(l),false);
  return {concept:guide?.text,files};
}

function seedPlan(prompt,concept,files,links) {
  if (!prompt.trim()) throw Error("Write a scene direction first.");
  if (links.some(url=>!sceneMedia.hosted(url))) throw Error("Enter a direct HTTPS video link or asset:// ID per line.");
  const guide = files.find(f=>f.inspiration);
  let text = prompt;
  if (concept) text += `\nScene inspiration: ${concept}`;
  if (guide) {
    const tag = guide.kind==="video" && guide.full ? "@video1" : "@image1";
    text += `\nUse ${tag} for atmosphere, lighting and visual continuity. Compose a fresh shot following the direction above.`;
  }
  const mode = files.length || links.length ? "references" : "text";
  if (text.length>4000) throw Error("Shorten the direction or inspiration to fit Seedance’s 4,000 character limit.");
  return {mode,files,links,text};
}

// Draw one isolated visual per reference. Layout geometry, motion and unrelated
// pixels never enter the request. Pad extreme aspect ratios without cropping.
async function seedStill(el,width,height) {
  if (!width || !height) throw Error("Cannot read the visual dimensions.");
  const scale = Math.min(1280/Math.max(width,height),Math.max(1,300/Math.min(width,height)));
  const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(300,w,Math.ceil(h/2.5));
  canvas.height = Math.max(300,h,Math.ceil(w/2.5));
  canvas.getContext("2d").drawImage(el,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
  const file = await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if (!file) throw Error("Cannot capture this image.");
  return {file,width:canvas.width,height:canvas.height};
}

async function seedAttachment({file:meta,art,kind,full}) {
  const file = art ? null : await fileData(meta.id);
  if (!art && !file) throw Error("The original file is unavailable.");
  const still = kind==="video" && !full;
  if (kind==="audio" || full) sceneMedia.format(file);
  const url = art ? Artwork[art] : URL.createObjectURL(file);
  const el = document.createElement(kind==="image" ? "img" : kind);
  let timer;
  try {
    await new Promise((resolve,reject)=>{
      timer = setTimeout(reject,15000);
      if (kind==="image") el.onload = resolve;
      else {
        el.preload = still ? "auto" : "metadata";
        el.onloadedmetadata = () => {
          if (!still) return resolve();
          if (!Number.isFinite(el.duration)) return reject();
          el.onseeked = resolve;
          el.currentTime = Math.max(0,el.duration-.05);
        };
      }
      el.onerror = reject;
      el.src = url;
    });
    const width = el.naturalWidth || el.videoWidth, height = el.naturalHeight || el.videoHeight;
    if (kind==="image" || still) return await seedStill(el,width,height);
    return {file,width,height,seconds:el.duration};
  } catch {
    throw Error("Cannot read this file. Try PNG, MP3, WAV or H.264 MP4.");
  } finally {
    clearTimeout(timer);
    el.removeAttribute("src");
    if (!art) URL.revokeObjectURL(url);
  }
}

async function seedBody(plan,duration,audio) {
  const task = {prompt:plan.text,duration,audio};
  if (plan.mode==="text") return task;
  const refs = [];
  for (const item of plan.files) {
    try {
      const ref = await seedAttachment(item);
      sceneMedia.describe([ref]);
      refs.push(ref);
    } catch (e) { throw Error(`${item.name} — ${e.message}`); }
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
