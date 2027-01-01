import { definePack } from "@atogaki/stage";
import * as currents from "./currents.js";
import * as opens from "./opens.js";
import * as pours from "./pours.js";
import * as skies from "./skies.js";
import * as storms from "./storms.js";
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
    storms.wideRing, storms.clearing, storms.updraft, storms.roughWater,
    skies.farLightning, skies.cloud,
    skies.stillness, skies.highWater,
    storms.crown,
    skies.stillWater, skies.firstLight,
  ],
  openings: [opens.struck, opens.crown, opens.held],
});
