import { definePack } from "@atogaki/stage";
import * as notes from "./notes.js";
import { world } from "./world.js";

/** Casefile: a session as a case that is solved on a corkboard, under a lamp, with red string. */
export default definePack({
  id: "casefile",
  name: "Casefile",
  world,
  animations: [
    notes.telegram, notes.typescript, notes.cipher,
  ],
});
