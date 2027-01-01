import { definePack } from "@atogaki/stage";
import * as cutting from "./cutting.js";
import * as inspection from "./inspection.js";
import * as opening from "./opening.js";
import { world } from "./world.js";

/** Clockwork: a session as the work on a watch, whose wheels are the files. */
export default definePack({
  id: "clockwork",
  name: "Clockwork",
  world,
  animations: [
    opening.caseback, opening.graverPlate, opening.rosette,
    inspection.loupe, inspection.oil, inspection.gauge,
    inspection.regulator, inspection.raking,
    cutting.mill, cutting.overhaul, cutting.chapter, cutting.exploded, cutting.trued, cutting.punch, cutting.coil,
  ],
});
