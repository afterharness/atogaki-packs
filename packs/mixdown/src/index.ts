import { definePack } from "@atogaki/stage";
import * as endings from "./endings.js";
import * as levels from "./levels.js";
import * as listening from "./listening.js";
import * as openings from "./openings.js";
import * as opens from "./opens.js";
import * as patterns from "./patterns.js";
import * as routing from "./routing.js";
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
    levels.overload, levels.spill, levels.playback, levels.inPhase, levels.metronome,
    routing.patch, routing.tuner,
    routing.bounce, routing.cassette,
    routing.arm, routing.patchbay,
    endings.fromTheTop, endings.pressing,
  ],
  openings: [opens.needle, opens.speaker, opens.drop],
});
