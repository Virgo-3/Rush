// The same model runs in the browser and in the dependency-free Node tests.
"use strict";
const Rush = (motion => {
  const uid = () => crypto.randomUUID();
  const kinds = ["object", "configuration", "environment"];
  const presets = {
    camper: ["Camper van", "Vehicles", "Vans", "Vintage camper", 33],
    fire: ["Campfire", "Nature", "Fire", "Campfire", 13],
    sunset: ["Sunset lake", "Landscape", "Lakes", "Alpine sunset"],
    tent: ["Canvas tent", "Equipment", "Shelter", "A-frame tent", 27],
    night: ["Blue hour", "Landscape", "Lakes", "Alpine twilight"],
    guitar: ["Acoustic guitar", "Instruments", "Strings", "Acoustic guitar", 12],
    pack: ["Trail pack", "Equipment", "Bags", "Backpack", 10],
  };
  const scene = (name, layers = []) => ({ id: uid(), name, layers, references: [], direction: "" });
  function project(name, first = scene("Scene 01")) {
    return { id: uid(), name, scenes: [first], current: first.id };
  }
  function layer(asset, x = 50, y = 50, width = presets[asset.art]?.[4] ?? 30) {
    return { id: uid(), assetId: asset.id, x, y, width };
  }
  const copyLayers = layers => layers.map(l => ({ ...structuredClone(l), id: uid() }));
  function demo() {
    const assets = Object.entries(presets).map(([art, [name, klass, category, type, width]]) => ({
      id: uid(), art, name, klass, category, type, notes: "", files: [],
      kind: width ? "object" : "environment",
    }));
    const [van, fire, lake, tent, night, , pack] = assets;
    const camp = [layer(tent, 42, 76), layer(fire, 64, 80), layer(pack, 27, 81)];
    assets.splice(6, 0, {
      id: uid(), name: "Base camp", kind: "configuration", klass: "Outdoors",
      category: "Camping", type: "Campsite", notes: "", files: [], layers: camp,
    });
    const first = scene("Golden hour", [layer(lake), layer(van, 34, 73), layer(fire, 65, 80)]);
    first.duration = 6;
    first.layers[1].motion = [{kind:"enter",dir:"left",start:0,end:2/3}];
    first.layers[2].motion = [{kind:"flicker",dir:"none",start:0,end:1}];
    first.camera = [{kind:"zoomIn",dir:"none",start:0,end:1}];
    first.direction = "Drive the van in from the left over 4 seconds while the campfire flickers and the camera slowly zooms in over 6 seconds.";
    const p = project("The Long Way Home", first);
    const second = scene("After dark", [layer(night), ...copyLayers(camp)]);
    second.camera = [{kind:"pan",dir:"right",start:0,end:1}];
    second.layers[2].motion = [{kind:"flicker",dir:"none",start:0,end:1}];
    second.direction = "Pan right for 5 seconds while the campfire flickers.";
    p.scenes.push(second);
    return { assets, projects: [p], current: p.id, revision: 0 };
  }

  const imageFile = a => a.files.find(f => f.type.startsWith("image/"));
  const hasImage = a => Boolean(a.art || imageFile(a));
  const isClip = f => /^(audio|video)\//.test(f.type);
  const clipsOnly = a => !hasImage(a) && a.files.some(isClip);
  const referenceFile = (ref,resolve) => resolve(ref).files.find(f => f.id === ref.fileId);

  // Keep playback of finished shots and older projects separate from the image
  // layout. Only explicit references are eligible for generation.
  function resultScene(name,asset) {
    return scene(name,[{...layer(asset),playMedia:true}]);
  }
  function upgradeScenes(state) {
    const byId = new Map(state.assets.map(a=>[a.id,a]));
    for (const p of state.projects) for (const s of p.scenes) {
      if (s.references !== undefined) continue;
      s.references = [];
      for (const l of s.layers) {
        const a = byId.get(l.assetId);
        const visual = !a.art && a.files.find(f=>!f.type.startsWith("audio/"));
        const sound = a.files.find(f=>f.type.startsWith("audio/"));
        for (const f of a.files) {
          if (!isClip(f) || (f !== visual && f !== sound)) continue;
          l.playMedia = true;
          if (!s.references.some(r=>r.fileId===f.id)) s.references.push({assetId:a.id,fileId:f.id});
        }
      }
    }
    return state;
  }

  function addAsset(assets, layers, asset) {
    if (clipsOnly(asset)) return [...layers];
    const additions = asset.kind === "configuration" ? copyLayers(asset.layers) : [layer(asset)];
    const clips = new Set(assets.filter(clipsOnly).map(a=>a.id));
    const backgrounds = new Set(assets.filter(a => a.kind === "environment").map(a => a.id));
    const result = [...layers];
    for (const entry of additions) {
      if (clips.has(entry.assetId)) continue;
      delete entry.playMedia;
      if (backgrounds.has(entry.assetId)) {
        if (backgrounds.has(result[0]?.assetId)) result.shift();
        result.unshift(entry);
      } else {
        result.push(entry);
      }
    }
    return result;
  }

  function uses(state, assetId) {
    return [...state.assets.filter(a => a.kind === "configuration"),
            ...state.projects.flatMap(p => p.scenes)]
      .filter(s => s.layers.some(l => l.assetId === assetId) ||
        s.references?.some(r => r.assetId === assetId));
  }

  function projectOnly(state) {
    const p = state.projects.find(p => p.id === state.current);
    const used = new Set(p.scenes.flatMap(s => s.layers.map(l => l.assetId)));
    for (const s of p.scenes) for (const ref of s.references || []) used.add(ref.assetId);
    return { ...state, projects: [p], assets: state.assets.filter(a => used.has(a.id)) };
  }

  const mediaTypes = /^(image\/(png|jpeg|webp|gif|avif|bmp)|video\/(mp4|webm|ogg|quicktime)|audio\/(mpeg|mp3|mp4|wav|wave|x-wav|ogg|webm|aac|flac|x-m4a))$/;
  function validate(state) {
    const check = ok => { if (!ok) throw Error("Invalid Rush workspace or missing media information."); };
    const string = s => typeof s === "string";
    const named = s => string(s) && s.trim().length > 0;
    const ids = list => {
      check(Array.isArray(list) && list.every(item => named(item.id)));
      const set = new Set(list.map(item => item.id));
      check(set.size === list.length);
      return set;
    };
    check(ids(state.projects).has(state.current));
    ids(state.assets);
    const byId = new Map(state.assets.map(a => [a.id, a]));
    const files = state.assets.flatMap(a => a.files);
    ids(files);
    for (const f of files) {
      check(named(f.name) && string(f.type) && mediaTypes.test(f.type) &&
        Number.isSafeInteger(f.size) && f.size > 0);
    }
    function validateLayers(layers) {
      ids(layers);
      layers.forEach((l, i) => {
        const kind = byId.get(l.assetId)?.kind;
        check(kind === "object" || (kind === "environment" && i === 0));
        check(l.playMedia === undefined || typeof l.playMedia === "boolean");
        check(motion.valid(l.motion) && (kind === "object" || !l.motion?.length));
        check([l.x, l.y, l.width].every(n => Number.isFinite(n) && n >= 0 && n <= 100) && l.width >= 1);
      });
    }
    for (const a of state.assets) {
      check(kinds.includes(a.kind) && named(a.name) && Array.isArray(a.files));
      check([a.klass, a.category, a.type, a.notes].every(string));
      check(!a.art || (typeof a.art === "string" && Object.hasOwn(presets, a.art)));
      if (a.kind === "configuration") {
        validateLayers(a.layers);
        check(a.layers.length > 0 && !a.files.length && !a.art);
      }
    }
    for (const p of state.projects) {
      check(named(p.name) && ids(p.scenes).has(p.current));
      for (const s of p.scenes) {
        check(named(s.name) && string(s.direction));
        if (s.references !== undefined) {
          check(Array.isArray(s.references));
          const seen = new Set();
          for (const ref of s.references) {
            check(byId.get(ref?.assetId)?.files.some(f=>f.id===ref.fileId && isClip(f)));
            check(!seen.has(ref.fileId));
            seen.add(ref.fileId);
          }
        }
        check((s.duration === undefined || motion.validTime(s.duration)) && motion.valid(s.camera,true));
        validateLayers(s.layers);
      }
    }
    return state;
  }

  // Blobs follow a length-prefixed UTF-8 manifest. No base64 expansion of videos.
  const signature = "RUSH/1\n";
  async function archive(state, readFile) {
    validate(state);
    const header = new TextEncoder().encode(JSON.stringify(state));
    const size = new DataView(new ArrayBuffer(4));
    size.setUint32(0, header.length);
    const parts = [signature, size, header];
    for (const f of state.assets.flatMap(a => a.files)) {
      const blob = await readFile(f.id);
      if (blob?.size !== f.size) throw Error("Media unavailable: " + f.name);
      parts.push(blob);
    }
    return new Blob(parts, { type: "application/octet-stream" });
  }

  async function unpack(blob) {
    const start = signature.length + 4;
    if (await blob.slice(0, signature.length).text() !== signature || blob.size < start)
      throw Error("Choose a .rush backup created by Rush.");
    const size = new DataView(await blob.slice(signature.length, start).arrayBuffer()).getUint32(0);
    let offset = start + size;
    if (size > 64 * 1024 * 1024 || offset > blob.size) throw Error("Invalid backup header.");
    const data = validate(JSON.parse(await blob.slice(start, offset).text()));
    // Always import a copy. Never overwrite existing IDs, even on a second import.
    const ids = new Map(data.assets.map(a => [a.id, uid()]));
    const fileIds = new Map();
    const files = new Map();
    function remap(layers) {
      for (const l of layers) {
        l.id = uid();
        l.assetId = ids.get(l.assetId);
      }
    }
    for (const a of data.assets) {
      a.id = ids.get(a.id);
      if (a.kind === "configuration") remap(a.layers);
      for (const f of a.files) {
        const oldId = f.id;
        f.id = uid();
        fileIds.set(oldId,f.id);
        files.set(f.id, blob.slice(offset, offset + f.size, f.type));
        offset += f.size;
      }
    }
    if (offset !== blob.size) throw Error("Damaged or incomplete media in backup.");
    for (const p of data.projects) {
      const active = p.id === data.current;
      p.id = uid();
      if (active) data.current = p.id;
      for (const s of p.scenes) {
        const current = p.current === s.id;
        s.id = uid();
        if (current) p.current = s.id;
        remap(s.layers);
        for (const ref of s.references || []) {
          ref.assetId = ids.get(ref.assetId);
          ref.fileId = fileIds.get(ref.fileId);
        }
      }
    }
    return { data:upgradeScenes(data), files };
  }

  return { uid, kinds, scene, project, demo, addAsset, copyLayers, uses, projectOnly,
    imageFile, hasImage, isClip, clipsOnly, referenceFile, resultScene, upgradeScenes,
    mediaTypes, validate, archive, unpack };
})(typeof module === "undefined" ? Motion : require("./motion.js"));
if (typeof module !== "undefined") module.exports = Rush;
