"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {seedSceneInputs,seedPlan,seedBody} = require("../seedance-inputs.js");
const Rush = require("../model.js");

const photo = {id:"photo",type:"image/png"};
const clip = {id:"clip",type:"video/mp4"};
const voice = {id:"voice",type:"audio/wav"};
const hidden = {id:"hidden",type:"audio/mp3"};
const resolve = l=>l.asset;

test("an empty scene or text placeholder sends just Scene direction and output settings",async ()=>{
  for (const layers of [[],[{asset:{files:[]}}]]) {
    const {visual,files} = seedSceneInputs({layers},resolve);
    assert.equal(visual,false);
    assert.deepEqual(files,[]);
    const plan = seedPlan("Fade up on a blue sky.",visual,[],[]);
    assert.equal(plan.mode,"text");
    assert.deepEqual(await seedBody(plan,{},8,false),{prompt:"Fade up on a blue sky.",duration:8,audio:false});
  }
});

test("artwork and composed photos send the stage as first frame without original files",()=>{
  const {assets,projects} = Rush.demo();
  const first = projects[0].scenes[0];
  const result = seedSceneInputs(first,l=>assets.find(a=>a.id===l.assetId));
  assert.equal(result.visual,true);
  assert.equal(result.files.length,0);
  assert.equal(seedPlan(first.direction,true,[],[]).mode,"frame");
  const placed = seedSceneInputs({layers:[{asset:{files:[photo]}}]},resolve);
  assert.equal(placed.visual,true);
  assert.deepEqual(placed.files,[{file:photo,active:false}]);
});

test("only active scene clips are selected, once per repeated asset, in layer order",()=>{
  const actor = {assetId:"actor",asset:{files:[photo,voice,clip,hidden]}};
  const camera = {assetId:"camera",asset:{files:[clip,photo]}};
  const {visual,files} = seedSceneInputs({layers:[actor,camera,actor]},resolve);
  assert.equal(visual,true);
  assert.equal(files.length,6);
  const chosen = files.filter(f=>f.active).map(f=>f.file);
  assert.deepEqual(chosen,[voice,clip]);
  const plan = seedPlan("Follow the actor.",visual,chosen,[]);
  assert.equal(plan.mode,"references");
  assert.match(plan.text,/^Follow the actor\.\nUse @image1/);
  assert.equal(seedPlan("Follow the actor.",visual,[],[]).mode,"frame");
});

test("audio alone never creates a blank layout, hosted video can guide a shot",()=>{
  const {visual,files} = seedSceneInputs({layers:[{asset:{files:[voice]}}]},resolve);
  assert.equal(visual,false);
  assert.equal(files[0].active,true);
  const plan = seedPlan("Dance.",visual,[voice],[]);
  assert.equal(plan.mode,"references");
  assert.equal(plan.text,"Dance.");
  assert.equal(seedPlan("Follow the road.",false,[],["https://example.org/road.mp4"]).mode,"references");
  assert.throws(()=>seedPlan("Follow the road.",false,[],["file:///road.mp4"]));
});

test("reject missing or overlong directions before any submission",()=>{
  assert.throws(()=>seedPlan("  ",true,[],[]));
  assert.throws(()=>seedPlan("a".repeat(4001),false,[],[]));
  assert.throws(()=>seedPlan("a".repeat(4000),true,[clip],[]));
});
