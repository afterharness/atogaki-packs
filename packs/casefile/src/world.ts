import { clamp, createRng, crewStrip, easeBack, easeOut, fade, mix, part, stripRoom, write, type AgentState, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import { Case, FILED, sheetBox } from "./case.js";
import { back, face, folderColor, fromPin, stack } from "./cards.js";
import { kindOf, PIN } from "./layout.js";
import { cord, grease, loop, loose, noise, outline, pin, sheet, slack, tape, tonesOf, type Tones } from "./material.js";

/** The wall that the board hangs on. Little of it is ever seen. */
function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  g.fillStyle = mix(scene.scenery.sky, scene.scenery.ground, 0.22);
  g.fillRect(0, 0, width, height);
}

/** Cork: a few tones of crumbs, each drawn in one go, and some large, faint spots. */
function cork(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const { scenery, camera } = scene;
  const rng = createRng(41);
  g.fillStyle = scenery.ground;
  g.fillRect(x, y, w, h);
  for (let spot = 0; spot < 9; spot++) {
    const at = { x: x + rng() * w, y: y + rng() * h };
    const far = (0.16 + 0.2 * rng()) * w;
    const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, far);
    const color = spot % 2 ? scenery.line : mix(scenery.ground, "#ffffff", 0.4);
    light.addColorStop(0, fade(color, 0.15));
    light.addColorStop(1, fade(color, 0));
    g.fillStyle = light;
    g.fillRect(at.x - far, at.y - far, far * 2, far * 2);
  }
  // As many crumbs for every board, so a large one costs no more than a small one.
  const unit = Math.sqrt((w * h) / 2_000_000);
  const near = clamp(camera.zoom * unit, 0.7, 2);
  g.lineCap = "round";
  for (const [count, size, color, alpha] of [[170, 17, mix(scenery.ground, "#ffffff", 0.4), 0.07], [210, 13, scenery.line, 0.09], [240, 5.5, scenery.line, 0.3], [260, 3.4, scenery.line, 0.42], [230, 4.4, mix(scenery.ground, "#ffffff", 0.34), 0.34], [150, 2.6, mix(scenery.line, "#000000", 0.4), 0.5]] as const) {
    g.beginPath();
    for (let index = 0; index < count; index++) {
      const at = { x: x + rng() * w, y: y + rng() * h };
      const turn = rng() * Math.PI;
      const long = (1 + rng() * 5) * unit;
      g.moveTo(at.x, at.y);
      g.lineTo(at.x + Math.cos(turn) * long, at.y + Math.sin(turn) * long * 0.7);
    }
    g.lineWidth = (size * unit) / Math.sqrt(near);
    g.strokeStyle = fade(color, alpha);
    g.stroke();
  }
}

/** The wooden frame around the cork, with a bevel that catches the light from above. */
function frame(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const { scenery } = scene;
  const wood = mix(scenery.line, scenery.ground, 0.25);
  const t = 30;
  const bar = (color: string, ...points: [number, number][]) => {
    g.beginPath();
    for (const [index, [px, py]] of points.entries()) index === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  const [x1, y1] = [x + w, y + h];
  // The cork lies deeper than the frame, so the frame throws a shadow on it.
  for (const deep of [5, 11, 18]) {
    g.fillStyle = fade("#000000", 0.13);
    g.fillRect(x, y, w, deep);
    g.fillRect(x, y, deep * 0.6, h);
  }
  bar(mix(wood, "#ffffff", 0.1), [x - t, y - t], [x1 + t, y - t], [x1, y], [x, y]);
  bar(mix(wood, "#000000", 0.18), [x - t, y - t], [x, y], [x, y1], [x - t, y1 + t]);
  bar(mix(wood, "#000000", 0.08), [x1 + t, y - t], [x1 + t, y1 + t], [x1, y1], [x1, y]);
  bar(mix(wood, "#ffffff", 0.04), [x - t, y1 + t], [x, y1], [x1, y1], [x1 + t, y1 + t]);
  g.beginPath();
  for (const off of [t * 0.3, t * 0.62]) g.rect(x - off, y - off, w + off * 2, h + off * 2);
  g.lineWidth = 1.2;
  g.strokeStyle = fade("#000000", 0.2);
  g.stroke();
}

/** The cork in its frame, and the names of the folders on strips of tape. */
function ground(g: Brush, scene: Scene): void {
  const { course } = scene;
  if (!(course instanceof Case)) return;
  const { board, tapes } = course.layout;
  const tones = tonesOf(scene);
  cork(g, scene, board);
  frame(g, scene, board);
  for (const { x, y, w, h, name, group, tilt } of tapes) {
    const at = { x: x + w / 2, y: y + h / 2 };
    const color = mix(folderColor(scene, group), scene.scenery.ground, 0.12);
    tape(g, { x: at.x + 1.5, y: at.y + 3 }, w, h, tilt, tones.dark, 0.3);
    tape(g, at, w, h, tilt, color, 0.94);
    g.save();
    g.translate(at.x, at.y);
    g.rotate(tilt);
    write(g, scene, name, 0, 2, { size: 18, align: "center", color: mix(tones.ink, color, 0.06), font: scene.theme.fonts.display, scenery: true });
    g.restore();
  }
}

/** One file as a sheet on its pin. It is turned over when somebody looks at it, and hangs askew while a check points at it. */
function hung(g: Brush, scene: Scene, course: Case, file: FileState, tones: Tones): void {
  if (file.born <= 0) return;
  const spot = course.spot(file.path);
  const { lampX, lampY } = { lampX: course.lamp(scene.t).x, lampY: course.lamp(scene.t).y };
  const at = { x: file.box.x + file.box.w / 2, y: file.box.y + PIN };
  const seen = file.created ? 1 : file.seen;
  const flip = Math.cos(Math.PI * seen);
  const drop = 1 - file.born;
  const raise = 0.9 * Math.sin(Math.PI * seen) + (file.touch === "read" ? 0.6 : 0.35) * file.heat + 5 * drop;
  // Shadows fall away from the lamp, and get longer as a sheet comes off the board.
  const [dx, dy] = [clamp((at.x - lampX) * 0.012, -4, 4), 4 + clamp((at.y - lampY) * 0.008, -2, 3)];
  const side = noise(file.index, 9) > 0.5 ? 1 : -1;
  const turn = spot.tilt * (1 - 0.5 * file.heat) + side * 0.1 * file.bad + side * 0.16 * drop;
  const size = 1 + 0.035 * file.heat + 0.5 * drop;
  g.save();
  g.globalAlpha *= clamp(file.born * 2.5);
  g.translate(at.x, at.y);
  g.rotate(turn);
  g.scale(size * Math.max(0.03, Math.abs(flip)), size);
  fromPin(g, file.box.w);
  for (const [far, strength] of [[0.5, 0.2], [1.15, 0.13], [2, 0.08]] as const) {
    g.save();
    g.translate(dx * far * (1 + raise), dy * far * (1 + raise));
    outline(g, file.box.w, file.box.h, file.index, 1.2);
    g.fillStyle = fade(tones.dark, strength * (1 - 0.4 * clamp(raise / 5)));
    g.fill();
    g.restore();
  }
  if (spot.pile < 0) stack(g, file, spot, tones);
  if (flip > 0) back(g, scene, file, spot, tones);
  else face(g, scene, file, spot, tones);
  g.restore();
  if (spot.pinned || file.seen > 0) pin(g, at, 5.4 * Math.max(0, easeBack(part(file.born, 0.55, 1))), mix(folderColor(scene, file.group), scene.scenery.ground, 0.1), tones.dark);
}

/** The prompt, where it was pinned after it had been read. Every further one is another sheet on top of it. */
function brief(g: Brush, scene: Scene, course: Case, tones: Tones): void {
  const { note } = course.layout;
  const count = course.asked.filter((at, index) => scene.t >= at + (index === 0 ? course.opening * FILED : 0.5)).length;
  if (course.asked.length > 0 && count === 0) return;
  for (let index = Math.max(1, count); index > 0; index--) {
    g.save();
    g.translate(note.x + note.w / 2, note.y + PIN);
    g.rotate(note.tilt + (index - 1) * 0.05);
    fromPin(g, note.w);
    sheet(g, scene, { x: 0, y: 0, w: note.w, h: note.h }, { key: 400 + index, color: mix(tones.paper, tones.ink, 0.07 * (index - 1)), lift: 6, rough: 1.2 });
    if (index === 1) strips(g, tones, note);
    g.restore();
  }
  pin(g, { x: note.x + note.w / 2, y: note.y + PIN }, 6.5, mix(scene.theme.colors.agent, tones.ink, 0.2), tones.dark);
}

/** The strips of type on the pinned prompt. Too small to be read there, so they are only strokes. */
function strips(g: Brush, tones: Tones, { w, h }: Box): void {
  for (let row = 0; row < 4; row++) {
    const wide = (w - 36) * (row === 3 ? 0.55 : 0.84 + 0.16 * noise(5, row));
    const y = 27 + row * ((h - 38) / 4);
    g.fillStyle = mix(tones.paper, "#ffffff", 0.45);
    g.fillRect(18, y, wide, 17);
    g.beginPath();
    for (let x = 24, word = 0; x < wide + 8; word++) {
      const long = Math.min(wide + 10 - x, 12 + 26 * noise(row + 20, word));
      g.moveTo(x, y + 9);
      g.lineTo(x + long, y + 9);
      x += long + 7;
    }
    g.lineWidth = 4.4;
    g.lineCap = "butt";
    g.strokeStyle = fade(tones.ink, 0.66);
    g.stroke();
  }
}

/** All string on the board: what was fixed, and what an agent is just carrying over to the next pin. */
function strings(g: Brush, scene: Scene, course: Case, tones: Tones): void {
  const { t } = scene;
  const colorOf = (agent: string) => scene.agents.find(({ id }) => id === agent)?.color ?? scene.theme.colors.agent;
  for (const thread of course.threads) {
    if (thread.end > t) continue;
    const strength = course.strength(thread, t);
    if (strength <= 0) continue;
    const since = t - thread.end;
    // It is let go when the pin is in, and swings until it hangs still.
    const swing = 1 - 0.8 * Math.exp(-3.4 * since) * Math.cos(8 * since);
    const bad = Math.max(...thread.ends.map((path) => scene.file(path)?.bad ?? 0));
    const color = mix(mix(colorOf(thread.agent), scene.scenery.ground, 0.45 * (1 - strength)), tones.dark, 0.25 * bad);
    const width = thread.agent === "main" ? 3.2 : 2.5;
    const broken = course.breaks.find((item) => item.thread === thread && t >= item.at);
    if (broken && t < broken.mended) loose(g, thread.from, thread.to, t - broken.at, width, color, tones.dark, strength);
    else {
      // One that was tied again is tight for the rest of the film.
      const tight = broken ? 0.12 + 0.5 * Math.exp(-4 * (t - broken.mended)) * Math.sin(26 * (t - broken.mended)) : 1;
      cord(g, thread.from, thread.to, slack(thread.from, thread.to) * swing * tight, width, color, tones.dark, strength);
    }
  }
  for (const agent of scene.agents) {
    const trip = course.trip(agent.id, t);
    if (!trip || t >= trip.end || agent.presence <= 0) continue;
    const here = course.agent(agent.id, t);
    cord(g, trip.from, { x: here.x, y: here.y - 12 * course.lift(agent.id, t) }, slack(trip.from, here) * 0.25, agent.id === "main" ? 3.2 : 2.5, colorOf(agent.id), tones.dark);
  }
}

/** What the lamp does to the whole picture: its pool keeps the colors, and everything else sinks into the dark. */
function lamplight(g: Brush, scene: Scene, course: Case): void {
  const { scenery, camera, frame: { width, height }, light, mood, theme } = scene;
  const trouble = Math.max(clamp(-mood), ...scene.files.map((file) => file.bad));
  const { x, y, reach, power } = course.lamp(scene.t);
  const far = reach * (1 + 0.5 * light);
  const view = { x: camera.x - width / 2 / camera.zoom, y: camera.y - height / 2 / camera.zoom, w: width / camera.zoom, h: height / camera.zoom };
  // Trouble takes the warmth out of the light.
  const cold = mix(scenery.sky, mix(theme.colors.look, scenery.sky, 0.55), 0.7 * trouble);
  const tone = (strength: number) => mix(mix(cold, "#000000", 0.25 * (1 - light)), "#ffffff", clamp(strength));
  const rim = (0.19 + 0.47 * light) * (1 - 0.35 * trouble) * (0.45 + 0.55 * power);
  const core = (1 - 0.2 * trouble) * (0.25 + 0.75 * power);
  const shade = g.createRadialGradient(x, y, 0, x, y, far);
  shade.addColorStop(0, tone(core));
  shade.addColorStop(0.3, tone(rim + (core - rim) * 0.86));
  shade.addColorStop(0.62, tone(rim + (core - rim) * 0.36));
  shade.addColorStop(1, tone(rim));
  g.save();
  g.globalCompositeOperation = "multiply";
  g.fillStyle = shade;
  g.fillRect(view.x, view.y, view.w, view.h);
  g.globalCompositeOperation = "lighter";
  const warm = g.createRadialGradient(x, y, 0, x, y, far * 0.8);
  const strength = (0.2 - 0.1 * light) * power * (1 - 0.8 * trouble);
  warm.addColorStop(0, fade(scenery.horizon, strength));
  warm.addColorStop(0.5, fade(scenery.horizon, strength * 0.45));
  warm.addColorStop(1, fade(scenery.horizon, 0));
  g.fillStyle = warm;
  g.fillRect(view.x, view.y, view.w, view.h);
  g.restore();
}

/** Everything that hangs on the board, under the light of the lamp. Red pencil goes over it, so that it is seen in the dark too. */
function files(g: Brush, scene: Scene): void {
  const { course } = scene;
  if (!(course instanceof Case)) return;
  const tones = tonesOf(scene);
  brief(g, scene, course, tones);
  const order = [...scene.files].sort((a, b) => a.heat - b.heat || course.spot(a.path).pile - course.spot(b.path).pile || a.index - b.index);
  for (const file of order) hung(g, scene, course, file, tones);
  strings(g, scene, course, tones);
  lamplight(g, scene, course);
  for (const file of scene.files) {
    // It is drawn in one go, and wiped off when the check passes.
    if (file.bad > 0.01) grease(g, loop(file.box, file.index), 5.5, scene.theme.colors.bad, easeOut(file.bad), clamp(file.bad * 1.6));
  }
}

/** An agent is a large pin that carries its string from sheet to sheet. */
function carrier(g: Brush, agent: AgentState, scene: Scene): void {
  const { course } = scene;
  const main = agent.id === "main";
  const size = (main ? 11 : 8.5) * clamp(scene.camera.zoom, 0.8, 1.5) * agent.presence;
  const lift = course instanceof Case ? course.lift(agent.id, scene.t) : agent.moving ? 1 : 0;
  pin(g, agent, size, agent.color ?? scene.theme.colors.agent, tonesOf(scene).dark, lift);
}

/** The overview of a team: a name card for everybody, pinned in the color of their string. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const tones = tonesOf(scene);
  crewStrip(g, scene, crew, (box: Box, { color, done, index }) => {
    sheet(g, scene, box, { key: 300 + index, lift: 7, rough: 1.4, color: mix(scene.theme.colors.panel, tones.back, 0.25 * done) });
    g.fillStyle = color;
    g.fillRect(box.x + 2, box.y + 2, 6, box.h - 4);
    pin(g, { x: box.x + box.w / 2, y: box.y + 3 }, 7, color, tones.dark);
  });
}

/**
 * The world of this pack: a corkboard at night, with a lamp over it. Sheets
 * are turned over as they are read, grow as they are written, and red string
 * leads from one to the next, so that the board becomes a picture of the case.
 */
export const world: World = {
  // The course has the places, as it plans the board as a whole.
  layout: (all) => all.map(() => ({ x: 0, y: 0, w: 150, h: 180 })),
  box: (place, lines, file) => sheetBox(place, lines, kindOf(file.path)),
  course: (plan) => new Case(plan),
  zoom: { near: 2, far: 0.2 },
  backdrop,
  ground,
  files,
  agent: carrier,
  crew: { room: stripRoom, draw: team },
};
