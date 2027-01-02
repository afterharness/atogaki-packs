import { definePack } from "@atogaki/stage";
import * as bonus from "./bonus.js";
import { level } from "./level.js";
import * as moves from "./moves.js";
import * as tiles from "./tiles.js";
import * as opens from "./opens.js";

/** Arcade: a session as a run through an old platform game. */
export default definePack({
  id: "arcade",
  name: "Arcade",
  world: level,
  animations: [
    moves.quest, tiles.puzzle,
    moves.coin, moves.chest,
    moves.scout,
    moves.bricks, moves.screen, moves.powerUp, tiles.smash,
    moves.boss, moves.clear,
    moves.pipe, moves.flag, moves.party, moves.finish,
    bonus.magnet, bonus.shieldBreak, bonus.afterimage, bonus.sonar,
    bonus.parade, bonus.yoYo, bonus.cartridge, bonus.combo,
    bonus.saveSlot, bonus.hatchling, bonus.subway, bonus.select,
  ],
  openings: [opens.bossNight, opens.comet, opens.warp],
});
