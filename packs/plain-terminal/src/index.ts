import { definePack } from "@atogaki/stage";
import * as edits from "./edits.js";
import * as lines from "./lines.js";
import * as openings from "./openings.js";
import * as opens from "./opens.js";
import { world } from "./world.js";

/** Plain terminal: a session as the transcript of a shell, and nothing but that. */
export default definePack({
  id: "plain-terminal",
  name: "Plain terminal",
  world,
  animations: [
    openings.headline, openings.redacted,
    lines.select,
    lines.tally,
    edits.feed, edits.bracket, edits.typeset,
    lines.signed, lines.recoil,
    lines.roundtrip,
    lines.ruled,
    openings.branch,
    openings.ledger,
  ],
  openings: [opens.cursor, opens.flood, opens.torus],
});
