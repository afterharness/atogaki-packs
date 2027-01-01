import { definePack } from "@atogaki/stage";
import * as prompts from "./prompts.js";
import * as reading from "./reading.js";
import { world } from "./world.js";

/** Front page: a session as the making of a newspaper, from the layout in pencil to the printed page. */
export default definePack({
  id: "front-page",
  name: "Front page",
  world,
  animations: [
    prompts.typeset, prompts.roller, prompts.typecase,
    reading.gauge, reading.loupe, reading.pickUp,
    reading.underscore, reading.flags,
  ],
});
