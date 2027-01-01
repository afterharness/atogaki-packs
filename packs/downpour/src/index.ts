import { definePack } from "@atogaki/stage";
import * as currents from "./currents.js";
import * as fronts from "./fronts.js";
import * as pours from "./pours.js";
import * as words from "./words.js";
import { world } from "./world.js";

/** Downpour: a session as rain made of signs, which settles into files and clears up as the work gets done. */
export default definePack({
  id: "downpour",
  name: "Downpour",
  world,
  animations: [
    words.condense, words.surface, words.omens,
    currents.trickle, currents.mirror, currents.garland,
    currents.gust, currents.undertow,
    pours.drops, pours.shelter, pours.lamplight, pours.cloudburst,
    pours.waterspout, pours.swell,
    fronts.wideRing, fronts.clearing, fronts.updraft, fronts.roughWater,
    fronts.farLightning, fronts.cloud,
    fronts.stillness, fronts.highWater,
    fronts.crown,
    fronts.stillWater, fronts.firstLight,
  ],
});
