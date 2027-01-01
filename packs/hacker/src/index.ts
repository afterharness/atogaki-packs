import { definePack } from "@atogaki/stage";
import * as briefs from "./briefs.js";
import * as cuts from "./cuts.js";
import * as picks from "./picks.js";
import { world } from "./world.js";

/** Hacker: a session as the way into a vault, seen from above, for the look of a heist. */
export default definePack({
  id: "hacker",
  name: "Hacker",
  world,
  animations: [
    briefs.decode, briefs.tumblers, briefs.cipher,
    picks.pick, picks.scan,
    picks.sweep, picks.collar,
    cuts.inject, cuts.recut, cuts.splice, cuts.lastPin, cuts.flood,
  ],
});
