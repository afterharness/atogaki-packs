import { definePack } from "@atogaki/stage";
import * as edits from "./edits.js";
import * as newsroom from "./newsroom.js";
import * as opens from "./opens.js";
import * as ornaments from "./ornaments.js";
import * as press from "./press.js";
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
    edits.composingStick, edits.pasteUp, edits.inking, edits.proofMarks, edits.newStory, edits.stopPress,
    ornaments.forme, ornaments.border, ornaments.pied,
    press.cleanProof, press.pressRun, press.spoiledProof, press.webBreak,
    newsroom.wire, newsroom.tube,
    press.impression, press.bundle,
    newsroom.assignments,
    newsroom.fold, newsroom.dryingLine,
  ],
  openings: [opens.extra, opens.halftone, opens.nightRun],
});
