import { definePack } from "@atogaki/stage";
import * as ciphers from "./ciphers.js";
import * as growth from "./growth.js";
import * as opens from "./opens.js";
import * as signals from "./signals.js";
import * as walks from "./walks.js";
import { world } from "./world.js";

/** Graph: a session as an agent's way through a network of files, which grows as it works. */
export default definePack({
  id: "graph",
  name: "Graph",
  world,
  animations: [
    walks.query, walks.tokens, ciphers.genesis,
    walks.visit, walks.unfold, walks.gather,
    walks.ripple, walks.routes,
    growth.sprout, growth.rewire, growth.readout, growth.keystone, growth.lattice, growth.converge,
    ciphers.bloom, ciphers.rebuild,
    signals.propagate, signals.heartbeat, signals.cascade, signals.shortCircuit,
    signals.remote, signals.handshake,
    signals.snapshot, signals.chain,
    signals.fork, signals.hive,
    signals.overview, signals.constellation,
  ],
  openings: [opens.bigBang, opens.signal, opens.mind],
});
