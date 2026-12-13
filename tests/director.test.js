"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Rush = require("../model.js");
const {direct} = require("../director.js");
const layout = "Switch to Blue hour, move the van to the left, center the campfire and add a tent on the right.";

function fixture() {
  const state = Rush.demo();
  const s = state.projects[0].scenes[0];
  const {assets} = state;
  const art = layer => assets.find(a => a.id === layer.assetId).art;
  const plan = (text, infer) => direct(assets,s.layers,text,infer);
  return {state, s, assets, art, plan};
}

test("basic preview makes an editable layout without touching the original", async () => {
  const {state, s, art, plan} = fixture();
  const before = structuredClone(state);
  const result = await plan(layout);
  assert.deepEqual(state,before);
  assert.deepEqual(result.layers.map(art),["night","camper","fire","tent"]);
  assert.deepEqual(result.layers.slice(1).map(l => l.x),[22,50,78]);
  assert.equal(result.changes.length,4);
  s.layers = result.layers;
  Rush.validate(state);
});

test("primary interpreter receives the library and decides the edits", async () => {
  const {s,assets,plan} = fixture();
  assets[0].notes = "private note";
  assets[0].files.push({id:"private",type:"audio/wav",name:"secret.wav",size:80});
  const requests = [];
  const result = await plan("Let the van dominate, then bring it forward", async req => {
    requests.push(req);
    return {asset:"Camper van",action:requests.length === 1 ? "enlarge" : "front",position:"keep"};
  });
  assert.equal(requests.length,2);
  for (const req of requests) {
    assert.equal(req.model,"rush-qwen");
    assert.match(req.messages.at(-1).content,/Vintage camper.*in scene/);
    assert.doesNotMatch(JSON.stringify(req),/secret.wav|private note/);
    assert.deepEqual(req.response_format.json_schema.schema.properties.asset.enum,["Camper van"]);
  }
  assert.equal(result.layers.at(-1).id,s.layers[1].id);
  assert.equal(result.layers.at(-1).width,41);
  assert.equal(s.layers[1].width,33);
});

test("a named backdrop and a configuration can share a clause", async () => {
  const {s,art,plan} = fixture();
  s.layers = [];
  const result = await plan("Set up base camp at twilight");
  assert.deepEqual(result.layers.map(art),["night","tent","fire","pack"]);
  const tent = await plan("Add the tent at sunset");
  assert.deepEqual(tent.layers.map(art),["sunset","tent"]);
});

test("an inferred semantic match can place an asset without a literal name", async () => {
  const {plan,art} = fixture();
  const result = await plan("Something with six strings for a singalong",async () =>
    ({asset:"Acoustic guitar",action:"place",position:"right"}));
  assert.equal(art(result.layers.at(-1)),"guitar");
  assert.equal(result.layers.at(-1).x,78);
});

test("basic names, types, configurations and stacking respect layer invariants", async () => {
  const {state,assets,s,art,plan} = fixture();
  const result = await plan("Remove the fire, add base camp, bring the camper to the front");
  assert.deepEqual(result.layers.map(art),["sunset","tent","fire","pack","camper"]);
  s.layers = result.layers;
  const moved = await plan("Move the backpack to the top left, send the camper to the back");
  assert.deepEqual(moved.layers.map(art),["sunset","camper","tent","fire","pack"]);
  assert.equal(moved.layers.at(-1).y,24);
  assert.equal(assets.find(a => a.kind === "configuration").layers.at(-1).y,81);
  s.layers = moved.layers;
  Rush.validate(state);
});

test("invalid or ambiguous proposals never partially apply", async () => {
  const {state,assets,plan} = fixture();
  const original = structuredClone(state);
  for (const bad of [
    {asset:"Camper van",action:"execute",position:"keep"},
    {asset:"Camper van",action:"place",position:"400%"},
    {asset:"Campfire",action:"place",position:"right"},
    {asset:"Camper van",action:"remove",position:"keep"},
    {asset:"?",action:"place",position:"right"},
    null
  ]) {
    await assert.rejects(plan("Move the van to the right",async () => bad));
  }
  await assert.rejects(plan("Move the van left and add a dinosaur"));
  await assert.rejects(plan("Duplicate the van, remove the van"),/more than one/);
  await assert.rejects(plan("Don't remove the fire"));
  await assert.rejects(plan("Render a movie"));
  await assert.rejects(plan("Make Blue hour smaller"));
  await assert.rejects(plan("Switch to sunset lake"),/already/);
  assert.deepEqual(state,original);
  assets.push({...assets[0],id:Rush.uid()});
  await assert.rejects(plan("Bring the camper van to the front"),/Several/);
});

test("scene can be built from scratch using a custom type in a large library", async () => {
  const {state,s,assets,plan} = fixture();
  for (let i=0; i<50; i++) assets.push({...assets[0],name:`Truck ${i}`,id:Rush.uid()});
  assets.push({...assets[0],id:Rush.uid(),art:undefined,name:"Maple",klass:"Animal",category:"Dogs",type:"Golden Retriever"});
  s.layers = [];
  const result = await plan("Use Blue hour and place a golden retriever on the left");
  assert.equal(result.layers[1].assetId,assets.at(-1).id);
  assert.equal(result.layers[1].x,22);
  s.layers = result.layers;
  Rush.validate(state);
});

test("live Qwen directs the campsite layout", {skip: !process.env.RUSH_LIVE_TEST}, async () => {
  const {plan,s,art} = fixture();
  const result = await plan(layout, async request => {
    const res = await fetch("http://127.0.0.1:49327/v1/chat/completions",{
      method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(request)
    });
    assert.equal(res.status,200);
    return JSON.parse((await res.json()).choices[0].message.content);
  });
  assert.deepEqual(result.layers.map(art),["night","camper","fire","tent"]);
  assert.deepEqual(result.layers.slice(1).map(l => l.x),[22,50,78]);
});
