import { definePack } from "@atogaki/stage";
import * as levels from "./levels.js";
import * as routing from "./routing.js";
import { world } from "./world.js";

/** Mixdown: a session as a song that is recorded on a multitrack tape machine, with a track for every file. */
export default definePack({
  id: "mixdown",
  name: "Mixdown",
  world,
  animations: [
    levels.overload, levels.spill, levels.playback, levels.inPhase, levels.metronome,
    routing.patch, routing.tuner,
    routing.bounce, routing.cassette,
    routing.arm, routing.patchbay,
  ],
});
