"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");
const {createServer} = require("../seedance-server.cjs");

const prompt = {prompt:"Push in as the clouds part",audio:true,duration:6};
const frame = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const origin = "http://127.0.0.1:49327";
const model = "dreamina-seedance-2-5-260628";
const tasks = "https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks";
const key = "test-value-never-return";
const result = "https://ark-content-generation-ap-southeast-1.tos-ap-southeast-1.volces.com/clip.mp4?auth=temporary";

async function setup(t,respond) {
  const calls = [];
  const server = createServer(key, async (url,options)=>{
    calls.push({url:String(url),...options});
    return respond(calls.length);
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const request = (path,body,headers={},method=body?"POST":"GET") =>
    fetch(`http://127.0.0.1:${server.address().port}`+path,{
      method,headers:{origin,"X-Rush":"seedance","Content-Type":"application/json",...headers},
      body:body && JSON.stringify(body)
    });
  return {request,calls};
}

test("requires a key and the local studio origin, including for preflight",async t=>{
  assert.throws(()=>createServer("  "));
  const {request,calls} = await setup(t);
  for (const headers of [{origin:"null"},{origin:"https://example.org"},{"X-Rush":"none"}]) {
    assert.equal((await request("/tasks",prompt,headers)).status,403);
  }
  const preflight = await request("/tasks",null,{},"OPTIONS");
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
  assert.deepEqual(await (await request("/ready")).json(),{model,references:true,videoUpload:false});
  assert.equal(calls.length,0);
});

test("submits only the requested prompt, settings and optional first frame",async t=>{
  const {request,calls} = await setup(t,()=>Response.json({id:"cgt-123",extra:key}));
  for (const ref of [undefined,frame]) {
    const res = await request("/tasks",{...prompt,audio:!!ref,frame:ref,model:"other",url:"https://example.com",secret:"ignore"});
    assert.equal(res.status,201);
    assert.deepEqual(await res.json(),{id:"cgt-123"});
    const call = calls.at(-1);
    assert.equal(call.url,tasks);
    assert.equal(call.method,"POST");
    assert.equal(call.headers.Authorization,`Bearer ${key}`);
    assert.equal(call.redirect,"error");
    const content = [{type:"text",text:prompt.prompt}];
    if (ref) content.push({type:"image_url",image_url:{url:frame},role:"first_frame"});
    assert.deepEqual(JSON.parse(call.body),{model,content,duration:6,ratio:ref?"adaptive":"16:9",resolution:"720p",generate_audio:!!ref,output_format:"mp4"});
  }
  assert.equal(calls.length,2);
});

test("rejects out-of-range jobs, remote references and malformed paths before contacting BytePlus",async t=>{
  const {request,calls} = await setup(t);
  for (const invalid of [{duration:3},{duration:31},{duration:4.1},{audio:"yes"},{prompt:"  "},
    {prompt:"x".repeat(4001)},{references:[]},{frame:"https://example.com/secret.png"}]) {
    assert.equal((await request("/tasks",{...prompt,...invalid})).status,400);
  }
  assert.equal((await request("/tasks",prompt,{"Content-Type":"text/plain"})).status,415);
  assert.equal((await request("/tasks/abc?url=something")).status,404);
  assert.equal((await request("/tasks/a%2Fb/video")).status,404);
  assert.equal(calls.length,0);
});

test("polls by ID, redacts task details and streams the signed MP4 without API credentials",async t=>{
  const states = ["queued","running","failed","expired","cancelled","succeeded"];
  const {request,calls} = await setup(t,n=>n===8 ? new Response("fake movie",{headers:{"Content-Type":"video/mp4"}}) :
    Response.json({status:states[n-1]||"succeeded",content:{video_url:result},error:key}));
  for (const status of states) assert.deepEqual(await (await request("/tasks/cgt-123")).json(),{status});
  const res = await request("/tasks/cgt-123/video");
  assert.equal(await res.text(),"fake movie");
  assert.equal(res.headers.get("Content-Type"),"video/mp4");
  assert.ok(calls.slice(0,-1).every(c=>c.url===tasks+"/cgt-123" && c.method==="GET"));
  assert.equal(calls.at(-1).url,result);
  assert.equal(calls.at(-1).headers,undefined);
  assert.equal(calls.at(-1).redirect,"error");
});

test("rejects unexpected storage hosts and invalid video downloads",async t=>{
  const urls = ["http://localhost/","https://127.0.0.1/","https://volces.com.example.org/path",result];
  const {request,calls} = await setup(t,n=>n===5 ? new Response("oops",{headers:{"Content-Type":"text/html"}}) :
    Response.json({status:"succeeded",content:{video_url:urls[n-1]}}));
  for (const url of urls) assert.equal((await request("/tasks/job/video")).status,502,url);
  assert.equal(calls.length,5);
});

test("never retries a paid submission or exposes provider error details",async t=>{
  const {request,calls} = await setup(t,n=>{
    if (n===1) throw Error(key);
    return Response.json({error:{message:key}},{status:401});
  });
  const failure = await (await request("/tasks",prompt)).text();
  assert.match(failure,/unconfirmed/);
  assert.ok(!failure.includes(key));
  assert.equal(calls.length,1);
  const denied = await (await request("/tasks",prompt)).text();
  assert.match(denied,/rejected the key/);
  assert.ok(!denied.includes(key));
  assert.equal(calls.length,2);
});
