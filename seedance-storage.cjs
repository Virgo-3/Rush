"use strict";

const {createHash,createHmac,randomUUID} = require("node:crypto");

// BytePlus TOS4 query authentication. Object paths are generated here, never taken
// from a project or a request. Only the time-limited GET link reaches ModelArk.
function sign(config,method,path,expires,date=new Date()) {
  const {bucket,region,accessKey,secretKey,token} = config;
  const host = `${bucket}.tos-${region}.bytepluses.com`;
  const stamp = date.toISOString().replace(/[-:]|\.\d{3}/g,"");
  const day = stamp.slice(0,8);
  const scope = `${day}/${region}/tos/request`;
  const algorithm = "TOS4-HMAC-SHA256";
  const query = new URLSearchParams({
    "X-Tos-Algorithm":algorithm, "X-Tos-Credential":`${accessKey}/${scope}`,
    "X-Tos-Date":stamp, "X-Tos-Expires":String(expires), "X-Tos-SignedHeaders":"host"
  });
  if (token) query.set("X-Tos-Security-Token",token);
  query.sort();
  const params = query.toString().replaceAll("+","%20").replaceAll("%7E","~").replaceAll("*","%2A");
  const canonical = `${method}\n/${path}\n${params}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`;
  const digest = createHash("sha256").update(canonical).digest("hex");
  const hmac = (key,value)=>createHmac("sha256",key).update(value).digest();
  const signingKey = [day,region,"tos","request"].reduce(hmac,secretKey);
  const signature = hmac(signingKey,`${algorithm}\n${stamp}\n${scope}\n${digest}`).toString("hex");
  return `https://${host}/${path}?${params}&X-Tos-Signature=${signature}`;
}

function videoStore(config,request=fetch) {
  const {bucket,region,accessKey,secretKey} = config;
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket || "") ||
      !/^[a-z]+-[a-z]+-\d+$/.test(region || "") || !accessKey || !secretKey)
    throw Error("Check your TOS bucket, region and storage credentials.");
  const pending = new Map();
  async function remove(paths) {
    await Promise.all(paths.map(async path=>{
      try {
        const r = await request(sign(config,"DELETE",path,300),{
          method:"DELETE",redirect:"error",signal:AbortSignal.timeout(10000)
        });
        await r.body?.cancel();
        if (r.ok || r.status===404) return;
      } catch { /* Never print signed URLs or provider errors. */ }
      console.warn("Temporary video cleanup failed. Check rush-seedance/ in your TOS bucket.");
    }));
  }
  async function upload(file,ext,paths) {
    const path = `rush-seedance/${randomUUID()}.${ext}`;
    paths.push(path);
    const response = await request(sign(config,"PUT",path,300),{
      method:"PUT",body:file,redirect:"error",signal:AbortSignal.timeout(120000),
      headers:{"Content-Type":file.type}
    });
    await response.body?.cancel();
    if (!response.ok) throw Error("Upload failed.");
    return sign(config,"GET",path,3600);
  }
  async function finish(id) {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    await remove(entry.paths);
  }
  function track(id,paths) {
    if (!paths.length) return;
    const timer = setTimeout(()=>finish(id),3600_000);
    timer.unref();
    pending.set(id,{paths,timer});
  }
  return {upload,remove,track,finish};
}

module.exports = {videoStore,sign};
