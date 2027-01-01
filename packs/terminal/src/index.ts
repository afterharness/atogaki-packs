import { definePack } from "@atogaki/stage";
import * as opens from "./opens.js";
import * as tools from "./tools.js";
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
    tools.gutter, tools.patchbay, tools.tabRun, tools.traceback,
    tools.history, tools.palette, tools.loupe, tools.spool,
    tools.index, tools.journal, tools.duplex, tools.multiplex,
  ],
  openings: [opens.keys, opens.splits, opens.shaft],
});
