import { definePack } from "@atogaki/stage";
import * as listening from "./listening.js";
import * as openings from "./openings.js";
import * as patterns from "./patterns.js";
import * as takes from "./takes.js";
import { world } from "./world.js";

/** Mixdown: a session as a song that is recorded on a multitrack tape machine, with a track for every file. */
export default definePack({
  id: "mixdown",
  name: "Mixdown",
  world,
  animations: [
    openings.lyrics, openings.cutting, openings.pianoRoll,
    listening.solo, listening.scope, listening.reels,
    listening.sweep, listening.spectrum,
    takes.take, takes.splice, takes.overdub, takes.automation, takes.cleanTake,
    patterns.sequencer, patterns.score, patterns.quantize,
  ],
});
