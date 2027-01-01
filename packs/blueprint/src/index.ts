import { definePack } from "@atogaki/stage";
import * as paper from "./paper.js";
import * as draft from "./draft.js";
import * as marks from "./marks.js";
import { plan } from "./plan.js";
import * as opens from "./opens.js";

/** Blueprint: a session drafted onto the floor plan of its repo. */
export default definePack({
  id: "blueprint",
  name: "Blueprint",
  world: plan,
  animations: [
    marks.brief, draft.plot,
    marks.measure, marks.lens,
    marks.sweep,
    marks.detail, marks.hatch, marks.revision,
    draft.survey, draft.redraw,
    marks.circuit, marks.reject,
    marks.offSheet, marks.stamp, marks.fan, marks.signOff,
    paper.vellum, paper.shear, paper.plumb, paper.register,
    paper.maquette, paper.rubbing, paper.unroll, paper.inlay,
    paper.bind, paper.foundation, paper.foldout, paper.dividers,
  ],
  openings: [opens.compasses, opens.tower, opens.pencil],
});
