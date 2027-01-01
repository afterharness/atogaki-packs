import { definePack } from "@atogaki/stage";
import { world } from "./world.js";

/** Metro: a session as traffic on a transit map, whose lines open as the agent runs along them. */
export default definePack({ id: "metro", name: "Metro", world, animations: [] });
