import { definePack } from "@atogaki/stage";
import { world } from "./world.js";

/** Mixdown: a session as a song that is recorded on a multitrack tape machine, a track for every file. */
export default definePack({
  id: "mixdown",
  name: "Mixdown",
  world,
  animations: [],
});
