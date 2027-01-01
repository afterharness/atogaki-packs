import { definePack } from "@atogaki/stage";
import * as editions from "./editions.js";
import * as journeys from "./journeys.js";
import * as notices from "./notices.js";
import * as opens from "./opens.js";
import * as patterns from "./patterns.js";
import * as signals from "./signals.js";
import * as works from "./works.js";
import { world } from "./world.js";

/** Metro: a session as traffic on a transit map, whose lines open as the agent runs along them. */
export default definePack({
  id: "metro",
  name: "Metro",
  world,
  animations: [
    notices.departures, notices.allStops, notices.ticket,
    journeys.doors, journeys.stripMap, journeys.punch,
    journeys.journeyPlanner, journeys.inspectors,
    works.newStops, works.tunnel, works.trackLaying, works.points, works.opening, works.relaid,
    patterns.loops, patterns.mosaic, patterns.interlacing,
    signals.allClear, signals.goodService, signals.goodsTrain, signals.redSignals, signals.barriers,
    journeys.farTerminal,
    editions.newEdition, editions.stamp,
    editions.depot,
    editions.roundTrip, editions.rushHour,
  ],
  openings: [opens.headlights, opens.doors, opens.race],
});
