import { definePack } from "@atogaki/stage";
import * as openings from "./openings.js";
import { world } from "./world.js";

/** Plain terminal: a session as the transcript of a shell, and nothing but that. */
export default definePack({
  id: "plain-terminal",
  name: "Plain terminal",
  world,
  animations: [
    openings.headline, openings.redacted,
    openings.branch,
    openings.ledger,
  ],
});
