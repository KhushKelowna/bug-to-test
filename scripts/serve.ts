/** Serves dist/ on localhost for the browser tests. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { ROOT } from "../src/sandbox/prepare.ts";

const TYPES: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2" };
createServer((request, response) => {
  const path = normalize(new URL(request.url ?? "/", "http://x").pathname);
  const file = join(ROOT, "dist", path === "/" ? "index.html" : path);
  readFile(file)
    .then((body) => response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain" }).end(body))
    .catch(() => response.writeHead(404).end());
}).listen(4173, "127.0.0.1");
