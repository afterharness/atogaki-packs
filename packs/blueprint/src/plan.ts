import { clamp, crewStrip, fade, glow, mix, phaseShares, stripRoom, write, type AgentState, type Box, type Brush, type Crew, type FileInfo, type FileState, type Scene, type World } from "@atogaki/stage";

/** Room for a folder's name above its files. */
const HEAD = 24;

/** Distance between two written lines. */
const LINE = 8;

/** Weight of a file on the plan. Long files get more room, but not all of it. */
const weight = (file: FileInfo) => 4 + Math.sqrt(Math.max(file.before, file.after));

/**
 * Divides a box among items in proportion to their weights, by cutting it
 * across its longer side again and again.
 */
function divide<T>(items: { item: T; weight: number }[], box: Box, gap: number): { item: T; box: Box }[] {
  if (items.length <= 1) return items.map(({ item }) => ({ item, box }));
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let [at, sum] = [0, 0];
  do sum += (items[at++] as { weight: number }).weight;
  while (at < items.length - 1 && sum + (items[at] as { weight: number }).weight / 2 < total / 2);
  const share = sum / total;
  const wide = box.w > box.h * 1.15;
  const first = wide ? { ...box, w: (box.w - gap) * share } : { ...box, h: (box.h - gap) * share };
  const second = wide ? { ...box, x: box.x + first.w + gap, w: box.w - gap - first.w } : { ...box, y: box.y + first.h + gap, h: box.h - gap - first.h };
  return [...divide(items.slice(0, at), first, gap), ...divide(items.slice(at), second, gap)];
}

/** Folders are wings of the building and files are rooms in them. */
function layout(files: FileInfo[], sheet: Box): Box[] {
  const wings = [...Map.groupBy(files, (file) => file.group).values()]
    .map((members) => ({ item: members, weight: members.reduce((sum, file) => sum + weight(file), 6) }))
    .sort((a, b) => b.weight - a.weight);
  const places: Box[] = [];
  for (const { item, box } of divide(wings, sheet, 22)) {
    const inside = { ...box, y: box.y + HEAD, h: box.h - HEAD };
    const rooms = item.map((file) => ({ item: file, weight: weight(file) })).sort((a, b) => b.weight - a.weight);
    for (const { item: file, box: room } of divide(rooms, inside, 7)) places[file.index] = room;
  }
  return places;
}

const noise = (a: number, b: number) => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** The sheet, with a grid that moves with the camera. */
function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { scenery, camera } = scene;
  const paper = g.createLinearGradient(0, 0, 0, height);
  paper.addColorStop(0, scenery.sky);
  paper.addColorStop(1, scenery.horizon);
  g.fillStyle = paper;
  g.fillRect(0, 0, width, height);
  for (const [cell, strength] of [[25, 0.1], [125, 0.24]] as const) {
    const step = cell * camera.zoom;
    g.beginPath();
    for (let x = (((width / 2 - camera.x * camera.zoom) % step) + step) % step; x < width; x += step) {
      g.moveTo(x, 0);
      g.lineTo(x, height);
    }
    for (let y = (((height / 2 - camera.y * camera.zoom) % step) + step) % step; y < height; y += step) {
      g.moveTo(0, y);
      g.lineTo(width, y);
    }
    g.lineWidth = 1.5;
    g.strokeStyle = fade(scenery.line, strength);
    g.stroke();
  }
}

function wings(g: Brush, scene: Scene): void {
  const { scenery } = scene;
  for (const members of Map.groupBy(scene.files, (file) => file.group).values()) {
    const here = Math.max(...members.map((file) => file.born));
    if (here <= 0) continue;
    const x = Math.min(...members.map((file) => file.place.x)) - 5;
    const y = Math.min(...members.map((file) => file.place.y)) - HEAD;
    const w = Math.max(...members.map((file) => file.place.x + file.place.w)) - x + 5;
    const h = Math.max(...members.map((file) => file.place.y + file.place.h)) - y + 5;
    g.fillStyle = fade(scenery.ground, 0.55 * here);
    g.fillRect(x, y, w, h);
    g.lineWidth = 3;
    g.strokeStyle = fade(scenery.line, 0.9 * here);
    g.strokeRect(x, y, w, h);
    const parts = (members[0]?.dir ?? "").split("/").filter((name) => name !== "src");
    while (parts.length > 1 && parts.join("/").length * 9 > w - 12) parts.shift();
    const name = parts.join("/");
    if (name) write(g, scene, name, x + 7, y + HEAD / 2 + 1, { size: Math.min(15, (w - 14) / (name.length * 0.61)), color: scenery.line, alpha: here, weight: 800, scenery: true });
  }
}

/**
 * One room. Its contents are written lines, as in an editor seen from far
 * away: faint until the file is read, green where they are new. A created
 * file is a dashed outline until it is drawn.
 */
function room(g: Brush, scene: Scene, file: FileState): void {
  const { theme, scenery } = scene;
  const { x, y, w, h } = file.place;
  const known = Math.max(file.seen, file.born * (file.created ? 1 : 0));
  const ink = mix(mix(scenery.line, theme.colors.files[file.group % theme.colors.files.length] as string, 0.15 + 0.85 * known), theme.colors.bad, file.bad);
  if (file.born < 1) {
    g.setLineDash([5, 7]);
    g.lineWidth = 1.5;
    g.strokeStyle = fade(scenery.line, 0.4 * (1 - file.born));
    g.strokeRect(x, y, w, h);
    g.setLineDash([]);
    if (file.born <= 0) return;
  }
  g.fillStyle = file.bad > 0 ? fade(theme.colors.bad, 0.2 * file.bad) : fade(theme.colors.agent, 0.12 * file.heat);
  g.fillRect(x, y, w, h);
  // The outline is drawn as if by a pen when the room is new.
  g.setLineDash([2 * (w + h) * file.born, 9999]);
  g.lineWidth = 2 + 2 * file.heat;
  g.strokeStyle = fade(ink, 0.4 + 0.6 * known);
  g.strokeRect(x, y, w, h);
  g.setLineDash([]);
  const most = Math.max(file.before, file.after, 1);
  const fits = Math.max(1, Math.floor((h - 12) / LINE));
  const full = fits * clamp(0.3 + Math.sqrt(most) / 22);
  const count = (full * file.lines) / most;
  const fresh = (full * Math.max(0, file.lines - file.fresh)) / most;
  for (let row = 0; row < count; row++) {
    const depth = Math.floor(noise(file.index + 1, Math.floor(row / 2)) * 3.4) * 9;
    const long = (w - 18 - depth) * (0.25 + 0.7 * noise(file.index + 3, row + 1));
    if (noise(file.index + 5, row) < 0.12 || long <= 0) continue;
    const isNew = row >= fresh && file.fresh > 0.5;
    g.fillStyle = isNew ? theme.colors.good : fade(ink, 0.22 + 0.55 * known);
    g.fillRect(x + 9 + depth, y + 8 + row * LINE, long * Math.min(1, count - row), isNew ? 3.6 : 2.6);
  }
}

/** Distance between two marks on the hair lines, in pixels, and how many of them make a long one. */
const MARK = 24;
const LONG = 5;

/**
 * A drafting cursor: hair lines across the whole sheet, and a small compass.
 * The lines of the main one show what it is used for. They are dashed, like
 * those of a sketch, while the agent looks around, and solid while it draws.
 * When it checks what it has drawn, they are rulers.
 */
function cursor(g: Brush, agent: AgentState, scene: Scene): void {
  const { colors } = scene.theme;
  const { width, height } = scene.frame;
  const main = agent.id === "main";
  const color = main ? colors.agent : (agent.color ?? colors.look);
  const { explore, verify } = phaseShares(scene, { fade: 0.25 });
  const [sketched, measured] = main ? [explore, verify] : [0, 0];
  for (const [dash, strength] of [[[], 1 - sketched], [[16, 13], sketched]] as const) {
    if (strength <= 0) continue;
    g.beginPath();
    // From the middle outwards, so that the dashes move along with it.
    for (const end of [{ x: agent.x, y: 0 }, { x: agent.x, y: height }, { x: 0, y: agent.y }, { x: width, y: agent.y }]) {
      g.moveTo(agent.x, agent.y);
      g.lineTo(end.x, end.y);
    }
    g.setLineDash([...dash]);
    g.lineWidth = main ? 2 : 1.2;
    g.strokeStyle = fade(color, (main ? 0.55 : 0.3) * agent.presence * strength);
    g.stroke();
  }
  g.setLineDash([]);
  if (measured > 0) {
    g.beginPath();
    for (let nth = 2; nth * MARK < Math.max(width, height); nth++) {
      const long = (nth % LONG === 0 ? 17 : 8) * measured;
      for (const side of [-1, 1]) {
        g.moveTo(agent.x + side * nth * MARK, agent.y);
        g.lineTo(agent.x + side * nth * MARK, agent.y - long);
        g.moveTo(agent.x, agent.y + side * nth * MARK);
        g.lineTo(agent.x + long, agent.y + side * nth * MARK);
      }
    }
    g.lineWidth = 2;
    g.strokeStyle = fade(color, 0.85 * agent.presence * measured);
    g.stroke();
  }
  const size = (main ? 26 : 18) * agent.presence;
  glow(g, agent, size * 3.4, color, 0.7);
  g.lineWidth = 4;
  g.strokeStyle = color;
  g.beginPath();
  g.arc(agent.x, agent.y, size, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  for (let tick = 0; tick < 4; tick++) {
    const angle = scene.t * 2.4 + (tick * Math.PI) / 2;
    g.moveTo(agent.x + Math.cos(angle) * size * 0.55, agent.y + Math.sin(angle) * size * 0.55);
    g.lineTo(agent.x + Math.cos(angle) * size * 1.45, agent.y + Math.sin(angle) * size * 1.45);
  }
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.arc(agent.x, agent.y, size * 0.24, 0, Math.PI * 2);
  g.fill();
}

/** The schedule of a drawing, as tables list doors and windows: a ruled cell for every subagent. */
function schedule(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, ({ x, y, w, h }, { color }) => {
    g.fillStyle = fade(colors.panel, 0.94);
    g.fillRect(x, y, w, h);
    g.lineWidth = 2;
    g.strokeStyle = fade(scene.scenery.line, 0.9);
    g.strokeRect(x, y, w, h);
    g.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
      g.moveTo(cx + dx * 18, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + dy * 18);
    }
    g.lineWidth = 5;
    g.strokeStyle = color;
    g.stroke();
  });
}

/** The building's outline in each shape of the frame. */
const SHEETS: Record<Scene["frame"]["size"], Box> = {
  "16:9": { x: -860, y: -450, w: 1720, h: 900 },
  "1:1": { x: -480, y: -470, w: 960, h: 940 },
  "9:16": { x: -480, y: -600, w: 960, h: 1200 },
};

/**
 * The blueprint's world: the repo as the floor plan of one building. Rooms
 * keep their place, and what changes is how much is drawn in them.
 */
export const plan: World = {
  layout: (files, { frame }) => layout(files, SHEETS[frame.size]),
  box: (place) => place,
  zoom: { near: 2.3, far: 0.5 },
  travel: "fly",
  hover: -14,
  backdrop,
  ground: wings,
  files(g, scene) {
    for (const file of scene.files) room(g, scene, file);
  },
  agent: cursor,
  crew: { room: stripRoom, draw: schedule },
};
