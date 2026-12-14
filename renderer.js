"use strict";

// Playback and capture share a clock and renderer. Drawing at a time never edits a layer.
class SceneFilm {
  constructor(canvas, scenes) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d",{alpha:false});
    this.scenes = scenes;
    this.total = scenes.reduce((sum,s) => sum + Motion.duration(s),0);
    this.assets = new Map();
    this.media = new Set();
    this.controller = new AbortController();
    this.muted = true;
    this.time = 0;
    this.index = -1;
    this.active = new Set();
  }
  key(layer) {
    return (layer.playMedia ? "play:" : "image:")+layer.assetId;
  }
  async prepare({visualsOnly=false}={}) {
    const layers = new Map(this.scenes.flatMap(s=>s.layers.map(l=>[this.key(l),l])));
    const image = async url => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    };
    const tasks = [...layers].map(async ([id,layer]) => {
      const a = assetFor(layer), item = {asset:a};
      this.assets.set(id,item);
      const playback = layer.playMedia && !visualsOnly;
      const visual = playback ? a.files.find(f=>!f.type.startsWith("audio/")) : Rush.imageFile(a);
      const audio = playback && a.files.find(f=>f.type.startsWith("audio/"));
      try {
        if (a.art) item.image = await image(Artwork[a.art]);
        else if (visual?.type.startsWith("image/")) item.image = await image(await urlFor(visual.id));
        else if (visual) item.image = item.video = await this.loadClip("video",visual);
        if (a.art === "fire") item.logs = await image(Artwork.logs);
        if (audio) item.audio = await this.loadClip("audio",audio);
      } catch {
        throw Error(`Can’t play media for ${a.name}. Check its attachments and browser support.`);
      }
    });
    await Promise.all(tasks);
  }
  async loadClip(tag,file) {
    const src = await urlFor(file.id);
    const signal = this.controller.signal;
    signal.throwIfAborted();
    const el = document.createElement(tag);
    this.media.add(el);
    el.playsInline = true;
    el.muted = true;
    el.preload = "auto";
    await new Promise((resolve,reject) => {
      el.onloadeddata = resolve;
      el.onerror = reject;
      signal.addEventListener("abort",reject,{once:true});
      el.src = src;
    });
    el.onseeked = () => { if (!this.running && !signal.aborted) this.paint(); };
    return el;
  }
  mute(value) {
    this.muted = value;
    for (const el of this.media) el.muted = value;
  }
  sync(time, running) {
    const {index,time:local} = Motion.at(this.scenes,time);
    if (this.index !== index) {
      for (const el of this.active) el.pause();
      this.active.clear();
      this.index = index;
      for (const l of this.scenes[index].layers) {
        const entry = this.assets.get(this.key(l));
        if (entry.video) this.active.add(entry.video);
        if (entry.audio) this.active.add(entry.audio);
      }
    }
    this.time = time;
    this.local = local;
    this.running = running;
    for (const el of this.active) {
      const ended = local >= el.duration;
      const seek = Math.min(local,el.duration);
      if (Math.abs(el.currentTime-seek) > (running ? .18 : .012)) el.currentTime = seek;
      if (running && !ended) {
        if (el.paused) el.play().catch(()=>{});
      } else el.pause();
    }
    this.paint();
  }
  paint() {
    if (this.index < 0) return;
    const ctx = this.ctx, {width:w,height:h} = this.canvas;
    const s = this.scenes[this.index], seconds = Motion.duration(s), t = this.local/seconds;
    const camera = Motion.view(s,t);
    ctx.fillStyle = "#172132";
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(w*(.5+camera.x),h*(.5+camera.y));
    ctx.scale(camera.zoom,camera.zoom);
    ctx.translate(-w/2,-h/2);
    for (const layer of s.layers) {
      const {asset,image,logs} = this.assets.get(this.key(layer));
      if (!image) continue;
      const iw = image.videoWidth || image.naturalWidth, ih = image.videoHeight || image.naturalHeight;
      if (!iw || !ih) continue;
      if (asset.kind === "environment") {
        const scale = Math.max(w/iw,h/ih);
        ctx.drawImage(image,(w-iw*scale)/2,(h-ih*scale)/2,iw*scale,ih*scale);
        continue;
      }
      const scale = layer.width*w/(100*iw);
      const p = Motion.pose(layer,t,seconds,ih*scale*100/h);
      ctx.save();
      ctx.translate(p.x*w/100,p.y*h/100);
      ctx.rotate(p.angle);
      ctx.scale(scale,scale);
      ctx.translate(-iw/2,-ih/2);
      ctx.globalAlpha = p.opacity;
      if (p.flicker && logs) {
        ctx.drawImage(logs,0,0);
        drawFlames(ctx,this.local);
      } else {
        ctx.drawImage(image,0,0);
        if (asset.art === "camper" && layer.motion?.some(c=>["move","enter","exit"].includes(c.kind))) {
          // Roll angle = distance / tire radius, in the camper artwork's coordinates.
          const rotation = p.travel*w/(100*scale*44);
          for (const x of [133,419]) {
            ctx.save();
            ctx.translate(x,265);
            ctx.rotate(rotation);
            ctx.fillStyle = "#ffdc90";
            for (let j=0;j<5;j++) {
              ctx.rotate(2*Math.PI/5);
              ctx.beginPath();
              ctx.arc(15,0,1.75,0,Math.PI*2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }
  dispose() {
    this.controller.abort();
    for (const el of this.media) {
      el.pause();
      el.onseeked = null;
      el.removeAttribute("src");
      el.load();
    }
    this.media.clear();
    this.assets.clear();
  }
}

// Flame tips, ground light and drifting embers are drawn independently above stationary logs.
function drawFlames(ctx,time) {
  const wave = (n,p=0) => Math.sin(n*time+p);
  const glow = ctx.createRadialGradient(110,130,0,110,130,155+12*wave(7));
  glow.addColorStop(0,"#ffcc5680");
  glow.addColorStop(.45,"#ff702834");
  glow.addColorStop(1,"#ff902000");
  ctx.fillStyle = glow;
  ctx.fillRect(-65,-50,350,350);
  function flame(x,r,height,drift,color) {
    const top = 172-height;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x,174);
    ctx.bezierCurveTo(x-r*1.7,168,x-r,top+height*.58,x-r*.92,top+height*.34);
    ctx.quadraticCurveTo(x-r*.2,top+height*.69,x+drift,top);
    ctx.bezierCurveTo(x+r,top+height*.26,x+r*1.65,164,x,174);
    ctx.fill();
  }
  const lean = 15*wave(6)+7*wave(11);
  flame(111,57,138+16*wave(9),lean-12,"#ff4219");
  flame(143,29,82+19*wave(8,1),lean+24,"#ff5416");
  flame(109,42,105+14*wave(11),-lean+9,"#ff9e23");
  flame(110,23,57+12*wave(9,2),lean*.5,"#fff59e");
  for (let i=0;i<13;i++) {
    const age = (time*(.64+(i%5)*.12)+i*.279)%1;
    const x = 110 + 39*wave(.5,i*5) + 21*age*wave(4,i);
    ctx.fillStyle = i%2 ? "#ffbc44" : "#fff896";
    ctx.beginPath();
    ctx.ellipse(x,129-age*185,2.1*(1-age),4*(1-age),wave(3,i)*.4,0,2*Math.PI);
    ctx.fill();
  }
}
