import { definePack } from "@atogaki/stage";
import * as floats from "./floats.js";
import * as passes from "./passes.js";
import { screen } from "./screen.js";

/** Terminal: a session as it would look in an editor with a file tree and a shell. */
export default definePack({
  id: "terminal",
  name: "Terminal",
  world: screen,
  animations: [
    floats.ask,
    floats.skim, floats.finder,
    floats.grep, passes.radar,
    floats.insert, floats.zen,
    floats.ticks, passes.progress, floats.alarm,
    floats.notify, floats.log, passes.push, floats.split, floats.stat,
  ],
});
