import { definePack } from "@atogaki/stage";
import * as cutting from "./cutting.js";
import * as dispatch from "./dispatch.js";
import * as finale from "./finale.js";
import * as inspection from "./inspection.js";
import { underTray } from "./kit.js";
import * as opening from "./opening.js";
import * as opens from "./opens.js";
import * as trials from "./trials.js";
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
    trials.jam, trials.crack, trials.swing, trials.wind,
    dispatch.stem, dispatch.gong,
    dispatch.bridge, dispatch.rubies,
    dispatch.hands,
    finale.dial, finale.casing,
  ].map(underTray),
  openings: [opens.descent, opens.midnight, opens.firstTick],
});
