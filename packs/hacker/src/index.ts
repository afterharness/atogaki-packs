import { definePack } from "@atogaki/stage";
import * as alarms from "./alarms.js";
import * as briefs from "./briefs.js";
import * as cuts from "./cuts.js";
import * as jobs from "./jobs.js";
import { corridor, door, lastNumber, lock } from "./openings.js";
import * as picks from "./picks.js";
import { world } from "./world.js";

/** Hacker: a session as the way into a vault, seen from above, for the look of a heist. */
export default definePack({
  id: "hacker",
  name: "Hacker",
  world,
  animations: [
    briefs.decode, briefs.tumblers, briefs.cipher,
    picks.pick, picks.scan,
    picks.sweep, picks.collar,
    cuts.inject, cuts.recut, cuts.splice, cuts.lastPin, cuts.flood,
    alarms.openWay, alarms.rounds, alarms.notch, alarms.trace, alarms.lockdown,
    jobs.tap, jobs.pack, jobs.crew,
    jobs.opened, jobs.tally,
  ],
  openings: [door, corridor, lock, lastNumber],
});
