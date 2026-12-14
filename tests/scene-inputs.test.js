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

test("only images form the stage, even when library assets include other attachments",()=>{
  const actor = {assetId:"actor",asset:{files:[clip,photo,voice,hidden]}};
  const source = {layers:[actor,actor],references:[]};
  const result = seedSceneInputs(source,resolve);
  assert.equal(result.visual,true);
  assert.deepEqual(result.files,[{file:photo,active:false}]);
  assert.equal(seedPlan("Follow.",result.visual,[],[]).mode,"frame");
  assert.equal(seedSceneInputs({layers:[{asset:{files:[clip,voice]}}]},resolve).visual,false);
});

test("references work independently of layers and follow the user's selection order",()=>{
  const source = {layers:[{assetId:"actor"}],references:[
    {assetId:"camera",fileId:clip.id},{assetId:"actor",fileId:voice.id}
  ]};
  const assets = {actor:{files:[photo,voice,hidden]},camera:{files:[clip]}};
  const read = ()=>seedSceneInputs(source,r=>assets[r.assetId]);
  const {visual,files} = read();
  assert.equal(visual,true);
  assert.equal(files.length,3);
  const chosen = files.filter(f=>f.active).map(f=>f.file);
  assert.deepEqual(chosen,[clip,voice]);
  const plan = seedPlan("Follow the actor.",visual,chosen,[]);
  assert.equal(plan.mode,"references");
  assert.match(plan.text,/^Follow the actor\.\nUse @image1/);
  source.references.splice(1,1);
  assert.deepEqual(read().files.filter(f=>f.active).map(f=>f.file),[clip]);
  source.layers = [];
  assert.deepEqual(read(), {visual:false,files:[{file:clip,active:true}]});
});

test("audio alone never creates a blank layout, hosted video can guide a shot",()=>{
  const source = {layers:[],references:[{assetId:"voice",fileId:voice.id}]};
  const {visual,files} = seedSceneInputs(source,()=>({files:[voice]}));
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
