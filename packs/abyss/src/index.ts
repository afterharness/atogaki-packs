import { definePack } from "@atogaki/stage";
import * as messages from "./messages.js";
import { world } from "./world.js";

/** Abyss: a session as the way of a small submarine from the deep sea up into the light. */
export default definePack({
  id: "abyss",
  name: "Abyss",
  world,
  animations: [
    messages.plankton, messages.bubbles, messages.medusae,
  ],
});
