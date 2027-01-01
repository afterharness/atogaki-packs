import { definePack } from "@atogaki/stage";
import * as briefs from "./briefs.js";
import { world } from "./world.js";

/** Hacker: a session as the way into a vault, seen from above, for the look of a heist. */
export default definePack({
  id: "hacker",
  name: "Hacker",
  world,
  animations: [
    briefs.decode, briefs.tumblers, briefs.cipher,
  ],
});
