import { definePack } from "@atogaki/stage";
import * as marks from "./marks.js";
import { plan } from "./plan.js";

/** Blueprint: a session drafted onto the floor plan of its repo. */
export default definePack({
  id: "blueprint",
  name: "Blueprint",
  world: plan,
  animations: [
    marks.brief,
    marks.measure, marks.lens,
    marks.sweep,
    marks.detail, marks.hatch, marks.revision,
    marks.circuit, marks.reject,
    marks.offSheet, marks.stamp, marks.fan, marks.signOff,
  ],
});
