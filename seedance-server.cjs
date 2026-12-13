"use strict";

// This process is separate from the static web root and the local direction model.
const http = require("node:http");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const STUDIO = "http://127.0.0.1:49327";
const PORT = 49329;
const TASKS = "https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks";
const MODEL = "dreamina-seedance-2-5-260628";
const MAX_INPUT = 6 * 1024 * 1024;
const MAX_VIDEO = 256 * 1024 * 1024;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const STATES = ["queued","running","succeeded","failed","expired","cancelled"];
const UNCERTAIN = "Submission unconfirmed. Check your BytePlus task history before generating again to avoid a second charge.";

class Problem extends Error {
  constructor(status,message) {
    super(message);
    this.status = status;
  }
}

async function readInput(req) {
  if (req.headers["content-type"] !== "application/json") throw new Problem(415,"Expected JSON.");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_INPUT) throw new Problem(413,"The opening frame is too large.");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new Problem(400,"Invalid JSON."); }
}

function payload(input) {
  const { prompt, duration, audio, frame } = input ?? {};
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000 ||
      !Number.isInteger(duration) || duration < 4 || duration > 30 || typeof audio !== "boolean") {
    throw new Problem(400,"Enter a direction of up to 4,000 characters and a duration of 4–30 whole seconds.");
  }
  const content = [{type:"text",text:prompt.trim()}];
  if (frame !== undefined) {
    if (typeof frame !== "string" || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(frame))
      throw new Problem(400,"Use a PNG opening frame from Rush.");
    content.push({type:"image_url", image_url:{url:frame}, role:"first_frame"});
  }
  return {model:MODEL, content, duration, generate_audio:audio, resolution:"720p", ratio:"16:9", output_format:"mp4"};
}

// Only fetch the provider's own signed output. Never forward the task API key to storage.
async function sendMovie(url,res,request) {
  if (!URL.canParse(url)) throw new Problem(502,"BytePlus did not supply a video link.");
  const target = new URL(url);
  if (target.protocol !== "https:" || target.port || target.username || target.password ||
      !/\.(volces\.com|bytepluses\.com|byteplus\.com)$/.test(target.hostname)) {
    throw new Problem(502,"Unexpected video host. Check the result in BytePlus.");
  }
  const controller = new AbortController();
  res.once("close",()=>controller.abort());
  const video = await request(target, {
    redirect:"error",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(120000)])
  });
  const type = video.headers.get("content-type")?.split(";")[0];
  if (!video.ok || !video.body || !["video/mp4","application/octet-stream"].includes(type) ||
      Number(video.headers.get("content-length")) > MAX_VIDEO) {
    await video.body?.cancel();
    throw new Problem(502,"Video unavailable, expired or over 256 MB. Check your task in BytePlus.");
  }
  res.setHeader("Content-Type","video/mp4");
  let size = 0;
  await pipeline(Readable.fromWeb(video.body),new Transform({
    transform(chunk,encoding,next) {
      size += chunk.length;
      if (size > MAX_VIDEO) return next(Error("Size limit"));
      next(null,chunk);
    }
  }),res);
}

function createServer(apiKey,request = fetch) {
  if (!apiKey?.trim()) throw Error("A BytePlus ARK_API_KEY is required.");
  async function ark(path,body) {
    const response = await request(TASKS+path, {
      method:body ? "POST" : "GET",
      headers:{Authorization:`Bearer ${apiKey.trim()}`,"Content-Type":"application/json"},
      body:body && JSON.stringify(body), redirect:"error",signal:AbortSignal.timeout(60000)
    });
    if (!response.ok) {
      await response.body?.cancel();
      const messages = {
        400:"BytePlus rejected the direction or opening frame. Check the input and try text alone.",
        401:"BytePlus rejected the key. Restart Start-Seedance.cmd with a valid ModelArk key.",
        403:"Check your BytePlus account permissions and Seedance 2.5 access.",
        404:body ? "Check Seedance 2.5 availability on your BytePlus account." : "BytePlus could not find this task.",
        429:"BytePlus limit reached. Check your quota and try later."
      };
      throw new Problem(502,messages[response.status] || (body ? UNCERTAIN : "BytePlus could not retrieve this task."));
    }
    return response.json();
  }
  return http.createServer(async (req,res) => {
    function json(status,data) {
      res.writeHead(status,{"Content-Type":"application/json"});
      res.end(JSON.stringify(data));
    }
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    if (req.headers.host !== `127.0.0.1:${res.socket.localPort}` || req.headers.origin !== STUDIO)
      return json(403,{error:"Open the local Rush studio."});
    res.setHeader("Access-Control-Allow-Origin",STUDIO);
    if (req.method === "OPTIONS") {
      res.writeHead(204,{"Access-Control-Allow-Methods":"GET, POST","Access-Control-Allow-Headers":"Content-Type, X-Rush"});
      return res.end();
    }
    if (req.headers["x-rush"] !== "seedance") return json(403,{error:"Invalid client."});
    const creating = req.method === "POST" && req.url === "/tasks";
    try {
      if (creating) {
        const result = await ark("",payload(await readInput(req)));
        if (typeof result.id !== "string" || !ID.test(result.id)) throw new Problem(502,UNCERTAIN);
        return json(201,{id:result.id});
      }
      if (req.method === "GET" && req.url === "/ready") return json(200,{model:MODEL});
      const route = req.url.match(/^\/tasks\/([A-Za-z0-9_-]{1,128})(\/video)?$/);
      if (req.method !== "GET" || !route) return json(404,{error:"Unknown route."});
      const result = await ark("/"+route[1]);
      if (!STATES.includes(result.status)) throw new Problem(502,"Unrecognized BytePlus task status.");
      if (!route[2]) return json(200,{status:result.status});
      if (result.status !== "succeeded") throw new Problem(409,"The video is not ready.");
      await sendMovie(result.content?.video_url,res,request);
    } catch (error) {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (error instanceof Problem) return json(error.status,{error:error.message});
      json(502,{error:creating ? UNCERTAIN : "BytePlus could not be reached. Check your connection and resume this task."});
    }
  });
}
module.exports = {createServer};
if (require.main === module) {
  const server = createServer(process.env.ARK_API_KEY);
  delete process.env.ARK_API_KEY;
  server.on("error",()=>{ console.error(`Cannot start Seedance. Check whether port ${PORT} is in use.`); process.exitCode=1; });
  server.listen(PORT,"127.0.0.1",()=>{
    console.log(`Seedance bridge ready for ${STUDIO}/. Close this window to disconnect.`);
  });
}
