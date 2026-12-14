"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");
const {createServer} = require("../seedance-server.cjs");
const {videoStore,sign} = require("../seedance-storage.cjs");
const {describe} = require("../seedance-media.js");

const config = {bucket:"examplebucket",region:"ap-southeast-1",accessKey:"testAK",secretKey:"testSK"};
const video = {file:new Blob(["0000ftypmp42"],{type:"video/mp4"}),width:1280,height:720,seconds:4};
const image = {file:new Blob(["still"],{type:"image/png"}),width:500,height:700};
const audio = {file:new Blob(["tune"],{type:"audio/mpeg"}),seconds:5};
const link = {url:"https://media.example.com/walk.mp4?auth=temporary"};

async function fixture(t,{noStorage,uploadFails,denied}={}) {
  const objects = [], ark = [];
  const storage = noStorage ? null : videoStore(config,async (url,options)=>{
    objects.push({url,...options});
    return new Response(null,{status:uploadFails && options.method==="PUT" ? 403 : 200});
  });
  const server = createServer("private",async (url,options)=>{
    ark.push({url,...options});
    if (denied) return Response.json({error:"private"},{status:403});
    return Response.json(options.method==="POST"?{id:"cgt-1"}:{status:"succeeded"});
  },storage);
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const path = `http://127.0.0.1:${server.address().port}/tasks`;
  const headers = {"X-Rush":"seedance",origin:"http://127.0.0.1:49327"};
  const post = (refs,extra={})=>{
    const body = new FormData();
    const references = refs.map(({file,...meta},i)=>{
      if (file) body.append("ref-"+i,file,"private-name");
      return meta;
    });
    body.append("task",JSON.stringify({prompt:"Dance to the rhythm",duration:5,audio:true,references,...extra}));
    return fetch(path,{method:"POST",headers,body});
  };
  return {objects,ark,post,poll:()=>fetch(path+"/cgt-1",{headers})};
}

test("TOS4 signed GET matches the official Python SDK 2.9.3 with fixed example credentials",()=>{
  const url = new URL(sign(config,"GET","exampleobject",86400,new Date("2022-01-01T00:00:00Z")));
  assert.equal(url.searchParams.get("X-Tos-Signature"),"d235179a42db6eefabd0c312a8f7e33c03a939ac2deb6e7c0ac4058117fc882b");
  assert.throws(()=>videoStore({...config,bucket:"other.example.org"}));
  assert.throws(()=>videoStore({...config,region:"here.evil.org/"}));
});

test("mixed requests upload only local video, preserve order and remove temporary copies on completion",async t=>{
  const {objects,ark,post,poll} = await fixture(t);
  const res = await post([image,audio,link,video,image]);
  assert.equal(res.status,201);
  assert.deepEqual(await res.json(),{id:"cgt-1"});
  assert.equal(objects.length,1);
  assert.equal(objects[0].method,"PUT");
  assert.equal(objects[0].headers.Authorization,undefined);
  assert.equal(await objects[0].body.text(),await video.file.text());
  const body = JSON.parse(ark[0].body);
  assert.equal(body.omni_reference_task_type,"reference");
  assert.equal(body.ratio,"16:9");
  assert.deepEqual(body.content.slice(1).map(r=>r.role),
    ["reference_image","reference_audio","reference_video","reference_video","reference_image"]);
  assert.equal(body.content[1].image_url.url,"data:image/png;base64,c3RpbGw=");
  assert.equal(body.content[2].audio_url.url,"data:audio/mp3;base64,dHVuZQ==");
  assert.equal(body.content[3].video_url.url,link.url);
  const signed = new URL(body.content[4].video_url.url);
  assert.equal(signed.pathname,new URL(objects[0].url).pathname);
  assert.notEqual(signed.searchParams.get("X-Tos-Signature"),new URL(objects[0].url).searchParams.get("X-Tos-Signature"));
  assert.equal(signed.searchParams.get("X-Tos-Expires"),"3600");
  assert.doesNotMatch(ark[0].body,/private-name|testSK/);
  await poll();await poll();
  assert.deepEqual(objects.map(o=>o.method),["PUT","DELETE"]);
  assert.equal(new URL(objects[1].url).pathname,signed.pathname);
});

test("audio-only and hosted video inputs work without storage, local video requires it",async t=>{
  const {ark,post} = await fixture(t,{noStorage:true});
  assert.equal((await post([audio])).status,201);
  assert.equal((await post([link,{url:"asset://asset-123"}])).status,201);
  assert.equal((await post([video])).status,400);
  assert.equal(ark.length,2);
  assert.equal(JSON.parse(ark[0].body).content[1].role,"reference_audio");
});

test("rejects incompatible modes, invalid references and limits before upload or billing",async t=>{
  const {objects,ark,post} = await fixture(t);
  for (const refs of [[],[video,{...audio,seconds:1}],[video,{...image,width:12}],
    [video,{...video,seconds:27}],Array(7).fill(audio),Array(31).fill(image),
    [video,{url:"http://localhost"}],[{url:"data:video/mp4;base64,AAA="}],
    [{url:"https://user:pass@example.org/file"}],[{...audio,file:new Blob(["data"],{type:"audio/ogg"})}]]) {
    assert.equal((await post(refs)).status,400);
  }
  assert.equal((await post([video],{frame:"unused"})).status,400);
  assert.equal(ark.length+objects.length,0);
});

test("refuses duplicate modes, oversized media and invalid dimensions without allocating large buffers",()=>{
  assert.throws(()=>describe([{...video,url:link.url}]));
  assert.throws(()=>describe([{...video,width:640,height:360}]));
  assert.throws(()=>describe([{...audio,file:{type:"audio/wav",size:15_000_001}}]));
  assert.throws(()=>describe(Array(2).fill({...image,file:{type:"image/jpeg",size:26_000_000}})));
  assert.throws(()=>describe(Array(11).fill(link)));
  assert.throws(()=>describe(Array(11).fill({...audio,seconds:2})));
  assert.deepEqual(describe([audio,image,link,video]).map(o=>o.tag),["@audio1","@image1","@video1","@video2"]);
});

test("failed upload stops generation and cleans temporary paths",async t=>{
  const {objects,ark,post} = await fixture(t,{uploadFails:true});
  assert.equal((await post([video])).status,502);
  assert.equal(ark.length,0);
  assert.deepEqual(objects.map(o=>o.method),["PUT","DELETE"]);
});

test("rejected generation removes temporary video without returning credentials",async t=>{
  const {objects,ark,post} = await fixture(t,{denied:true});
  const result = await post([video]);
  assert.equal(result.status,502);
  assert.doesNotMatch(await result.text(),/testSK|private|X-Tos/);
  assert.equal(ark.length,1);
  assert.deepEqual(objects.map(o=>o.method),["PUT","DELETE"]);
});
