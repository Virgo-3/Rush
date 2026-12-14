"use strict";

// Shared by the studio and the local bridge. File names and library IDs stay local.
const SeedMedia = (() => {
  const limits = {image:30,video:10,audio:10};
  const formats = new Map([
    ["image/png","png"], ["image/jpeg","jpeg"], ["image/webp","webp"],
    ["image/gif","gif"], ["image/bmp","bmp"],
    ["audio/wav","wav"], ["audio/x-wav","wav"], ["audio/wave","wav"],
    ["audio/mpeg","mp3"], ["audio/mp3","mp3"],
    ["video/mp4","mp4"], ["video/quicktime","mov"]
  ]);
  const maxUpload = 256_000_000;
  const maxRequest = 64_000_000;

  function format(file) {
    const ext = formats.get(file.type);
    if (!ext) throw Error("Use PNG, JPEG, WebP, GIF, BMP, WAV, MP3, MP4 or MOV.");
    const kind = file.type.split("/")[0];
    if (kind === "image" && file.size >= 30_000_000) throw Error("Use an image smaller than 30 MB.");
    if (kind === "audio" && file.size > 15_000_000) throw Error("Audio clips must be 15 MB or smaller.");
    if (kind === "video" && file.size > 200_000_000) throw Error("Videos must be 200 MB or smaller.");
    if (!file.size) throw Error("This file is empty.");
    return {kind,ext};
  }

  // These URLs go only to ModelArk. The bridge never fetches addresses supplied by the client.
  function hosted(value) {
    if (typeof value !== "string" || !value || value.length > 8192) return false;
    if (/^asset:\/\/[a-zA-Z0-9_-]{1,128}$/.test(value)) return true;
    if (!URL.canParse(value)) return false;
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.hash &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) && !u.hostname.endsWith(".local");
  }

  function describe(refs) {
    const counts = {image:0,video:0,audio:0};
    const time = {audio:0,video:0};
    let bytes = 0, encoded = 0;
    return refs.map(({file,url,width,height,seconds})=>{
      const {kind,ext} = file ? format(file) : {kind:"video"};
      const number = ++counts[kind];
      if (number > limits[kind]) throw Error(`Select up to ${limits[kind]} ${kind} references.`);
      if (!file) {
        if (!hosted(url)) throw Error("Use an HTTPS video link or asset:// ID.");
      } else {
        if (url !== undefined) throw Error("Choose a file or a video link.");
        bytes += file.size;
        if (bytes > maxUpload-100_000) throw Error("The selected files exceed the 256 MB local upload limit.");
        if (kind !== "video") encoded += 4*Math.ceil(file.size/3);
        if (encoded > maxRequest-100_000) throw Error("Images and audio exceed the encoded 64 MB limit. Select smaller files.");
        if (kind !== "audio") {
          if (![width,height].every(n=>Number.isInteger(n) && n >= 300 && n <= 6000) ||
              width/height < .4 || width/height > 2.5)
            throw Error("Use 300–6,000 px per side and an aspect ratio between 2:5 and 5:2.");
          if (kind === "video" && (width*height < 407696 || width*height > 8847360))
            throw Error("Use a video with 407,696–8,847,360 pixels per frame.");
        }
        if (kind !== "image") {
          if (!Number.isFinite(seconds) || seconds < 2 || seconds > 30)
            throw Error("Use a clip between 2 and 30 seconds long.");
          time[kind] += seconds;
          if (time[kind] > 30) throw Error(`Keep ${kind} references within 30 seconds total.`);
        }
      }
      return {kind,ext,tag:`@${kind}${number}`};
    });
  }
  return {format,describe,hosted,maxUpload,maxRequest};
})();
if (typeof module !== "undefined") module.exports = SeedMedia;
