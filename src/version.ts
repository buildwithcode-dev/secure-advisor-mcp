import { createRequire } from "node:module";

// package.json sits one level above both src/ (tests) and dist/ (runtime),
// and the Docker image copies it next to dist/.
const pkg = createRequire(import.meta.url)("../package.json") as { name: string; version: string };

export const SERVER_NAME = pkg.name;
export const SERVER_VERSION = pkg.version;
