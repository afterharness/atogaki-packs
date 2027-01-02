import { clamp, createRng, crewCells, crewEntry, crewNames, easeBack, easeOut, fade, mix, part, safeArea, write, type AgentState, type Box, type Brush, type Crew, type FileState, type Frame, type Scene, type World } from "@atogaki/stage";
import { at as rngAt, BLOCK, Level, planCourse, roadOf, TILE, type Fight, type Hole, type Station, type Thing } from "./course.js";
import { BAT, BOSS, burst, COIN, FIRE, GEM, HEART, HERO, HURT, JUMP, PAGE, PLANT, RUN, snap, sprite, STAR, WALKER, WING } from "./sprites.js";

/** Size of one pixel of the hero, in world units. */
const PIXEL = 6;

/** The level a scene plays in, which its world has planned. */
export const levelOf = (scene: Scene): Level | undefined => (scene.course instanceof Level ? scene.course : undefined);

/** Fills a box on whole pixels, so that no seams show. */
function block(g: Brush, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** A box with a dark outline, lit from the top left. */
function plate(g: Brush, scene: Scene, color: string, x: number, y: number, w: number, h: number, edge = 5): void {
  block(g, scene.theme.colors.panel, x, y, w, h);
  block(g, mix(color, "#000000", 0.35), x + edge, y + edge, w - 2 * edge, h - 2 * edge);
  block(g, mix(color, "#ffffff", 0.35), x + edge, y + edge, w - 3 * edge, h - 3 * edge);
  block(g, color, x + 2 * edge, y + 2 * edge, w - 4 * edge, h - 4 * edge);
}

/** The world units that are in the frame, with some room at the sides. */
function span({ camera, frame }: Scene, room = 160): [number, number] {
  const half = frame.width / 2 / camera.zoom + room;
  return [camera.x - half, camera.x + half];
}

const paintOf = (scene: Scene, file: { group: number }) => scene.theme.colors.files[file.group % scene.theme.colors.files.length] as string;

/** Draws in screen pixels from inside the world. */
function onScreen(g: Brush, { camera, frame }: Scene, draw: () => void): void {
  g.save();
  g.translate(camera.x, camera.y);
  g.scale(1 / camera.zoom, 1 / camera.zoom);
  g.translate(-frame.width / 2, -frame.height / 2);
  draw();
  g.restore();
}

/** Sky, clouds, mountains, hills, and a forest, each following the hero at its own pace. */
function backdrop(g: Brush, scene: Scene): void {
  const { width } = scene.frame;
  // All layers stand on the road, so they go by where that is.
  const tall = width < scene.frame.height ? roadOf(scene.frame) / 0.78 : scene.frame.height;
  const { scenery, light, theme, camera } = scene;
  const bands = 12;
  for (let band = 0; band < bands; band++) block(g, mix(scenery.sky, scenery.horizon, band / (bands - 1)), 0, (band * tall * 0.8) / bands, width, (tall * 0.8) / bands + 2);
  const rng = createRng(17);
  for (let index = 0; index < 90; index++) {
    const [x, y, size, phase] = [rng() * width, rng() * tall * 0.6, rng.pick([4, 4, 8]), rng() * 3];
    const shine = (Math.floor(scene.t * 2 + phase) % 3 === 0 ? 0.3 : 0.8) * clamp(1 - light * 2.5);
    if (shine > 0) block(g, fade("#ffffff", shine), (((x - camera.x * 0.02) % width) + width) % width, y, size, size);
  }
  const sun = { x: snap(width * 0.8, 8), y: snap(tall * (1 - 0.82 * light), 8) };
  for (const [size, color] of [[9, fade(theme.colors.agent, 0.18)], [7, theme.colors.agent]] as const) {
    for (let row = -size; row <= size; row++) {
      const half = Math.round(Math.sqrt(size * size + size - row * row)) * 10;
      block(g, color, sun.x - half, sun.y + row * 10, half * 2, 11);
    }
  }
  /** Calls `draw` for every slot of a layer that is in view, with a number that belongs to the slot. */
  const layer = (speed: number, step: number, draw: (x: number, slot: number) => void) => {
    const shift = camera.x * speed;
    for (let slot = Math.floor(shift / step) - 2; slot * step - shift < width + step; slot++) draw(Math.round(slot * step - shift), slot);
  };
  const cloud = mix(scenery.horizon, "#ffffff", 0.15 + 0.6 * light);
  layer(0.08, 460, (x, slot) => {
    const own = createRng(slot, 5);
    const [y, size] = [snap(tall * own.between(0.06, 0.4), 8), own.pick([8, 12, 16])];
    for (const [dx, dy, w] of [[2, 0, 5], [1, 1, 9], [0, 2, 12]] as const) block(g, fade(cloud, 0.75), x + own.between(0, 60) + dx * size, y + dy * size, w * size, size + 1);
  });
  const line = tall * 0.78;
  const far = mix(mix(scenery.horizon, scenery.sky, 0.55), scenery.line, 0.18);
  layer(0.1, 420, (x, slot) => {
    const high = 200 + createRng(slot, 6)() * 190;
    for (let row = 0; row < high; row += 14) {
      const half = snap(((row + 14) / high) * high * 0.8, 14);
      block(g, row < 56 ? mix(far, "#ffffff", 0.3) : far, x + 210 - half, line - high + row, half * 2, 15);
    }
  });
  const near = mix(scenery.horizon, scenery.ground, 0.55);
  layer(0.22, 24, (x, slot) => {
    const hill = Math.abs(Math.sin(slot * 0.09)) * 120 + Math.abs(Math.sin(slot * 0.031 + 1)) * 80;
    block(g, near, x, line - snap(hill, 12), 25, hill + 60);
  });
  const wood = mix(near, "#000000", 0.22);
  layer(0.42, 118, (x, slot) => {
    const own = createRng(slot, 7);
    const [high, dx] = [own.between(90, 190), own.between(0, 50)];
    if (own() < 0.25) return;
    block(g, mix(wood, "#000000", 0.25), x + dx + 26, line - 40, 12, 60);
    for (let row = 0; row < high; row += 12) block(g, wood, x + dx + 32 - snap(8 + ((row % 48) + row * 0.35) * 0.55, 4), line - high - 24 + row, snap(8 + ((row % 48) + row * 0.35) * 0.55, 4) * 2, 13);
  });
}

/** Whether a tile has no ground under it, and why. */
const holeAt = (level: Level, x: number): Hole | undefined => level.holes.find((hole) => x >= hole.from && x < hole.to);

/** What stands around on a building site: a scaffold, a crate, a cone, or a heap of sand. */
function onSite(g: Brush, scene: Scene, x: number, kind: number): void {
  const { scenery: { ground }, theme: { colors } } = scene;
  const wood = mix(ground, "#a8753f", 0.75);
  const dark = mix(wood, "#000000", 0.45);
  if (kind < 0.3) {
    const pole = mix(ground, "#8d97a8", 0.7);
    for (const dx of [0, 96]) block(g, mix(pole, "#000000", 0.3), x + dx, -232, 10, 232);
    for (const high of [76, 152, 228]) {
      block(g, dark, x - 14, -high - 2, 134, 16);
      block(g, wood, x - 14, -high - 2, 134, 8);
    }
    for (let step = 0; step < 6; step++) block(g, mix(pole, "#000000", 0.45), x + 12 + step * 14, -68 + step * 10, 14, 8);
  } else if (kind < 0.55) {
    for (const [dx, high] of [[0, 0], [66, 0], [32, 60]] as const) {
      block(g, dark, x + dx, -high - 60, 60, 60);
      block(g, wood, x + dx + 6, -high - 54, 48, 48);
      block(g, dark, x + dx + 6, -high - 34, 48, 8);
    }
  } else if (kind < 0.8) {
    const bright = mix(colors.agent, ground, 0.12);
    for (const dx of [0, 70]) {
      block(g, mix(bright, "#000000", 0.4), x + dx, -8, 46, 8);
      for (const [row, half] of [[0, 17], [1, 13], [2, 9], [3, 5]] as const) block(g, row % 2 ? "#ffffff" : bright, x + dx + 23 - half, -20 - row * 12, half * 2, 12);
    }
  } else {
    const sand = mix(ground, "#d9b36c", 0.7);
    for (const [row, half] of [[0, 66], [1, 50], [2, 32], [3, 14]] as const) block(g, mix(sand, "#ffffff", row * 0.08), x + 66 - half, -14 - row * 14, half * 2, 14);
  }
}

/** What stands around in the castle: a piece of wall with a torch on it, a pillar, or a banner. */
function inCastle(g: Brush, scene: Scene, x: number, kind: number): void {
  const { scenery: { ground }, theme: { colors }, t } = scene;
  const stone = mix(mix(ground, "#6d7186", 0.8), "#000000", 0.18);
  const [dark, light] = [mix(stone, "#000000", 0.35), mix(stone, "#ffffff", 0.16)];
  if (kind < 0.55) {
    block(g, dark, x, -214, 168, 214);
    for (let row = 0; row < 6; row++) for (let brick = 0; brick < 3; brick++) block(g, row % 2 === brick % 2 ? stone : mix(stone, dark, 0.35), x + 4 + brick * 55, -208 + row * 35, 50, 30);
    for (const dx of [0, 64, 128]) {
      block(g, dark, x + dx, -250, 40, 40);
      block(g, light, x + dx + 4, -246, 32, 6);
    }
    const flicker = Math.floor(t * 9 + x) % 2;
    block(g, mix("#6b4a2f", "#000000", 0.2), x + 78, -124, 12, 40);
    block(g, colors.bad, x + 70, -154 - flicker * 4, 28, 30);
    block(g, colors.agent, x + 76, -148 - flicker * 8, 16, 24);
  } else if (kind < 0.8) {
    block(g, dark, x, -20, 64, 20);
    block(g, stone, x + 8, -190, 48, 170);
    block(g, light, x + 14, -190, 10, 170);
    block(g, dark, x, -208, 64, 20);
  } else {
    block(g, dark, x + 24, -216, 8, 216);
    block(g, colors.bad, x + 32, -210, 62, 72);
    block(g, mix(colors.bad, "#000000", 0.3), x + 32, -138, 18, 18);
    block(g, mix(colors.bad, "#000000", 0.3), x + 76, -138, 18, 18);
    block(g, colors.agent, x + 54, -188, 18, 26);
  }
}

/** Things beside the road that nobody has to jump over. They tell which area it goes through. */
function scenery(g: Brush, scene: Scene, level: Level, x: number): void {
  const rng = rngAt(x, 1);
  const kind = rng();
  if (holeAt(level, x) || holeAt(level, x + TILE * 2)) return;
  const { ground } = scene.scenery;
  const { site, castle } = level.area(x);
  if (site > 0.5) return onSite(g, scene, x, kind);
  if (castle > 0.5) return inCastle(g, scene, x, kind);
  const leaf = mix(ground, "#ffffff", 0.16);
  const dark = mix(ground, "#000000", 0.35);
  if (kind < 0.3) {
    for (const [dx, high] of [[0, 24], [18, 42], [48, 30]] as const) {
      block(g, dark, x + dx, -high - 6, 42, high + 6);
      block(g, leaf, x + dx + 6, -high, 30, high);
    }
  } else if (kind < 0.45) {
    for (const dx of [0, 36, 72]) block(g, mix(ground, "#6b4a2f", 0.7), x + dx, -48, 12, 48);
    block(g, mix(ground, "#8a6440", 0.7), x - 8, -38, 100, 10);
  } else if (kind < 0.6) {
    const bright = mix(scene.theme.colors.look, ground, 0.35);
    for (const [dx, high] of [[0, 34], [16, 60], [34, 42]] as const) {
      block(g, mix(bright, "#000000", 0.45), x + dx, -high, 18, high);
      block(g, bright, x + dx + 4, -high + 6, 7, high - 6);
    }
  } else if (kind < 0.8) {
    const cap = mix(scene.theme.colors.bad, ground, 0.35);
    block(g, mix("#ffffff", ground, 0.4), x + 22, -34, 16, 34);
    block(g, cap, x + 6, -54, 48, 22);
    block(g, cap, x + 14, -64, 32, 12);
    block(g, mix("#ffffff", cap, 0.25), x + 16, -52, 10, 10);
    block(g, mix("#ffffff", cap, 0.25), x + 36, -48, 8, 8);
  }
}

function ground(g: Brush, scene: Scene): void {
  const level = levelOf(scene);
  if (!level) return;
  const { theme } = scene;
  const [from, to] = span(scene);
  const deep = scene.camera.y + scene.frame.height / 2 / scene.camera.zoom + 60;
  const meadow = scene.scenery.ground;
  for (let slot = Math.floor(from / 380); slot * 380 < to; slot++) scenery(g, scene, level, slot * 380 + Math.floor(rngAt(slot, 2)() * 160));
  for (const { x, name } of level.signs) {
    if (x < from - 200 || x > to || holeAt(level, x)) continue;
    const wide = name.length * 13.5 + 40;
    block(g, mix("#6b4a2f", meadow, 0.2), x - 6, -70, 12, 70);
    plate(g, scene, mix("#a8753f", meadow, 0.15), x - wide / 2, -124, wide, 58);
    write(g, scene, name, x, -94, { size: 22, color: theme.colors.panel, weight: 800, align: "center", scenery: true });
  }
  for (let x = Math.floor(from / TILE) * TILE; x < to; x += TILE) {
    // Nothing grows on a building site, and a castle has a floor of stone.
    const { site, castle } = level.area(x);
    const grass = mix(mix(meadow, "#b98a52", 0.55 * site), "#7d8196", 0.72 * castle);
    const earth = mix(mix(mix(meadow, "#5a3423", 0.6), "#3d4054", 0.75 * castle), "#000000", 0.25);
    const hole = holeAt(level, x + 1);
    if (hole) {
      block(g, mix(earth, "#000000", 0.75), x, 14, TILE + 1, deep);
      if (hole.kind === "rails") continue;
      for (let part = 0; part < 4; part++) {
        const wave = snap(Math.sin(scene.t * 4 + (x + part * 12) * 0.05) * 8, 4);
        block(g, mix(theme.colors.bad, theme.colors.agent, 0.3), x + part * 12, 92 + wave, 13, deep);
        block(g, theme.colors.agent, x + part * 12, 92 + wave, 13, 8);
      }
      continue;
    }
    block(g, earth, x, 0, TILE + 1, deep);
    const rng = rngAt(x, 3);
    for (let stone = 0; stone < 5; stone++) block(g, mix(earth, stone % 2 ? "#ffffff" : "#000000", 0.13), x + snap(rng() * 36, 6), 36 + stone * 46 + snap(rng() * 24, 6), rng.pick([12, 18]), 12);
    block(g, grass, x, 0, TILE + 1, 20);
    block(g, mix(grass, "#ffffff", 0.3), x, 0, TILE + 1, 6);
    for (let blade = 0; blade < 4; blade++) block(g, grass, x + blade * 12, 18, 12, castle > 0.5 ? 6 : rng.pick([4, 10, 16]));
    if (holeAt(level, x - 1)) block(g, mix(earth, "#000000", 0.4), x, 20, 8, deep);
    if (holeAt(level, x + TILE + 1)) block(g, mix(earth, "#000000", 0.4), x + TILE - 8, 20, 8, deep);
  }
  for (const hole of level.holes) if (hole.to > from && hole.from < to) way(g, scene, level, hole, from, to);
}

/** What leads over a long hole: bricks that fall into place just in time, or rails. */
function way(g: Brush, scene: Scene, level: Level, hole: Hole, from: number, to: number): void {
  if (hole.kind === "pit") return;
  const { theme } = scene;
  const gaps = level.things.filter((thing) => thing.kind === "gap" && thing.x > hole.from && thing.x < hole.to);
  for (let x = Math.max(hole.from, Math.floor(from / TILE) * TILE); x < Math.min(hole.to, to); x += TILE) {
    if (gaps.some((gap) => Math.abs(x + TILE / 2 - gap.x) < gap.w / 2)) continue;
    if (hole.kind === "rails") {
      block(g, mix("#7a5230", scene.scenery.ground, 0.25), x + 18, 16, 12, 420);
      block(g, mix("#7a5230", scene.scenery.ground, 0.1), x + 4, 8, 40, 12);
      block(g, theme.colors.mutedOnPanel, x, 0, TILE + 1, 8);
      block(g, theme.colors.onPanel, x, 0, TILE + 1, 3);
      continue;
    }
    const lands = level.when(x) - 0.42;
    const k = part(scene.t, lands - 0.32, lands);
    if (k <= 0) continue;
    const y = -(1 - k * k) * 620;
    const age = scene.t - lands;
    const settle = age > 0 && age < 0.12 ? 6 : 0;
    plate(g, scene, mix(theme.colors.good, scene.scenery.ground, 0.25 * clamp(age / 2)), x, y + settle, TILE, TILE, 4);
    if (age > 0) burst(g, x, x + TILE / 2, 10, age / 0.4, [theme.colors.good, theme.colors.onPanel], 4, 60);
  }
}

/** A file's block. Before the hero gets to it, it is only an outline of what it will be. */
function fileBlock(g: Brush, scene: Scene, box: Box, paint: string, known: number, bump = 0): void {
  const color = mix(mix(paint, scene.theme.colors.panel, 0.45), paint, known);
  const y = box.y - bump;
  plate(g, scene, color, box.x, y, box.w, box.h, box.w > 60 ? 6 : 4);
  const pixel = box.w / 14;
  sprite(g, scene.theme, PAGE, box.x + box.w / 2, y + box.h / 2 + 3.5 * pixel, pixel, { tint: known > 0.5 ? scene.theme.colors.onPanel : fade(scene.theme.colors.onPanel, 0.35) });
}

function station(g: Brush, scene: Scene, { stop, at, box }: Station): void {
  const { theme, t } = scene;
  const file = scene.file(stop.path) as FileState;
  if (stop.kind === "also") {
    const k = part(t, at, at + 0.35);
    if (k < 1) sprite(g, theme, GEM, box.x + 20, box.y + 40 + Math.sin(t * 6 + box.x) * 4 - 90 * easeOut(k), 5 * (1 - k));
    burst(g, box.x, box.x + 20, box.y + 20, part(t, at, at + 0.4), [theme.colors.good, theme.colors.onPanel], 7, 80);
    return;
  }
  if (stop.kind === "search") {
    const show = easeBack(part(t, at, at + 0.25));
    if (show <= 0) return;
    const [w, h] = [box.w * show, box.h * show];
    block(g, fade(theme.colors.look, 0.35), box.x + (box.w - w) / 2 - 8, box.y + (box.h - h) / 2 - 8, w + 16, h + 16);
    fileBlock(g, scene, { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }, paintOf(scene, file), 1);
    return;
  }
  fileBlock(g, scene, box, paintOf(scene, file), part(t, at, at + 0.08), Math.sin(part(t, at, at + 0.22) * Math.PI) * 26 * (box.y < -200 ? 1 : -0.4));
}

/** The file that is being edited: a block with wings, dropping what is written in it. */
function flying(g: Brush, scene: Scene, level: Level): void {
  for (const { path, box } of level.flying(scene.t)) {
    const file = scene.file(path) as FileState;
    const wing = WING[Math.floor(scene.t * 9) % 2] as string[];
    const y = box.y + 44;
    sprite(g, scene.theme, wing, box.x + box.w + 12, y, 6);
    sprite(g, scene.theme, wing, box.x - 12, y, 6, { flip: true });
    fileBlock(g, scene, box, file.fresh > 0.5 ? mix(paintOf(scene, file), scene.theme.colors.good, 0.45) : paintOf(scene, file), 1);
  }
}

/** Everything that is in the hero's way, and what is left of it afterwards. */
function thing(g: Brush, scene: Scene, level: Level, { kind, at, x, w, nth }: Thing): void {
  const { theme, t } = scene;
  const { colors } = theme;
  const late = t - at;
  if (Math.abs(late) > 4) return;
  const frame = Math.floor(t * 7) % 2;
  switch (kind) {
    case "spikes":
      for (let spike = 0; spike < 3; spike++) {
        for (let row = 0; row < 7; row++) {
          const half = 2 + row * 2.4;
          block(g, colors.panel, x - w / 2 + 16 + spike * 32 - half - 3, -46 + row * 7, half * 2 + 6, 8);
          block(g, mix(colors.onPanel, colors.panel, 0.1 + row * 0.07), x - w / 2 + 16 + spike * 32 - half, -43 + row * 7, half * 2, 8);
        }
      }
      return;
    case "saw": {
      const at = x - late * 190;
      g.save();
      g.translate(at, -40);
      g.rotate(-t * 9);
      for (let tooth = 0; tooth < 8; tooth++) {
        g.rotate(Math.PI / 4);
        block(g, colors.panel, -11, -52, 22, 30);
        block(g, colors.mutedOnPanel, -6, -46, 12, 24);
      }
      for (const [size, color] of [[36, colors.panel], [30, colors.onPanel], [12, colors.panel], [6, colors.bad]] as const) block(g, color, -size, -size, size * 2, size * 2);
      g.restore();
      for (let spark = 0; spark < 3; spark++) block(g, colors.agent, at + 30 + ((t * 300 + spark * 37) % 70), -6 - ((t * 200 + spark * 23) % 30), 7, 7);
      return;
    }
    case "plant": {
      const up = clamp(0.35 + 0.65 * Math.sin(late * 5 - 1.9));
      sprite(g, theme, PLANT, x, -90 + (1 - up) * 70, 6);
      pipe(g, scene, x, 96);
      return;
    }
    case "pit":
      return;
    case "gap": {
      // A blob of fire leaps through the gap once the hero is over it.
      const k = part(late, 0.12, 0.95);
      if (k > 0 && k < 1) sprite(g, theme, FIRE[frame] as string[], x, 140 - Math.sin(k * Math.PI) * 420, 6);
      return;
    }
    case "mound": {
      for (let dx = 0; dx < w; dx += TILE) for (const row of [1, 2]) plate(g, scene, mix("#c9824a", scene.scenery.ground, 0.25), x + dx, -row * TILE, Math.min(TILE, w - dx), TILE, 4);
      return;
    }
    case "walker": {
      if (late < 0) sprite(g, theme, WALKER[frame] as string[], x - late * 110, 0, 6);
      else if (late < 0.3) {
        g.save();
        g.translate(x, 0);
        g.scale(1.25, 0.35);
        sprite(g, theme, WALKER[0] as string[], 0, 0, 6);
        g.restore();
      }
      burst(g, nth + 40, x, -30, part(late, 0, 0.5), [colors.bad, colors.onPanel], 12, 130);
      return;
    }
    case "bat": {
      const target = { x: level.x(at) + 330, y: -120 };
      const drop = Math.max(0, late);
      if (drop < 0.7) sprite(g, theme, BAT[late < 0 ? Math.floor(t * 9) % 2 : 0] as string[], target.x - Math.min(0, late) * 420 + drop * 160, target.y + 30 + Math.sin(Math.min(0, late) * 8) * 34 - drop * 260 + drop ** 2 * 1500, 6, { tint: late > 0 && late < 0.08 ? colors.onPanel : undefined });
      bullet(g, scene, level, at, target);
      burst(g, nth + 60, target.x, target.y, part(late, 0, 0.45), [colors.bad, colors.agent], 14, 150);
      return;
    }
    case "fire": {
      const from = level.boss(at - 0.75) - 90;
      const k = (late + 0.75) / 0.75;
      const far = from + (x - from) * k;
      if (k < 0 || k > 1.9) return;
      sprite(g, theme, FIRE[frame] as string[], far, -10, 7);
      for (let back = 1; back < 5; back++) block(g, fade(back % 2 ? colors.agent : colors.bad, 0.7 - back * 0.13), far + 30 + back * 18, -50 + ((back * 13 + Math.floor(t * 20) * 7) % 34), 14 - back * 2, 14 - back * 2);
      return;
    }
    case "blast":
      bullet(g, scene, level, at, { x: level.boss(at), y: -90 });
      return;
    case "smash": {
      const bug = (nth % 3 === 1 ? BAT : WALKER)[frame] as string[];
      const drop = Math.max(0, late);
      if (drop < 0.9) sprite(g, theme, bug, x + 40 - Math.min(0, late) * 110 + drop * 900, -(nth % 3 === 1 ? 60 : 0) - drop * 900 + drop ** 2 * 900, 6, { flip: drop > 0, tint: drop > 0 && drop < 0.07 ? colors.onPanel : undefined });
      burst(g, nth + 80, x + 50, -50, part(late, 0, 0.5), [colors.agent, colors.good, colors.look, colors.onPanel], 18, 210);
    }
  }
}

/** A shot of the hero that lands at `at`. */
function bullet(g: Brush, scene: Scene, level: Level, at: number, target: { x: number; y: number }): void {
  const k = part(scene.t, at - 0.24, at);
  if (k <= 0 || k >= 1) return;
  const from = level.agent("main", at - 0.24);
  const [x, y] = [from.x + 60 + (target.x - from.x - 60) * k, from.y - 34 + (target.y - from.y + 34) * k];
  block(g, scene.theme.colors.panel, x - 24, y - 11, 48, 22);
  block(g, scene.theme.colors.look, x - 18, y - 6, 38, 12);
  block(g, scene.theme.colors.onPanel, x + 4, y - 6, 14, 12);
  if (k < 0.3) block(g, scene.theme.colors.onPanel, from.x + 52, from.y - 54, 26, 40);
}

/** A pipe that stands on the ground. */
function pipe(g: Brush, scene: Scene, x: number, high: number): void {
  const { good, panel } = scene.theme.colors;
  block(g, panel, x - 42, -high + 20, 84, high - 20);
  block(g, good, x - 36, -high + 20, 72, high - 20);
  block(g, mix(good, "#ffffff", 0.5), x - 28, -high + 20, 10, high - 20);
  block(g, mix(good, "#000000", 0.35), x + 14, -high + 20, 22, high - 20);
  block(g, panel, x - 54, -high - 4, 108, 38);
  block(g, good, x - 48, -high + 2, 96, 26);
  block(g, mix(good, "#ffffff", 0.5), x - 40, -high + 2, 10, 26);
  block(g, mix(good, "#000000", 0.35), x + 24, -high + 2, 24, 26);
}

/** The boss waits at the edge of the frame, throws fire, and goes down with the check that passes. */
function boss(g: Brush, scene: Scene, level: Level, { from, won, slams, hits }: Fight): void {
  const { theme, t } = scene;
  const { colors } = theme;
  if (t < from - 0.3) return;
  const x = level.boss(won === null ? t : Math.min(t, won));
  const slam = slams.findLast((at) => t >= at - 0.3) as number;
  const gone = won === null ? -1 : t - won;
  if (gone > 1.4) return;
  // It drops in the first time, and later jumps before it comes down again.
  const k = part(t, slam - 0.3, slam);
  const high = slam === from ? (1 - k * k) * 900 : Math.sin(k * Math.PI) * 260;
  const age = t - slam;
  const hit = hits.some((at) => t >= at && t < at + 0.12);
  const breath = age > 0.3 ? Math.abs(Math.sin(t * 5)) * 16 : 0;
  if (gone < 0) {
    sprite(g, theme, BOSS, x + (hit ? 12 : 0), -high - breath, 9, { tint: hit ? colors.onPanel : undefined });
    const left = 1 - hits.filter((at) => at <= t).length / (hits.length + 1);
    if (age > 0.2) {
      block(g, colors.panel, x - 90, -218, 180, 22);
      block(g, colors.bad, x - 84, -212, 168 * left, 10);
    }
  } else {
    const fall = Math.max(0, gone - 0.25);
    g.save();
    g.translate(x + gone * 160, -fall * 500 + fall ** 2 * 1700 - 90);
    g.rotate(fall * 3);
    sprite(g, theme, BOSS, 0, 90, 9, { tint: Math.floor(t * 20) % 2 && gone < 0.6 ? colors.onPanel : undefined });
    g.restore();
    for (let blow = 0; blow < 6; blow++) {
      const own = createRng(blow, 31);
      burst(g, blow + 100, x + own.between(-110, 110) + gone * 100, -own.between(20, 190), part(gone, blow * 0.09, blow * 0.09 + 0.6), [colors.agent, colors.bad, colors.onPanel, colors.good], 22, 330);
    }
  }
  for (const at of slams) {
    const wave = part(t, at, at + 0.5);
    if (wave <= 0 || wave >= 1) continue;
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) block(g, fade(colors.onPanel, 1 - wave), level.boss(at) + side * (90 + wave * 420) - row * side * 26 - 14, -(34 - row * 9) * (1 - wave), 28, 34 * (1 - wave));
  }
}

/** A barrier across the road. A check that passes blows it away. */
function gate(g: Brush, scene: Scene, { at, x }: { at: number; x: number }): void {
  const { colors } = scene.theme;
  const late = scene.t - at;
  const open = easeOut(late / 0.22);
  const paint = late < 0 ? (Math.floor(scene.t * 6) % 2 ? colors.agent : mix(colors.agent, colors.panel, 0.4)) : colors.good;
  for (let beam = 0; beam < 5; beam++) {
    const y = -330 + beam * 62 - open * 420;
    if (open < 1) for (let part = 0; part < 7; part++) block(g, part % 2 ? paint : mix(paint, "#ffffff", 0.45), x - 11 + Math.sin(scene.t * 30 + part + beam) * 3, y + part * 9, 22, 10);
  }
  for (const side of [-1, 1]) {
    const y = side < 0 ? -372 : -26;
    plate(g, scene, mix(paint, colors.panel, 0.45), x - 42, y, 84, 52, 6);
    block(g, paint, x - 14, y + 18, 28, 14);
  }
  burst(g, x, x, -170, part(late, 0, 0.8), [colors.good, colors.agent, colors.onPanel], 34, 380);
  for (let coin = 0; coin < 7; coin++) {
    const k = part(late, 0.02 + coin * 0.03, 0.95);
    if (k <= 0 || k >= 1) continue;
    const spin = Math.abs(Math.cos(k * 12 + coin));
    g.save();
    g.translate(x + (coin - 2) * 95 * k + 60 * k, -210 - Math.sin(k * Math.PI) * (150 + (coin % 3) * 55) + k * 190);
    g.scale(Math.max(0.15, spin), 1);
    sprite(g, scene.theme, COIN, 0, 0, 5);
    g.restore();
  }
}

/** A checkpoint: the flag goes up as the hero runs by. */
function flag(g: Brush, scene: Scene, { from, at, x }: { from: number; at: number; x: number }): void {
  const { colors } = scene.theme;
  const k = easeOut(part(scene.t, from, at));
  plate(g, scene, colors.mutedOnPanel, x - 34, -24, 68, 24, 5);
  block(g, colors.panel, x - 9, -330, 18, 310);
  block(g, colors.onPanel, x - 4, -326, 8, 304);
  plate(g, scene, colors.agent, x - 17, -356, 34, 34, 5);
  for (let column = 0; column < 10; column++) {
    const wave = snap(Math.sin(scene.t * 9 - column * 0.6) * 7);
    block(g, column % 4 < 2 ? colors.good : colors.onPanel, x + 9 + column * 13, -110 - 205 * k + wave, 14, 84);
  }
  burst(g, x, x, -330, part(scene.t, at, at + 0.8), [colors.agent, colors.good, colors.look], 26, 280);
}

/** The end of the level: the pole to slide down and the castle behind it. */
function goal(g: Brush, scene: Scene, { at, x }: { at: number; x: number }): void {
  const { colors } = scene.theme;
  const pole = x + 34;
  plate(g, scene, colors.mutedOnPanel, pole - 34, -36, 68, 36, 5);
  block(g, colors.panel, pole - 9, -420, 18, 390);
  block(g, colors.good, pole - 4, -416, 8, 382);
  plate(g, scene, colors.agent, pole - 18, -448, 36, 36, 5);
  const down = part(scene.t, at, at + 0.55);
  for (let row = 0; row < 7; row++) block(g, row === 3 ? colors.onPanel : colors.agent, pole + 9, -400 + 270 * down + row * 11, (row < 4 ? row + 1 : 7 - row) * 26, 12);
  const stone = mix(colors.mutedOnPanel, scene.scenery.ground, 0.25);
  const left = x + 330;
  for (const [dx, wide, high] of [[0, 432, 192], [96, 240, 336]] as const) {
    for (let row = 0; row * TILE < high; row++) for (let dy = 0; dy < wide; dy += TILE) plate(g, scene, mix(stone, "#000000", ((row + dy / TILE) % 2) * 0.1), left + dx + dy, -(row + 1) * TILE, TILE, TILE, 3);
    for (let tooth = 0; tooth < wide; tooth += TILE * 2) plate(g, scene, stone, left + dx + tooth, -high - 36, TILE, 38, 3);
  }
  block(g, colors.panel, left + 168, -120, 96, 120);
  block(g, colors.panel, left + 180, -138, 72, 20);
  for (const dx of [140, 252]) block(g, scene.t > at + 0.6 ? colors.agent : colors.panel, left + dx, -270, 40, 54);
}

/** Lives, files seen, lines added, and how far through the level the hero is. */
function hud(g: Brush, scene: Scene, level: Level): void {
  const { theme, t, frame } = scene;
  const { colors } = theme;
  const asking = Math.max(0, ...scene.steps.map(({ step, start, end }) => (step.action === "prompt" ? Math.min(start < 0.01 ? 1 : part(t, start, start + 0.12), 1 - part(t, end, end + 0.3)) : 0)));
  if (asking >= 1) return;
  g.globalAlpha = 1 - asking;
  const wide = frame.width > frame.height;
  const [x, y] = wide ? [48, 44] : [safeArea(frame).x, frame.safe.y + (frame.width < frame.height ? 5 : 28)];
  const long = wide ? 640 : safeArea(frame).w;
  block(g, fade(colors.panel, 0.82), x, y, long, 92);
  block(g, colors.onPanel, x, y - 5, long, 5);
  block(g, colors.onPanel, x, y + 92, long, 5);
  block(g, colors.onPanel, x - 5, y, 5, 92);
  block(g, colors.onPanel, x + long, y, 5, 92);
  const passed = scene.steps.findLast(({ step, start, end }) => step.action === "run" && step.data.ok && CHECKS.includes(step.data.class) && start + (end - start) * 0.42 <= t)?.end ?? -1;
  const lost = level.hurts.filter((at) => at <= t && at > passed);
  for (let heart = 0; heart < 3; heart++) {
    const gone = 3 - heart <= lost.length;
    const age = gone ? t - (lost[2 - heart] as number) : 0;
    sprite(g, theme, HEART, x + 40 + heart * 50, y + 52 - (gone && age < 0.3 ? 14 * Math.sin((age / 0.3) * Math.PI) : 0), 6, { tint: gone ? (age < 0.5 && Math.floor(t * 16) % 2 ? colors.onPanel : mix(colors.panel, colors.mutedOnPanel, 0.35)) : undefined });
  }
  const seen = scene.files.filter((file) => file.seen > 0.5 && !file.idle).length;
  const added = scene.steps.reduce((sum, { step, start, end }) => sum + part(t, start + (end - start) * 0.12, end) * ((step.action === "edit" ? step.data.added : 0) + (step.also ?? []).reduce((all, file) => all + file.added, 0)), 0);
  const number = (value: number, left: number) => write(g, scene, String(Math.round(value)), left, y + 34, { size: 34, color: colors.onPanel, font: theme.fonts.display });
  sprite(g, theme, PAGE, x + 212, y + 50, 5, { tint: colors.look });
  number(seen, x + 238);
  plate(g, scene, colors.good, x + long * 0.56, y + 18, 34, 34, 4);
  number(added, x + long * 0.56 + 48);
  // The way through the level, with its checkpoints and the places where the boss got in.
  const [left, room] = [x + 20, long - 40];
  const spot = (time: number) => left + room * clamp(time / scene.duration);
  block(g, mix(colors.panel, colors.mutedOnPanel, 0.35), left, y + 72, room, 8);
  block(g, colors.agent, left, y + 72, spot(t) - left, 8);
  for (const { at } of level.flags) block(g, at <= t ? colors.good : colors.mutedOnPanel, spot(at) - 5, y + 65, 10, 22);
  for (const at of level.hurts) if (at <= t) block(g, colors.bad, spot(at) - 5, y + 65, 10, 22);
  sprite(g, theme, HERO.slice(0, 10), spot(t), y + 91, 2.4);
}

const CHECKS = ["test", "build", "lint"];

function files(g: Brush, scene: Scene): void {
  const level = levelOf(scene);
  if (!level) return;
  const { theme, t } = scene;
  const [from, to] = span(scene);
  const inView = (x: number, room = 0) => x > from - room && x < to + room;
  for (const file of scene.files) {
    if (!file.idle || !inView(file.box.x)) continue;
    const { x, y, w, h } = file.box;
    plate(g, scene, mix(scene.scenery.horizon, mix(paintOf(scene, file), theme.colors.panel, 0.4), 0.45), x, y, w, h, 4);
  }
  if (level.goal?.ok && inView(level.goal.x, 700)) goal(g, scene, level.goal);
  for (const item of level.flags) if (inView(item.x, 200)) flag(g, scene, item);
  for (const { down, up } of level.warps) for (const at of [down, up]) if (inView(level.x(at))) pipe(g, scene, level.x(at), 110);
  for (const at of level.springs) if (inView(level.x(at))) spring(g, scene, level.x(at), t - at);
  for (const item of level.gates) if (inView(item.x, 500)) gate(g, scene, item);
  for (const item of level.stations) if (inView(item.box.x)) station(g, scene, item);
  for (const item of level.things) thing(g, scene, level, item);
  for (const fight of level.fights) boss(g, scene, level, fight);
  for (const at of level.hurts) burst(g, at * 100, level.x(at), -60, part(t, at, at + 0.6), [theme.colors.bad, theme.colors.agent, theme.colors.onPanel], 20, 240);
  // Dust where the hero comes down.
  for (const hop of level.hops) {
    const lands = hop.at + hop.half;
    if (t > lands && t < lands + 0.3 && level.lift(lands + 0.01) === 0 && !holeAt(level, level.x(lands))) burst(g, lands * 100, level.x(lands), -4, (t - lands) / 0.3, [mix(scene.scenery.ground, "#ffffff", 0.5)], 6, 60);
  }
  flying(g, scene, level);
  onScreen(g, scene, () => hud(g, scene, level));
}

/** Height of one player's row, by how many there are and how wide the frame is. */
const rowOf = ({ width, height }: Frame, count: number) => (width > height ? Math.min(82, Math.floor(268 / Math.ceil(count / (count > 3 ? 2 : 1)))) : 76);

/** Where the panel with the players is: under the score, clear of the road and of the code. */
function partyBox(frame: Frame, count: number): { box: Box; columns: number } {
  const wide = frame.width > frame.height;
  const columns = wide ? (count > 3 ? 2 : 1) : Math.min(count, count === 4 || frame.width < frame.height ? 2 : 3);
  const rows = Math.ceil(count / columns);
  const high = rows * rowOf(frame, count) + (rows - 1) * 10;
  return { box: wide ? { x: 43, y: 156, w: 790, h: high } : { ...safeArea(frame, 31), y: frame.safe.y + (frame.width < frame.height ? 117 : 140), h: high }, columns };
}

/** Every subagent as a player of the party, with a portrait in its own color. */
function party(g: Brush, scene: Scene, crew: Crew): void {
  const { theme, frame, t } = scene;
  const { colors } = theme;
  const { box, columns } = partyBox(frame, crew.members.length);
  const cells = crewCells({ ...box, x: box.x - (1 - crew.presence) * (box.w + 60) }, crew.members.length, columns, 10);
  const face = 58;
  const names = crewNames(crew.members.map(({ name }) => name), Math.floor(((cells[0] as Box).w - face - 22 * 2.6) / (22 * 0.6)));
  for (const [index, member] of crew.members.entries()) {
    const { x, y, w, h } = cells[index] as Box;
    g.save();
    g.globalAlpha *= clamp(member.presence);
    block(g, member.color, x, y, w, h);
    block(g, colors.panel, x + 4, y + 4, w - 8, h - 8);
    block(g, mix(member.color, colors.panel, 0.55), x + 4, y + 4, face - 4, h - 8);
    const hop = member.done < 1 && member.now ? Math.abs(Math.sin(t * 7 + index)) * 6 : 0;
    sprite(g, theme, HERO.slice(0, 10), x + face / 2 + 2, y + h / 2 + 20 - hop, 3.6);
    crewEntry(g, scene, crew, member, names[index] as string, { x: x + face - 4, y, w: w - face + 4, h });
    g.restore();
  }
}

/** A spring that throws the hero up. */
function spring(g: Brush, scene: Scene, x: number, late: number): void {
  const { colors } = scene.theme;
  const high = late < 0 ? 30 : 30 + 34 * Math.exp(-late * 5) * Math.abs(Math.cos(late * 18));
  for (let coil = 0; coil < 3; coil++) block(g, coil % 2 ? colors.mutedOnPanel : colors.onPanel, x - 24, -((coil + 1) * high) / 3, 48, high / 3 - 2);
  plate(g, scene, colors.bad, x - 40, -high - 18, 80, 20, 4);
}

/** The cart that takes the hero over the rails. */
function cart(g: Brush, scene: Scene, x: number, y: number): void {
  const { colors } = scene.theme;
  plate(g, scene, mix(colors.look, colors.panel, 0.4), x - 54, y - 56, 108, 44, 6);
  block(g, colors.panel, x - 62, y - 62, 124, 12);
  block(g, colors.look, x - 58, y - 59, 116, 6);
  for (const side of [-32, 32]) {
    block(g, colors.panel, x + side - 15, y - 22, 30, 24);
    block(g, colors.onPanel, x + side - 5 + Math.round(Math.sin(scene.t * 25) * 5), y - 14, 9, 9);
  }
}

/** The hero runs, jumps, and takes blows. Other agents are smaller heroes behind it. */
function hero(g: Brush, agent: AgentState, scene: Scene): void {
  const level = levelOf(scene);
  if (!level) return;
  const { theme, t, camera } = scene;
  const { colors } = theme;
  const main = agent.id === "main";
  const pixel = PIXEL * camera.zoom * (main ? 1 : 0.8) * agent.presence;
  const spot = level.agent(agent.id, t);
  const floor = agent.y - spot.y * camera.zoom;
  const own = level.when(spot.x);
  const warp = level.warps.find(({ down, up }) => own > down - 0.02 && own < up + 0.12);
  const sunk = warp ? Math.min(part(own, warp.down - 0.02, warp.down + 0.06), 1 - part(own, warp.up, warp.up + 0.08)) : 0;
  const over = holeAt(level, spot.x);
  const riding = over?.kind === "rails";
  const star = main && level.stars.some(({ from, to }) => t > from && t < to);
  const hurt = main ? level.hurts.findLast((at) => at <= t && t < at + 0.6) : undefined;
  const beaten = main && level.goal !== null && !level.goal.ok && t > level.goal.at + 0.4;
  if (!over && !sunk) block(g, fade(colors.panel, 0.35 * agent.presence), agent.x - pixel * 6, floor - 3, pixel * 12, 7);
  let pose = HERO;
  if (hurt !== undefined || beaten) pose = HURT;
  else if (spot.y < -8 && level.lift(own - 0.02) !== level.lift(own + 0.02)) pose = JUMP;
  else if (agent.moving && !riding) pose = RUN[Math.floor(spot.x / 42) & 3] as string[];
  if (star) {
    const rainbow = [colors.bad, colors.agent, colors.good, colors.look];
    for (let back = 7; back > 0; back--) {
      const past = scene.agentAt(agent.id, t - back * 0.035);
      sprite(g, theme, pose, past.x, past.y, pixel, { tint: fade(rainbow[(back + Math.floor(t * 14)) % 4] as string, 0.5 - back * 0.055) });
    }
  } else if (agent.moving && !sunk) {
    // A scarf that trails behind, in the color that the party panel has for a helper.
    const scarf = agent.color ?? colors.bad;
    for (let part = 0; part < 6; part++) block(g, part % 2 ? mix(scarf, "#000000", 0.2) : scarf, agent.x - pixel * (5 + part * 1.7), agent.y - pixel * 6.4 + Math.sin(t * 16 - part * 0.9) * pixel * 0.35 * part + clamp(agent.vy / 900, -1, 1) * -part * 3, pixel * 1.9, pixel * 1.3);
  }
  const bounce = pose === HERO && !riding ? Math.abs(Math.sin(t * 6)) * 4 : 0;
  g.save();
  if (warp && sunk > 0) {
    const mouth = floor - 108 * camera.zoom;
    g.beginPath();
    g.rect(0, 0, scene.frame.width, mouth);
    g.clip();
    if (sunk < 1) sprite(g, theme, HERO, agent.x, mouth + pixel * 16 * sunk, pixel);
  } else if (beaten) {
    g.translate(agent.x, agent.y - pixel * 6);
    g.rotate((-Math.PI / 2) * easeOut(part(t, (level.goal as { at: number }).at + 0.4, (level.goal as { at: number }).at + 0.7)));
    sprite(g, theme, pose, 0, pixel * 8, pixel);
  } else {
    const blink = hurt !== undefined && Math.floor(t * 18) % 2 === 0;
    sprite(g, theme, pose, agent.x, agent.y - bounce - (riding ? 22 : 0), pixel, { tint: blink ? colors.onPanel : star && Math.floor(t * 16) % 3 === 0 ? colors.agent : undefined });
  }
  g.restore();
  if (riding) cart(g, scene, agent.x, agent.y);
  if (star) for (let spark = 0; spark < 3; spark++) sprite(g, theme, STAR, agent.x + Math.cos(t * 7 + spark * 2.1) * 85, agent.y - 30 + Math.sin(t * 7 + spark * 2.1) * 55, 2.5);
}

/**
 * The arcade's world: the session as one run through a side scrolling level.
 *
 * Files are blocks that the hero hits as they are read, and that fly along
 * with it while they are edited. Every edit is a stretch with obstacles of its
 * own, a failing check lets a boss in, and a commit is a checkpoint.
 */
export const level: World = {
  layout: (all) => all.map(() => ({ x: 0, y: 0, w: BLOCK, h: BLOCK })),
  box: (place) => place,
  course: planCourse,
  board(frame: Frame, inset: number) {
    const { width, height, safe } = frame;
    if (width < height) {
      // Between the score and the file that flies above the road.
      const y = Math.max(safe.y + 124, inset);
      return { ...safeArea(frame), y, h: roadOf(frame) - 310 - y };
    }
    if (width > height) return { x: 880, y: 44, w: width - 880 - 48, h: 580 };
    const y = Math.max(146, inset);
    return { x: 36, y, w: width - 72, h: 586 - y };
  },
  // Beside the code there is room for it. Others have to share.
  crew: {
    room: (frame, count) => (frame.width > frame.height ? 0 : partyBox(frame, count).box.y + partyBox(frame, count).box.h + 12),
    draw: party,
  },
  zoom: { near: 1, far: 1 },
  backdrop,
  ground,
  files,
  agent: hero,
};
