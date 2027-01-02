import { definePack } from "@atogaki/stage";
import * as glimmer from "./glimmer.js";
import * as growth from "./growth.js";
import * as lamps from "./lamps.js";
import * as messages from "./messages.js";
import * as tides from "./tides.js";
import * as voyages from "./voyages.js";
import { world } from "./world.js";
import * as opens from "./opens.js";

/** Abyss: a session as the way of a small submarine from the deep sea up into the light. */
export default definePack({
  id: "abyss",
  name: "Abyss",
  world,
  animations: [
    messages.plankton, messages.bubbles, messages.medusae,
    lamps.caustics, lamps.shoal, lamps.polyps,
    lamps.sonar, lamps.drift,
    growth.sap, growth.graft, growth.settle, growth.relight,
    glimmer.fanlight, glimmer.swarm, glimmer.revive,
    tides.spawning, tides.daybreak, tides.pressure, tides.blackout,
    tides.call, tides.cable,
    voyages.vial,
    voyages.launch,
    voyages.surfacing, voyages.homecoming,
  ],
  openings: [opens.eye, opens.lanterns, opens.shoalBall],
});
