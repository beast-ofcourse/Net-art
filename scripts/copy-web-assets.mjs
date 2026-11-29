import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const from = resolve(root, "src/web");
const to = resolve(root, "dist/web");

await mkdir(to, { recursive: true });
await Promise.all([
  copyFile(resolve(from, "index.html"), resolve(to, "index.html")),
  copyFile(resolve(from, "styles.css"), resolve(to, "styles.css")),
]);
