import { definePack } from "@atogaki/stage";
import * as walks from "./walks.js";
import { world } from "./world.js";

/** Graph: a session as an agent's way through a network of files, which grows as it works. */
export default definePack({
  id: "graph",
  name: "Graph",
  world,
  animations: [
    walks.query, walks.tokens,
    walks.visit, walks.unfold, walks.gather,
    walks.ripple, walks.routes,
  ],
});
