import { definePack } from "@atogaki/stage";
import { world } from "./world.js";

/** Casefile: a session as a case that is solved on a corkboard, under a lamp, with red string. */
export default definePack({
  id: "casefile",
  name: "Casefile",
  world,
  animations: [],
});
