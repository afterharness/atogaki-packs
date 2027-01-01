import { definePack } from "@atogaki/stage";
import * as checks from "./checks.js";
import * as ciphers from "./ciphers.js";
import * as desk from "./desk.js";
import * as drafts from "./drafts.js";
import * as leads from "./leads.js";
import * as notes from "./notes.js";
import * as opens from "./opens.js";
import { world } from "./world.js";

/** Casefile: a session as a case that is solved on a corkboard, under a lamp, with red string. */
export default definePack({
  id: "casefile",
  name: "Casefile",
  world,
  animations: [
    notes.telegram, notes.typescript, notes.cipher,
    leads.loupe, leads.hand, leads.annotate,
    leads.torch, leads.leads,
    drafts.strikes, drafts.paste, drafts.proof, drafts.overlay, drafts.tight,
    ciphers.halves, ciphers.grille, ciphers.developed,
    checks.stamped, checks.cleared, checks.punched, checks.lampOut, checks.accused,
    desk.phone, desk.letter,
    desk.dossier, desk.bundle,
    desk.assigned, desk.unravel,
    desk.solved, desk.archived,
  ],
  openings: [opens.redString, opens.match, opens.shadow],
});
