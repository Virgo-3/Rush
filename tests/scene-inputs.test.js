"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {seedSceneInputs,seedPlan,seedBody} = require("../seedance-inputs.js");
const Rush = require("../model.js");

const photo = {id:"photo",type:"image/png"};
const clip = {id:"clip",type:"video/mp4"};
const voice = {id:"voice",type:"audio/wav"};
const hidden = {id:"hidden",type:"audio/mp3"};
const assets = {
  silent:{id:"silent",files:[]},
  actor:{id:"actor",files:[photo,voice,hidden]},
  camera:{id:"camera",files:[clip,hidden]},
  sound:{id:"sound",files:[voice]}
};
const resolve = l=>assets[l.assetId];

test("empty scenes, written ideas and placeholders need no media",async ()=>{
  for (const layers of [[],[{assetId:"silent"}]]) {
    const {concept,files} = seedSceneInputs({layers},resolve);
    assert.equal(concept,undefined);
    assert.deepEqual(files,[]);
    const plan = seedPlan("Blue sky.",concept,[],[]);
    assert.equal(plan.mode,"text");
    assert.deepEqual(await seedBody(plan,8,false),{prompt:"Blue sky.",duration:8,audio:false});
  }
  const s = {layers:[],inspiration:{text:"Rainy dusk."}};
  const {concept,files} = seedSceneInputs(s,resolve);
  const plan = seedPlan("Pan left.",concept,files,[]);
  assert.equal(plan.mode,"text");
  assert.match(plan.text,/Pan left\.\nScene inspiration: Rainy dusk\./);
});

test("each visual is separate and independent of staging and local motion",()=>{
  const {assets,projects} = Rush.demo();
  const first = projects[0].scenes[0];
  const get = ()=>seedSceneInputs(first,l=>assets.find(a=>a.id===l.assetId));
  const result = get();
  assert.deepEqual(result.files.map(f=>[f.art,f.inspiration,f.active]),
    [["sunset",true,true],["camper",false,true],["fire",false,true]]);
  first.layers[1].x = 80;
  first.layers[1].motion = [];
  first.camera = [];
  first.layers.push({...first.layers[1],id:Rush.uid()});
  assert.deepEqual(get(),result);
  const plan = seedPlan(first.direction,result.concept,result.files,[]);
  assert.equal(plan.mode,"references");
  assert.match(plan.text,/Use @image1 for atmosphere/);
  assert.doesNotMatch(plan.text,/opening|composition/);
  first.inspiration = null;
  const disabled = get();
  assert.ok(disabled.files.every(f=>!f.inspiration));
  assert.equal(seedPlan(first.direction,null,disabled.files,[]).text,first.direction);
});

test("only the inspiration visual and selected scene assets are available",()=>{
  const source = {inspiration:{assetId:"camera"},layers:[{assetId:"actor"},{assetId:"actor"}]};
  const {files} = seedSceneInputs(source,resolve);
  assert.deepEqual(files.map(f=>[f.file.id,f.active]),[["clip",true],["photo",true],["voice",true],["hidden",false]]);
  const selected = files.filter(f=>f.active);
  assert.match(seedPlan("Pan.",null,selected,[]).text,/@image1/);
  assert.match(seedPlan("Pan.",null,[{...files[0],full:true},...selected.slice(1)],[]).text,/@video1/);
  assert.equal(seedPlan("Pan.",null,selected.slice(1),[]).text,"Pan.");
  source.inspiration = {assetId:"actor"};
  const same = seedSceneInputs(source,resolve).files;
  assert.deepEqual(same.map(f=>f.file),[photo,voice,hidden]);
  assert.deepEqual(same.filter(f=>f.active).map(f=>f.file),[photo,voice]);
});

test("audio alone and hosted videos are independent references",()=>{
  const {files} = seedSceneInputs({layers:[{assetId:"sound"}]},resolve);
  assert.equal(files[0].active,true);
  const plan = seedPlan("Dance.",undefined,files,[]);
  assert.equal(plan.mode,"references");
  assert.equal(plan.text,"Dance.");
  assert.equal(seedPlan("Follow.",null,[],["https://example.org/road.mp4"]).mode,"references");
  assert.throws(()=>seedPlan("Follow.",null,[],["file:///road.mp4"]));
});

test("reject missing or overlong directions including inspiration",()=>{
  assert.throws(()=>seedPlan("  ","Blue sky",[],[]));
  assert.throws(()=>seedPlan("a".repeat(4001),undefined,[],[]));
  assert.throws(()=>seedPlan("a".repeat(4000),"Blue sky",[],[]));
  assert.throws(()=>seedPlan("a".repeat(4000),null,[{inspiration:true,kind:"image"}],[]));
});
