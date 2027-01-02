import { clamp, crewStrip, easeInOut, easeOut, fade, mix, part, phaseShares, safeArea, safeBottom, stripRoom, write, type AgentState, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import { NORTH, TURN, curve, cut, line, piece, spot, type Dial } from "./dial.js";
import { PIN, depth, engraved, paint, pinLength, pinsFor } from "./kit.js";
import { CHANNEL, spread, type Note, type Plate } from "./plan.js";
import { Vault, boardTop } from "./vault.js";

/** The world draws around zero, in units that are pixels while the whole vault is in view. */
const DIAL: Dial = { x: 0, y: 0, zoom: 1 };

/** Marks on the scale: one full turn is the whole film. */
const TICKS = 120;

/** A dark room, a little lighter around the vault, with the vault's circles going on into it. */
function backdrop(g: Brush, scene: Scene): void {
  const { frame: { width, height }, scenery, camera, theme, mood } = scene;
  const at = { x: width / 2 - camera.x * camera.zoom, y: height / 2 - camera.y * camera.zoom };
  const far = Math.hypot(width, height) * 0.62;
  const room = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, far);
  const tint = mood < 0 ? theme.colors.bad : theme.colors.good;
  room.addColorStop(0, mix(scenery.horizon, tint, 0.07 * Math.abs(mood)));
  room.addColorStop(1, scenery.sky);
  g.fillStyle = room;
  g.fillRect(0, 0, width, height);
  const vault = scene.course;
  if (!(vault instanceof Vault)) return;
  const dial = { ...at, zoom: camera.zoom };
  const k = vault.risen(scene.t);
  for (let ring = 0; ring < 5; ring++) curve(g, dial, vault.floor.size + 120 + ring * 96, 0, TURN, 1, fade(scenery.line, (0.13 - ring * 0.02) * k));
}

/** Seconds that exploring has to last for a scan. */
const SCAN = 2;

/** While the agent looks for a way in, a beam goes around the vault, with an afterglow behind it like that of a radar. */
function scan(g: Brush, scene: Scene, { floor }: Vault): void {
  const strength = phaseShares(scene, { least: SCAN, fade: 0.5 }).explore;
  if (strength <= 0) return;
  const { look } = scene.theme.colors;
  const head = NORTH + scene.t * 1.7;
  const wide = 0.95;
  const [inner, outer] = [floor.core + 10, floor.size - 22];
  const glowing = g.createConicGradient(head - wide, 0, 0);
  glowing.addColorStop(0, fade(look, 0));
  glowing.addColorStop((wide * 0.5) / TURN, fade(look, 0.05 * strength));
  glowing.addColorStop(wide / TURN, fade(look, 0.2 * strength));
  glowing.addColorStop(1, fade(look, 0));
  g.beginPath();
  piece(g, DIAL, inner, outer, head - wide, head);
  g.fillStyle = glowing;
  g.fill();
  g.beginPath();
  cut(g, DIAL, head, inner, outer);
  g.lineWidth = 2;
  g.lineCap = "butt";
  g.strokeStyle = fade(look, 0.75 * strength);
  g.stroke();
}

/** What does not change with the files: the channel, the tracks of the rings, and the scale around it all. */
function ground(g: Brush, scene: Scene): void {
  const vault = scene.course;
  if (!(vault instanceof Vault)) return;
  const { floor } = vault;
  const { scenery, t } = scene;
  const colors = engraved(scene);
  const k = vault.risen(t);
  if (k <= 0) return;
  const [open, alarm] = [vault.open(t), vault.alarm(t)];
  const around = easeOut(part(k, 0, 0.7));
  const wake = part(k, 0.2, 0.7);
  const { size } = floor;

  g.beginPath();
  for (const r of floor.rings) {
    const edge = spread(CHANNEL + 5, r);
    g.moveTo(Math.cos(NORTH + edge) * r, Math.sin(NORTH + edge) * r);
    g.arc(0, 0, r, NORTH + edge, NORTH + TURN - edge);
  }
  g.lineWidth = 1;
  g.strokeStyle = fade(scenery.line, 0.2 * wake);
  g.stroke();

  scan(g, scene, vault);

  // The channel: a faint way that nobody can take, until it lights up.
  const [top, bottom] = [size - 20, floor.core + 10];
  if (open > 0) {
    const light = g.createLinearGradient(0, -top, 0, -bottom);
    light.addColorStop(0, fade(colors.good, 0.05 * open));
    light.addColorStop(1, fade(colors.good, 0.2 * open));
    g.fillStyle = light;
    g.fillRect(-CHANNEL, -top, CHANNEL * 2, top - bottom);
  }
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(side * CHANNEL, -top);
    g.lineTo(side * CHANNEL, -bottom);
  }
  g.lineWidth = 1 + 0.6 * open;
  g.strokeStyle = fade(mix(scenery.line, colors.good, open), (0.22 + 0.6 * open) * wake);
  g.stroke();

  // The scale is a clock: it shows how much of the film is over, and what happened when.
  const [past, ahead] = [new Path2D(), new Path2D()];
  for (let tick = 0; tick < TICKS * around; tick++) {
    const path = tick / TICKS <= scene.progress ? past : ahead;
    const [from, to] = tick % 10 === 0 ? [size - 16, size - 1] : [size - 12, size - 5];
    const a = NORTH + (tick / TICKS) * TURN;
    path.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    path.lineTo(Math.cos(a) * to, Math.sin(a) * to);
  }
  g.lineWidth = 1.6;
  g.strokeStyle = fade(scenery.line, 0.38);
  g.stroke(ahead);
  g.strokeStyle = fade(mix(colors.agent, colors.bad, alarm), 0.8);
  g.stroke(past);
  curve(g, DIAL, size, NORTH, NORTH + TURN * around, 1.2, fade(scenery.line, 0.55));
  curve(g, DIAL, size - 20, NORTH, NORTH + TURN * around, 1, fade(scenery.line, 0.25));
  for (const { at, kind } of vault.marks) {
    if (at > t) continue;
    const a = NORTH + (at / scene.duration) * TURN;
    const set = easeOut((t - at) / 0.3);
    const wide = 5 / size;
    g.beginPath();
    piece(g, DIAL, size - 17, size - 17 + 23 * set, a - wide, a + wide);
    if (kind === "commit") {
      g.lineWidth = 2;
      g.fillStyle = scenery.sky;
      g.fill();
      g.strokeStyle = colors.agent;
      g.stroke();
    } else {
      g.fillStyle = kind === "pass" ? colors.good : colors.bad;
      g.fill();
    }
  }
  const now = NORTH + scene.progress * TURN;
  const [tip, left, right] = [spot(DIAL, size + 3, now), spot(DIAL, size + 14, now - 0.013), spot(DIAL, size + 14, now + 0.013)];
  g.beginPath();
  g.moveTo(tip.x, tip.y);
  g.lineTo(left.x, left.y);
  g.lineTo(right.x, right.y);
  g.closePath();
  g.fillStyle = fade(colors.agent, wake);
  g.fill();
}

/**
 * The bars between the rings. Each has one gap with a jaw at both ends. They
 * open a little wherever an agent cuts through, and close behind it.
 */
function bars(g: Brush, scene: Scene, vault: Vault): void {
  const { scenery, t } = scene;
  const colors = engraved(scene);
  const [open, alarm] = [vault.open(t), vault.alarm(t)];
  const wake = part(vault.risen(t), 0.05, 0.4);
  const agents = scene.agents.filter(({ presence }) => presence > 0).map(({ id }) => vault.polar(id, t));
  for (const [index, r] of vault.floor.locks.entries()) {
    const { a, half } = vault.gap(index, t);
    const gaps = [{ from: a - half, to: a + half }];
    for (const agent of agents) {
      const near = 14 - Math.abs(agent.r - r);
      if (near > 0) gaps.push({ from: agent.a - near / r, to: agent.a + near / r });
    }
    // Counted from the main gap, so that all others come after it in order.
    const start = a + half;
    const rest = gaps.slice(1).map(({ from, to }) => {
      const at = (((from - start) % TURN) + TURN) % TURN;
      return { from: at, to: at + to - from };
    }).sort((x, y) => x.from - y.from);
    g.beginPath();
    let at = 0;
    const full = TURN - 2 * half;
    for (const gap of [...rest, { from: full, to: full }]) {
      const to = Math.min(gap.from, full);
      if (to > at) {
        g.moveTo(Math.cos(start + at) * r, Math.sin(start + at) * r);
        g.arc(0, 0, r, start + at, start + to);
      }
      at = Math.max(at, gap.to);
    }
    const color = mix(mix(mix(scenery.ground, scenery.line, 0.5), colors.good, 0.45 * open), colors.bad, 0.7 * alarm);
    // Those around the core are finer, so that they do not look like a target.
    g.lineWidth = index < vault.floor.rings.length ? 3.4 : 2;
    g.lineCap = "butt";
    g.strokeStyle = fade(color, wake);
    g.stroke();
    g.beginPath();
    for (const side of [-1, 1]) cut(g, DIAL, a + side * (half + 2.5 / r), r - 6, r + 6);
    g.lineWidth = 5;
    g.strokeStyle = fade(mix(mix(scenery.line, colors.good, open), colors.bad, alarm), wake);
    g.stroke();
  }
}

/** The core: segments that light up as the film goes on, and a slot that stands upright when the way to it is open. */
function core(g: Brush, scene: Scene, vault: Vault): void {
  const { scenery, t, light } = scene;
  const colors = engraved(scene);
  const k = part(vault.risen(t), 0.5, 1);
  if (k <= 0) return;
  const [open, alarm] = [vault.open(t), vault.alarm(t)];
  const lit = mix(mix(colors.agent, colors.good, open), colors.bad, alarm);
  const r = vault.floor.core;
  // A large core has more segments, and not longer ones.
  const count = r > 70 ? 24 : 12;
  for (let index = 0; index < count; index++) {
    const from = NORTH + ((index + 0.5) / count) * TURN;
    const on = clamp(light * count - index);
    g.beginPath();
    piece(g, DIAL, r - 7 + 3 * open, r + 3 * open, from + 2 / r, from + TURN / count - 2 / r);
    g.fillStyle = fade(mix(mix(scenery.ground, scenery.line, 0.3), lit, on), k);
    g.fill();
  }
  g.save();
  g.rotate((1 - open) * (Math.PI / 2));
  g.fillStyle = fade(mix(mix(scenery.line, lit, 0.35), lit, Math.max(open, alarm)), k);
  g.fillRect(-3.5 - r * 0.02, -r * 0.37, 7 + r * 0.04, r * 0.74);
  g.restore();
}

/**
 * One file: a plate with a row of pins. Nobody has been at it as long as it is
 * only an outline with its pins standing out. They drop into place when it is
 * seen, and jump out again while a failing check points at it. A longer file
 * has a thicker plate with more pins, and pins for new lines stay lit a while.
 */
function drawPlate(g: Brush, scene: Scene, vault: Vault, file: FileState, own: Plate): void {
  const { scenery, t } = scene;
  const colors = engraved(scene);
  const { thick, rings } = vault.floor;
  const turn = rings.length - 1 - own.ring;
  const here = (file.created ? file.born : 1) * easeOut(part(vault.risen(t), 0.3 + turn * 0.09, 0.62 + turn * 0.09));
  if (here <= 0) return;
  const known = Math.max(file.seen, file.created ? file.born : 0);
  const { r, a } = own;
  const half = own.half * here;
  const tall = depth(file.lines, thick);
  const [inner, outer] = [r - tall / 2, r + tall / 2];
  const base = mix(paint(scene, file), colors.bad, 0.9 * file.bad);
  g.beginPath();
  piece(g, DIAL, inner, outer, a - half, a + half);
  g.fillStyle = mix(scenery.sky, base, known * (0.42 + 0.2 * file.heat));
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = mix(mix(scenery.sky, scenery.line, 0.55), base, known);
  g.stroke();
  const long = 2 * own.half * r;
  const most = Math.floor(pinsFor(Math.max(own.most, file.lines), long));
  const count = pinsFor(file.lines, long);
  const old = pinsFor(file.lines - file.fresh, long);
  for (const fresh of [false, true]) {
    g.beginPath();
    for (let pin = 0; pin < most; pin++) {
      const there = clamp(count - pin) * here;
      const isNew = pin + 0.5 > old && file.fresh > 0.5;
      if (there <= 0 || isNew !== fresh) continue;
      const at = a + ((pin - (most - 1) / 2) * PIN) / r;
      const set = part(known, (pin / most) * 0.6, (pin / most) * 0.6 + 0.4) * (1 - 0.9 * file.bad);
      const high = pinLength(file, pin) * there;
      const low = Math.min(high, tall - 3);
      const top = outer + (4 + high) * (1 - set) + (fresh ? 3 * set : 0);
      cut(g, DIAL, at, top - (high + (low - high) * set), top);
    }
    g.lineWidth = 3;
    g.lineCap = "butt";
    g.strokeStyle = fresh ? mix(colors.good, colors.bad, file.bad) : mix(mix(scenery.sky, scenery.line, 0.52), mix(base, colors.onPanel, 0.3), Math.max(known, file.bad));
    g.stroke();
  }
  if (file.heat > 0.02) {
    const color = file.bad > 0.5 ? colors.bad : file.touch === "edit" ? colors.good : colors.look;
    curve(g, DIAL, inner - 4, a - half, a + half, 2.4, fade(color, file.heat));
  }
}

/** A name beside the vault, with the line that leads to its plate. */
function drawNote(g: Brush, scene: Scene, vault: Vault, note: Note, group: FileState[]): void {
  const { scenery, t } = scene;
  const colors = engraved(scene);
  const file = note.path === undefined ? undefined : scene.file(note.path);
  const seen = file ? (file.created ? file.born : file.seen) : 0.4 + 0.6 * Math.max(0, ...group.map((item) => item.seen));
  const end = note.bends.at(-1);
  if (!end) return;
  // Names make way for the code, where it comes over them.
  const wide = scene.frame.width > scene.frame.height;
  const under = scene.board && (wide ? note.side > 0 : (end.y - scene.camera.y) * scene.camera.zoom + scene.frame.height / 2 > scene.board.y - 40);
  // A name that is half out of the frame is no use to anybody.
  const edge = (end.x + note.side * (8 + note.text.length * note.size * 0.6) - scene.camera.x) * scene.camera.zoom * note.side;
  const inside = part(scene.frame.width / 2 - edge, 0, 24);
  const alpha = inside * seen * part(vault.risen(t), 0.75, 1) * (under ? 1 - vault.coding(t) : 1) * (1 - 0.85 * vault.hushed(t));
  if (alpha <= 0.01) return;
  const own = paint(scene, note);
  const heat = file?.heat ?? 0;
  const hot = file && file.bad > 0.3 ? colors.bad : file?.touch === "edit" ? colors.good : colors.look;
  const color = mix(mix(scenery.line, own, 0.5), hot, Math.max(heat, file?.bad ?? 0));
  if (file) line(g, DIAL, note.way, 0, 1, 1 + 0.6 * heat, fade(color, (0.38 + 0.5 * heat) * alpha));
  g.beginPath();
  if (file) {
    for (const [index, { x, y }] of note.bends.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    g.lineWidth = 1 + 0.6 * heat;
    g.strokeStyle = fade(color, (0.38 + 0.5 * heat) * alpha);
    g.stroke();
  }
  write(g, scene, note.text, end.x + note.side * 8, end.y + 1, {
    size: note.size, align: note.side > 0 ? "left" : "right", scenery: true, alpha,
    color: file ? mix(mix(scenery.line, colors.onPanel, 0.62), hot, Math.max(0.85 * heat, file.bad)) : mix(own, scenery.line, 0.25),
  });
}

/** What is left of a failure: a line from the rim to whoever caused it, until a check passes. */
function traces(g: Brush, scene: Scene, vault: Vault): void {
  const { bad } = engraved(scene);
  for (const { at, caught, until, way } of vault.traces) {
    if (scene.t < at || scene.t > until + 0.5) continue;
    const alpha = 1 - part(scene.t, until, until + 0.5);
    line(g, DIAL, way, 0, easeInOut(part(scene.t, at, caught)), 1.6, fade(bad, 0.6 * alpha));
  }
}

/** An agent: a pick that points at the plate it works on, or to where it is going, with a fine trail. */
function pick(g: Brush, agent: AgentState, scene: Scene): void {
  const colors = engraved(scene);
  const vault = scene.course;
  const main = agent.id === "main";
  const color = main ? colors.agent : (agent.color ?? colors.look);
  const zoom = clamp(scene.camera.zoom, 0.8, 1.4);
  const from = { x: scene.frame.width / 2 - scene.camera.x * scene.camera.zoom, y: scene.frame.height / 2 - scene.camera.y * scene.camera.zoom };
  g.lineCap = "butt";
  let last = scene.agentAt(agent.id, scene.t);
  for (let back = 1; back <= 44; back++) {
    const point = scene.agentAt(agent.id, scene.t - back * 0.014);
    const left = 1 - back / 45;
    if (Math.hypot(point.x - last.x, point.y - last.y) > 0.3) {
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.lineTo(point.x, point.y);
      g.lineWidth = (main ? 2.6 : 2) * zoom;
      g.strokeStyle = fade(color, 0.75 * left * agent.presence);
      g.stroke();
    }
    last = point;
  }
  // Where it goes counts as much as how fast, and at rest it points to the middle of the vault.
  const [before, after] = [scene.agentAt(agent.id, scene.t - 0.03), scene.agentAt(agent.id, scene.t + 0.03)];
  const [dx, dy] = [after.x - before.x, after.y - before.y];
  const busy = vault instanceof Vault ? vault.busy(agent.id, scene.t) : clamp(Math.hypot(dx, dy) / 14);
  const inward = Math.atan2(from.y - agent.y, from.x - agent.x);
  const fast = Math.hypot(dx, dy) || 1;
  const heading = Math.atan2(Math.sin(inward) * (1 - busy) + (dy / fast) * busy, Math.cos(inward) * (1 - busy) + (dx / fast) * busy);
  const long = (main ? 15 : 12) * zoom * agent.presence;
  g.save();
  g.translate(agent.x, agent.y);
  g.rotate(heading);
  g.beginPath();
  g.moveTo(long * 0.75, 0);
  g.lineTo(-long * 0.55, long * 0.42);
  g.lineTo(-long * 1.35, 0);
  g.lineTo(-long * 0.55, -long * 0.42);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.moveTo(long * 0.6, 0);
  g.lineTo(-long * 0.9, 0);
  g.lineWidth = 2 * zoom;
  g.strokeStyle = fade("#ffffff", 0.85 * agent.presence);
  g.stroke();
  g.restore();
}

/** The overview of a team: a flat plate for everyone, cut off at two corners. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, ({ x, y, w, h }: Box, { color, done }) => {
    const corner = 14;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w - corner, y);
    g.lineTo(x + w, y + corner);
    g.lineTo(x + w, y + h);
    g.lineTo(x + corner, y + h);
    g.lineTo(x, y + h - corner);
    g.closePath();
    g.fillStyle = fade(colors.panel, 0.95);
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = fade(color, 0.75 - 0.4 * done);
    g.stroke();
    g.fillStyle = fade(color, 1 - 0.4 * done);
    g.fillRect(x, y, w * 0.22, 4);
  });
}

/** The world of this pack: a vault, seen from straight above. */
export const world: World = {
  // The course has the places, as they follow from the rings.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 60, h: 24 })),
  box: (place) => place,
  course: (plan) => new Vault(plan),
  board: (frame, inset) => {
    const { width, height } = frame;
    const top = boardTop(frame, inset);
    const { x, w } = safeArea(frame, 54);
    if (width <= height) return { x, y: top, w, h: safeBottom(frame, 0) - 146 - top };
    const y = Math.max(110, inset + 14);
    return { x: width - 60 - 780, y, w: 780, h: height - y - 150 };
  },
  zoom: { near: 1.5, far: 0.5 },
  backdrop,
  ground,
  files(g, scene) {
    const vault = scene.course;
    if (!(vault instanceof Vault) || vault.risen(scene.t) <= 0) return;
    const groups = Map.groupBy(scene.files, (file) => file.group);
    for (const note of vault.floor.notes) drawNote(g, scene, vault, note, groups.get(note.group) ?? []);
    for (const { group, from, to } of vault.floor.sectors) {
      const seen = Math.max(0, ...(groups.get(group) ?? []).map((file) => Math.max(file.seen, file.created ? file.born : 0)));
      const edge = 5 / vault.floor.size;
      curve(g, DIAL, vault.floor.size - 26, from + edge, to - edge, 2.4, fade(paint(scene, { group }), (0.28 + 0.5 * seen) * part(vault.risen(scene.t), 0.6, 0.9)));
    }
    for (const file of scene.files) drawPlate(g, scene, vault, file, vault.floor.plates.get(file.path) as Plate);
    bars(g, scene, vault);
    traces(g, scene, vault);
    core(g, scene, vault);
  },
  agent: pick,
  crew: { room: stripRoom, draw: team },
};
