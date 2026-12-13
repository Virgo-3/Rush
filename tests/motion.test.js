"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const Motion = require("../motion");
const Rush = require("../model");
const Director = require("../director");

function example() {
  const state = Rush.demo();
  const [s,night] = state.projects[0].scenes;
  const plan = (text,infer) => Director.direct(state.assets,s.layers,text,infer,s);
  return {state,s,night,plan};
}
const pose = (s,time) => Motion.pose(s.layers[1],time/Motion.duration(s),Motion.duration(s),45);

test("a motion preview keeps the original scene and layout intact", async () => {
  const {state,s,plan} = example();
  const before = structuredClone(state);
  const result = await plan(s.direction);
  assert.deepEqual(state,before);
  assert.deepEqual(result.camera,s.camera);
  assert.deepEqual(result.layers,s.layers);
  assert.equal(result.duration,6);
  assert.ok(pose(result,0).x < -16.5);
  assert.ok(pose(result,2).x > 0);
  assert.equal(pose(result,4).x,34);
  assert.equal(pose(result,6).x,34);
  assert.ok(Motion.view(result,1).zoom>Motion.view(result,0).zoom);
});

test("timed cues run sequentially and in parallel, including decimals and pronouns", async () => {
  const {plan} = example();
  const result = await plan("Drive the van right over 1.5s while the camera pans left for 2 seconds, then fade it out over 2 seconds.");
  assert.equal(result.duration,4);
  assert.deepEqual(result.layers[1].motion.map(c=>[c.kind,c.start,c.end]),[["move",0,.375],["fadeOut",.5,1]]);
  assert.equal(result.camera[0].dir,"left");
  assert.equal(pose(result,1.5).x,78);
  assert.equal(pose(result,1.9).opacity,1);
  assert.equal(pose(result,3).opacity,.5);
  assert.equal(pose(result,4).opacity,0);
});

test("changing length scales the whole shot, and a second cue waits for the first", async () => {
  const {plan} = example();
  const result = await plan("Drive the camper in from the left, then drive it off to the right. Set the scene to 8 seconds.");
  assert.equal(result.duration,8);
  assert.ok(pose(result,0).x<0);
  assert.equal(pose(result,4).x,34);
  assert.ok(pose(result,8).x>100);
  result.duration = 12;
  assert.equal(pose(result,6).x,34);
});

test("moving and still edits combine in one proposal", async () => {
  const {plan, state} = example();
  const result = await plan("Use Blue hour, place the guitar on the right and spin it over 2 seconds.");
  assert.equal(result.layers[0].assetId,state.assets.find(a=>a.art==="night").id);
  const guitar = result.layers.at(-1);
  assert.equal(guitar.x,78);
  assert.equal(Motion.pose(guitar,.5,2,30).angle,Math.PI);
  assert.equal(result.duration,2);
});

test("Qwen selects motion while explicit sides and timing stay grounded", async () => {
  const {plan} = example();
  const result = await plan("Animate the van for 4 seconds", async req => {
    const schema = req.response_format.json_schema.schema;
    assert.deepEqual(schema.properties.asset.enum,["Camper van"]);
    assert.ok(schema.properties.kind.enum.includes("bounce"));
    return {asset:"Camper van",kind:"bounce",dir:"none"};
  });
  assert.equal(result.layers[1].motion[0].kind,"bounce");
  assert.ok(pose(result,.5).y<pose(result,0).y);
  const explicit = await plan("Drive the van in from the left for 3 seconds",async () =>
    ({asset:"Camper van",kind:"move",dir:"right"}));
  assert.ok(pose(explicit,0).x<0);
  assert.equal(explicit.duration,3);
});

test("missing subjects, unsupported actions and unsafe timings leave a scene untouched", async () => {
  const {plan,s} = example();
  const before = structuredClone(s);
  await assert.rejects(plan("Bounce a dragon",async()=>({asset:"Campfire",kind:"bounce",dir:"none"})),/identify/);
  await assert.rejects(plan("Animate the van",async()=>({asset:"Camper van",kind:"execute",dir:"none"})));
  await assert.rejects(plan("Make the van bounce for 0 seconds"));
  await assert.rejects(plan("Make the van bounce for -2 seconds"));
  await assert.rejects(plan("Spin the camper for 100s then fade it out for 50s"));
  await assert.rejects(plan("Fade the van in and fade it out"),/then/);
  assert.deepEqual(s,before);
});

test("a short follow-up reuses its subject, including fractional timings", async () => {
  const {plan} = example();
  const result = await plan("Slide the van from left to right in 1.5 seconds, then fade out over .5 seconds.");
  assert.equal(result.duration,2);
  assert.equal(pose(result,0).x,22);
  assert.equal(pose(result,1.5).x,78);
  assert.equal(pose(result,2).opacity,0);
});

test("clearing motion preserves the static composition", async () => {
  const {s,plan} = example();
  const still = await plan("Clear motion");
  assert.ok(!Motion.animated(still));
  assert.equal(still.duration,6);
  assert.equal(still.layers[1].x,34);
  assert.ok(Motion.animated(s));
});

test("the playback clock cuts at scene boundaries and holds the last frame", () => {
  const {s,night} = example();
  assert.deepEqual(Motion.at([s,night],5.5),{index:0,time:5.5});
  assert.deepEqual(Motion.at([s,night],6),{index:1,time:0});
  assert.deepEqual(Motion.at([s,night],11),{index:1,time:5});
  assert.deepEqual(Motion.at([s,night],99),{index:1,time:5});
});

test("motion survives copies and backups, older still scenes default to five seconds", async () => {
  const {state,s,night} = example();
  const clone = Rush.copyLayers(s.layers);
  clone[1].motion[0].end = 1;
  assert.equal(s.layers[1].motion[0].end,2/3);
  delete night.camera;
  for (const l of night.layers) delete l.motion;
  const {data} = await Rush.unpack(await Rush.archive(state));
  const [first,second] = data.projects[0].scenes;
  assert.notEqual(first.id,s.id);
  assert.deepEqual(first.camera,s.camera);
  assert.deepEqual(first.layers[1].motion,s.layers[1].motion);
  assert.equal(Motion.duration(second),5);
  assert.equal(Motion.animated(second),false);
});

test("malformed timing and animation data fail validation", () => {
  const {state,s} = example();
  for (const value of [null,-1,0,121,"4",Infinity]) {
    s.duration = value;
    assert.throws(()=>Rush.validate(state));
  }
  s.duration = 6;
  for (const patch of [{kind:"move"},{dir:"bad"},{start:-.1},{end:1.01},{end:0},{start:NaN}]) {
    const original = s.camera;
    s.camera = [{...original[0],...patch}];
    assert.throws(()=>Rush.validate(state));
    s.camera = original;
  }
  s.layers[0].motion = s.layers[1].motion;
  assert.throws(()=>Rush.validate(state));
});

test("live local AI stages a timed arrival, fire and zoom", {skip: !process.env.RUSH_LIVE_TEST}, async () => {
  const {s,plan} = example();
  const result = await plan(s.direction, async request => {
    const res = await fetch("http://127.0.0.1:49327/v1/chat/completions",{
      method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(request)
    });
    assert.equal(res.status,200);
    return JSON.parse((await res.json()).choices[0].message.content);
  });
  assert.deepEqual(result.layers,s.layers);
  assert.deepEqual(result.camera,s.camera);
  assert.equal(result.duration,6);
});
