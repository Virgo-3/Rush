const { test } = require("node:test");
const assert = require("node:assert/strict");
const Rush = require("../model");

test("a project starts with one editable scene",()=>{
  const p = Rush.project("Pilot");
  assert.equal(p.scenes.length,1);
  assert.equal(p.current,p.scenes[0].id);
  assert.deepEqual(p.scenes[0].layers,[]);
});
test("switching environments keeps object positions and order",()=>{
  const {assets,projects} = Rush.demo();
  const layers = projects[0].scenes[0].layers;
  const night = assets.find(a => a.art === "night");
  const replaced = Rush.addAsset(assets,layers,night);
  assert.equal(replaced[0].assetId, night.id);
  assert.deepEqual(replaced.slice(1),layers.slice(1));
  assert.notEqual(replaced[0].assetId,layers[0].assetId);
});
test("the same object can appear independently more than once",()=>{
  const {assets} = Rush.demo();
  const first = Rush.addAsset(assets,[],assets[0]);
  const second = Rush.addAsset(assets,first,assets[0]);
  assert.notEqual(second[1].id,second[0].id);
  second[1].width = 1;
  assert.notEqual(second[1].width,second[0].width);
});
test("configurations expand by value with unique placements",()=>{
  const state = Rush.demo();
  const group = state.assets.find(a => a.kind === "configuration");
  const added = Rush.addAsset(state.assets,[],group);
  assert.equal(added.length,group.layers.length);
  added[0].x = 0;
  assert.notEqual(group.layers[0].x,0);
  assert.notEqual(added[0].id,group.layers[0].id);
  const uses = Rush.uses(state,added[0].assetId);
  assert.ok(uses.includes(group));
  assert.ok(uses.includes(state.projects[0].scenes[1]));
});
test("isolated project export omits unused assets and other projects",()=>{
  const state = Rush.demo();
  state.projects.push(Rush.project("Invisible"));
  const sub = Rush.validate(Rush.projectOnly(state));
  assert.equal(sub.projects.length,1);
  assert.ok(sub.assets.every(a => Rush.uses(sub,a.id).length));
  assert.ok(!sub.assets.some(a=>a.art==="guitar"));
});
function mediaFixture() {
  const state = Rush.demo(), s = state.projects[0].scenes[0];
  const clip = {id:Rush.uid(),type:"video/mp4",name:"motion.mp4",size:3};
  const a = {id:Rush.uid(),name:"Motion",kind:"object",klass:"",category:"",type:"",notes:"",files:[clip]};
  state.assets.push(a);
  return {state,s,a,clip,ref:{assetId:a.id,fileId:clip.id}};
}
test("inspiration survives a project backup, remaps both IDs and stays local to the scene",async()=>{
  const {state,s,a,clip,ref} = mediaFixture();
  s.references.push(ref);
  const second = state.projects[0].scenes[1];
  assert.deepEqual(second.references,[]);
  assert.deepEqual(Rush.uses(state,a.id),[s]);
  const media = new Blob(["123"],{type:clip.type});
  const backup = await Rush.archive(Rush.projectOnly(state),id=>id===clip.id && media);
  const {data,files} = await Rush.unpack(backup);
  Rush.validate(data);
  const [copy] = data.projects[0].scenes[0].references;
  assert.notEqual(copy.assetId,a.id);
  assert.notEqual(copy.fileId,clip.id);
  assert.equal(Rush.referenceFile(copy,r=>data.assets.find(asset=>asset.id===r.assetId)).name,clip.name);
  assert.equal(await files.get(copy.fileId).text(),"123");
  s.references.pop();
  assert.deepEqual(Rush.uses(state,a.id),[]);
  assert.ok(!Rush.projectOnly(state).assets.includes(a));
});
test("backups reject mismatched, duplicate and non-clip references",()=>{
  const {state,s,clip,ref} = mediaFixture();
  for (const refs of [null,[ref,ref],[{...ref,fileId:"missing"}],[{...ref,assetId:state.assets[0].id}]]) {
    s.references = refs;
    assert.throws(()=>Rush.validate(state),/Invalid/);
  }
  s.references = [ref];
  clip.type = "image/png";
  assert.throws(()=>Rush.validate(state),/Invalid/);
});
test("audio and video cannot become new spatial layers, including through a configuration",()=>{
  const {state,s,a} = mediaFixture();
  const old = Rush.resultScene("Output",a);
  assert.ok(old.layers[0].playMedia);
  assert.deepEqual(old.references,[]);
  assert.deepEqual(Rush.addAsset(state.assets,s.layers,a),s.layers);
  const group = state.assets.find(item=>item.kind==="configuration");
  group.layers.push(...old.layers);
  assert.ok(Rush.addAsset(state.assets,[],group).every(l=>l.assetId!==a.id));
});
test("legacy scenes retain playback and list previously active clips exactly once",async()=>{
  const {state,s,a,ref} = mediaFixture();
  delete s.references;
  const track = {id:Rush.uid(),type:"audio/wav",name:"track.wav",size:3};
  a.files.push(track,{...track,id:Rush.uid(),name:"unused.wav"});
  const old = {...s.layers[1],assetId:a.id,id:Rush.uid()};
  s.layers.push(old,...Rush.copyLayers([old]));
  const {data} = await Rush.unpack(await Rush.archive(state,()=>new Blob(["123"])));
  assert.equal(data.projects[0].scenes[0].references.length,2);
  Rush.upgradeScenes(state);
  assert.deepEqual(s.references,[ref,{assetId:a.id,fileId:track.id}]);
  assert.ok(s.layers.slice(-2).every(l=>l.playMedia));
  s.references = [];
  Rush.upgradeScenes(state);
  assert.deepEqual(s.references,[]);
});
test("backup preserves binary media, Unicode and links without ID collisions",async()=>{
  const state = Rush.demo();
  const a = state.assets[0];
  a.name = "⭐ Le véhicule";
  const file = new Blob([new Uint8Array([0,21,243,255])],{type:"audio/wav"});
  a.files.push({id:Rush.uid(),name:"test.wav",size:file.size,type:file.type});
  const backup = await Rush.archive(state,()=>file);
  const {data,files} = await Rush.unpack(backup);
  Rush.validate(data);
  assert.notEqual(data.current,state.current);
  assert.notEqual(data.assets[0].id,a.id);
  assert.equal(data.assets[0].name,a.name);
  const media = files.get(data.assets[0].files[0].id);
  assert.equal(media.type,file.type);
  assert.deepEqual(await media.arrayBuffer(),await file.arrayBuffer());
  assert.equal(Rush.uses(data,data.assets[0].id).length,1);
  await assert.rejects(Rush.unpack(backup.slice(0,-1)),/incomplete/);
  await assert.rejects(Rush.archive(state,()=>undefined),/unavailable/);
});
test("bad archives, active content, broken references and invalid positions fail validation",async()=>{
  await assert.rejects(Rush.unpack(new Blob(["not a backup"])),/backup/);
  for (const change of [
    s=>s.current="unknown",
    s=>s.assets[0].art="__proto__",
    s=>s.assets[0].files.push({id:"bad",type:"text/html",name:"test",size:4}),
    s=>s.assets.push(s.assets[0]),
    s=>s.projects[0].scenes[0].layers[0].assetId="missing",
    s=>s.projects[0].scenes[0].layers[0].width=Infinity,
    s=>s.projects[0].scenes[0].layers[0].x=-1,
    s=>s.projects[0].scenes[0].layers.reverse(),
  ]) {
    const state = Rush.demo();
    change(state);
    assert.throws(()=>Rush.validate(state),/Invalid/);
  }
});
