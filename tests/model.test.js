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
test("an inspiration-only draft stays in the project without adding empty footage",()=>{
  const state = Rush.demo(), p = state.projects[0];
  const draft = Rush.scene("Next shot");
  draft.inspiration = {assetId:state.assets[0].id};
  p.scenes.splice(1,0,draft);
  assert.deepEqual(Rush.timeline(p),[p.scenes[0],p.scenes[2]]);
  assert.equal(Rush.projectOnly(state).projects[0].scenes[1],draft);
  draft.layers = Rush.addAsset(state.assets,draft.layers,state.assets[0]);
  assert.deepEqual(Rush.timeline(p),p.scenes);
});
test("independent inspiration survives project export with a fresh asset ID",async()=>{
  const state = Rush.demo();
  const [first,second] = state.projects[0].scenes;
  const guitar = state.assets.find(a=>a.art==="guitar");
  first.inspiration = {assetId:guitar.id};
  second.inspiration = {text:"In the moonlight"};
  assert.deepEqual(Rush.uses(state,guitar.id),[first]);
  const {data} = await Rush.unpack(await Rush.archive(Rush.projectOnly(state)));
  Rush.validate(data);
  const [one,two] = data.projects[0].scenes;
  assert.notEqual(one.inspiration.assetId,guitar.id);
  assert.equal(one.inspiration.assetId,data.assets.find(a=>a.art==="guitar").id);
  assert.deepEqual(two.inspiration,second.inspiration);
  first.inspiration = null;
  assert.equal(Rush.validate(state),state);
  assert.ok(!Rush.projectOnly(state).assets.includes(guitar));
});
test("reject broken links, configurations and ambiguous inspiration in backups",()=>{
  const state = Rush.demo(), s = state.projects[0].scenes[0];
  const config = state.assets.find(a=>a.kind==="configuration");
  for (const value of [{assetId:"missing"},{assetId:config.id},{text:" "},{text:"a".repeat(1001)},
    {assetId:state.assets[0].id,text:"ambiguous"},{}]) {
    s.inspiration = value;
    assert.throws(()=>Rush.validate(state));
  }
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
