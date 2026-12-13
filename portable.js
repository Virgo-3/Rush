"use strict";
// Optional distribution build. Local development runs directly from index.html.
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const read = file => readFileSync(path.join(__dirname,file), "utf8");
const scripts = [];
const html = read("index.html")
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read("style.css")}\n</style>`)
  .replace(/<script defer src="([^"]+)"><\/script>/g, (_, file) => {
    scripts.push(`<script>\n${read(file)}\n</script>`);
    return "";
  })
  .replace("</body>", () => scripts.join("\n") + "\n</body>");
writeFileSync(process.argv[2] || "Rush.html", html);
