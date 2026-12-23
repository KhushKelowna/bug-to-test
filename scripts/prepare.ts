/** Downloads and installs every commit the bugs need: npm run prepare:bugs [-- --only <id,id>] */
import { parseArgs } from "node:util";
import { loadBugs, loadTargets } from "../src/sandbox/load.ts";
import { prepareBugs } from "../src/sandbox/prepare-bugs.ts";

const { values } = parseArgs({ options: { only: { type: "string" } } });
const ready = await prepareBugs(await loadBugs(values.only), await loadTargets());
console.log(`Ready: ${ready.map((b) => b.id).join(", ")}`);
