import { clamp, createRng, crewStrip, easeOut, fade, glow, mix, part, rounded, shortName, stripRoom, typeOnly, write, type AgentState, type Box, type Brush, type Crew, type FileState, type Point, type Scene, type World } from "@atogaki/stage";
import { pop } from "./kit.js";
import { along, Network, radius, type Link } from "./network.js";
import { dot, shape } from "./wires.js";

/** Corners of the nodes, folder by folder, so that color is not all that tells folders apart. */
const CORNERS = [0, 6, 4, 8, 3, 5];

/** Lines of a file that one symbol stands for, and the most symbols that a node has. */
const SYMBOL = 22;
const MOST = 14;

const GOLDEN = 2.39996;

const paint = ({ theme }: Scene, file: FileState) => theme.colors.files[file.group % theme.colors.files.length] as string;

/** Where a node is right now, in world units: new ones come out of the node they hang on. */
function spot(scene: Scene, network: Network, path: string): Point & { grown: number } {
  const node = network.nodes.get(path);
  const file = scene.file(path);
  if (!node || !file) return { x: 0, y: 0, grown: 0 };
  const grown = node.born > 0 ? file.born : network.risen(path, scene.t);
  const parent = node.parent ? network.nodes.get(node.parent) : undefined;
  const k = easeOut(grown);
  return parent ? { x: parent.x + (node.x - parent.x) * k, y: parent.y + (node.y - parent.y) * k, grown } : { x: node.x, y: node.y, grown };
}

/** Black space with dust in it, which moves less than the network and so lies far behind it. */
function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { scenery, camera, light, theme, mood } = scene;
  const sky = g.createRadialGradient(width / 2, height * 0.46, 0, width / 2, height * 0.46, Math.hypot(width, height) * 0.6);
  sky.addColorStop(0, scenery.horizon);
  sky.addColorStop(1, scenery.sky);
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);
  const rng = createRng(77);
  for (let index = 0; index < 130; index++) {
    const deep = 0.12 + 0.4 * rng();
    const [x, y, size, phase] = [rng() * width * 1.2, rng() * height * 1.2, 1 + deep * 4, rng() * 6];
    const wrap = (value: number, most: number) => ((value % most) + most) % most;
    g.fillStyle = fade(scenery.line, (0.16 + 0.3 * deep) * (0.75 + 0.25 * Math.sin(scene.t * 1.5 + phase)));
    g.fillRect(wrap(x - camera.x * deep, width * 1.2) - width * 0.1, wrap(y - camera.y * deep, height * 1.2) - height * 0.1, size, size);
  }
  glow(g, { x: width / 2, y: height / 2 }, height * 0.9, mood < 0 ? theme.colors.bad : mood > 0 ? theme.colors.good : scenery.line, 0.1 * light + 0.3 * Math.abs(mood));
}

/** The territory of each folder: one broad, soft stroke along its links. */
function ground(g: Brush, scene: Scene): void {
  const network = scene.course;
  if (!(network instanceof Network)) return;
  const { scenery, theme } = scene;
  for (const members of Map.groupBy(scene.files, (file) => file.group).values()) {
    const first = members[0] as FileState;
    const spots = members.map((file) => ({ file, ...spot(scene, network, file.path) })).filter(({ grown }) => grown > 0);
    if (spots.length === 0) continue;
    const here = Math.max(...spots.map(({ grown }) => grown));
    const inside = new Set(members.map(({ path }) => path));
    for (const [wide, strength] of [[128, 0.05], [84, 0.07]] as const) {
      g.beginPath();
      for (const { x, y } of spots) {
        g.moveTo(x, y);
        g.lineTo(x + 0.01, y);
      }
      for (const { a, b } of network.links) {
        if (!inside.has(a) || !inside.has(b)) continue;
        const [from, to] = [spot(scene, network, a), spot(scene, network, b)];
        if (from.grown <= 0 || to.grown <= 0) continue;
        g.moveTo(from.x, from.y);
        g.lineTo(to.x, to.y);
      }
      g.lineWidth = wide;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = fade(paint(scene, first), strength * here * (0.7 + 0.6 * scene.light));
      g.stroke();
    }
    const parts = first.dir.split("/").filter((name) => name !== "src");
    while (parts.length > 2) parts.shift();
    const top = spots.reduce((best, item) => (item.y - radius(item.file.lines) < best.y - radius(best.file.lines) ? item : best));
    const name = parts.join("/");
    if (name) write(g, scene, name, top.x, top.y - radius(top.file.lines) - 40, { size: 17, weight: 800, align: "center", color: mix(scenery.line, theme.colors.files[first.group % theme.colors.files.length] as string, 0.5), alpha: 0.85 * here, scenery: true });
  }
}

/** One link. It is a hairline until somebody has been at both ends, and stays lit where agents went. */
function connection(g: Brush, scene: Scene, network: Network, link: Link): void {
  const [from, to] = [spot(scene, network, link.a), spot(scene, network, link.b)];
  const [a, b] = [scene.file(link.a), scene.file(link.b)];
  const reach = Math.min(from.grown, to.grown) > 0 ? network.reach(link, scene.t) : 0;
  if (reach <= 0 || !a || !b) return;
  const { colors } = scene.theme;
  const known = Math.min(a.seen, b.seen);
  const bad = Math.max(a.bad, b.bad);
  const used = link.uses.reduce((most, { start, end }) => (scene.t < start ? most : Math.max(most, scene.t < end ? 1 : 0.32 + 0.68 * Math.exp(-(scene.t - end) / 1.1))), 0);
  const stroke = (start: number, end: number, width: number, color: string) => {
    g.beginPath();
    for (let step = 0; step <= 14; step++) {
      const point = along(from, to, link.bend, start + ((end - start) * step) / 14);
      step === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
    }
    g.lineWidth = width;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = color;
    g.stroke();
  };
  const own = { folder: scene.scenery.line, walk: colors.agent, change: colors.good, import: colors.look }[link.kind];
  const color = mix(mix(scene.scenery.line, own, 0.75), colors.bad, bad * 0.85);
  if (link.kind === "import") g.setLineDash([9, 7]);
  stroke(0, reach, 1.6 + 1.1 * known + 1.2 * bad, fade(color, 0.3 + 0.35 * known + 0.3 * bad));
  g.setLineDash([]);
  const growing = network.waking(link.b, scene.t);
  if (growing > 0) stroke(0, reach, 1.6 + 3 * growing, fade(colors.agent, 0.8 * growing));
  if (used > 0) {
    stroke(0, reach, 9 * used, fade(colors.agent, 0.16 * used));
    stroke(0, reach, 1.6 + 2.4 * used, fade(mix(colors.agent, colors.bad, bad), 0.75 * used));
  }
  // What is known keeps talking to each other.
  if (known > 0.9 && reach >= 1 && bad < 0.5) {
    const phase = ((Math.imul(Math.round(from.x * 7 + to.y * 3), 2654435761) >>> 0) % 1000) / 1000;
    const k = (scene.t * 0.32 + phase) % 1;
    dot(g, along(from, to, link.bend, phase > 0.5 ? k : 1 - k), 2.6, fade(mix(color, "#ffffff", 0.5), 0.8 * Math.sin(k * Math.PI)));
  }
}

/**
 * One file. Around its node are the symbols in it, one for every few lines, so
 * an edit makes it put out new ones. A file that nobody has opened is only an
 * outline.
 */
function node(g: Brush, scene: Scene, network: Network, file: FileState): void {
  const { x, y, grown } = spot(scene, network, file.path);
  if (grown <= 0) return;
  const { theme, scenery, t } = scene;
  const { colors } = theme;
  const at = { x, y };
  const known = Math.max(file.seen, file.created ? grown : 0);
  const r = radius(file.lines) * pop(grown);
  const own = mix(paint(scene, file), colors.bad, 0.85 * file.bad);
  const corners = CORNERS[file.group % CORNERS.length] as number;
  const hot = file.touch === "edit" ? colors.good : colors.look;
  // A node that comes out glows, and so does the shoot it comes out on.
  const fresh = grown < 1 ? 1 - 0.4 * grown : network.waking(file.path, t);
  // In a crowd the lights add up, so each gives less.
  if (fresh > 0) glow(g, at, r * 2.6 + 14, file.created ? colors.good : colors.agent, fresh * (file.created ? 1 : clamp(4 / Math.sqrt(scene.files.length), 0.35, 0.85)));
  if (file.heat > 0.02) glow(g, at, r * 3.2, hot, 0.75 * file.heat);
  if (file.bad > 0.02) glow(g, at, r * 3, colors.bad, file.bad * (0.6 + 0.25 * Math.sin(t * 9)));

  const count = Math.min(MOST, file.lines / SYMBOL);
  const old = Math.min(MOST, Math.max(0, file.lines - file.fresh) / SYMBOL);
  for (let index = 0; index < count; index++) {
    const size = clamp(count - index);
    const isNew = file.fresh > 0.5 && index + 1 > old;
    const angle = file.index * 1.7 + index * GOLDEN + t * 0.12 * (file.index % 2 ? 1 : -1);
    const far = r + (6 + (index % 3) * 4) * size;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const tone = isNew ? colors.good : mix(scenery.line, own, 0.25 + 0.75 * known);
    g.beginPath();
    g.moveTo(x + cos * r * 0.9, y + sin * r * 0.9);
    g.lineTo(x + cos * far, y + sin * far);
    g.lineWidth = 1.3;
    g.strokeStyle = fade(tone, (0.3 + 0.5 * known) * grown);
    g.stroke();
    dot(g, { x: x + cos * far, y: y + sin * far }, (isNew ? 3.8 : 2.7) * size, fade(tone, (0.35 + 0.65 * known) * grown));
  }

  g.beginPath();
  shape(g, at, r, corners);
  g.fillStyle = scenery.sky;
  g.fill();
  g.fillStyle = fade(own, 0.08 + 0.34 * known + 0.2 * file.heat);
  g.fill();
  g.lineJoin = "round";
  g.lineWidth = 2 + 1.6 * known + 1.5 * file.heat;
  g.strokeStyle = mix(mix(scenery.line, scenery.sky, 0.25), mix(own, "#ffffff", 0.3 * file.heat), Math.max(0.2 + 0.8 * known, fresh));
  g.stroke();
  // The core fills up as the file gets known.
  g.beginPath();
  shape(g, at, Math.max(3, r * 0.46 * known), corners);
  g.fillStyle = known > 0.05 ? mix(own, "#ffffff", 0.15 + 0.5 * file.heat) : fade(scenery.line, 0.6);
  g.fill();
  if (file.bad > 0.05) {
    const arm = r * 0.36 * file.bad;
    g.beginPath();
    g.moveTo(x - arm, y - arm);
    g.lineTo(x + arm, y + arm);
    g.moveTo(x + arm, y - arm);
    g.lineTo(x - arm, y + arm);
    g.lineWidth = 5;
    g.lineCap = "round";
    g.strokeStyle = scenery.sky;
    g.stroke();
  }
  const name = typeOnly(shortName(file.path));
  write(g, scene, name, x, y + r + 25, { size: 13, align: "center", color: mix(scenery.line, colors.onPanel, known * 0.8), alpha: (0.35 + 0.6 * known) * part(grown, 0.6, 1), scenery: true });
}

/** An agent: a spark that leaves light behind on its way. */
function spark(g: Brush, agent: AgentState, scene: Scene): void {
  const { colors } = scene.theme;
  const main = agent.id === "main";
  const color = main ? colors.agent : (agent.color ?? colors.look);
  const size = (main ? 11 : 8) * agent.presence * clamp(scene.camera.zoom, 0.8, 1.5);
  let last: Point = agent;
  g.lineCap = "round";
  for (let back = 1; back <= 16; back++) {
    const point = scene.agentAt(agent.id, scene.t - back * 0.018);
    g.beginPath();
    g.moveTo(last.x, last.y);
    g.lineTo(point.x, point.y);
    g.lineWidth = size * 0.85 * (1 - back / 17);
    g.strokeStyle = fade(color, 0.6 * (1 - back / 17) * agent.presence);
    g.stroke();
    last = point;
  }
  glow(g, agent, size * 6.5, color, 0.95);
  g.beginPath();
  shape(g, agent, size * 1.1, 0);
  g.fillStyle = color;
  g.fill();
  dot(g, agent, size * 0.55, "#ffffff");
}

/** The overview of a team: a node for everyone, on one line. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, (box: Box, { color, done }) => {
    g.fillStyle = fade(colors.panel, 0.94);
    rounded(g, box, box.h / 2.6);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = fade(color, 0.9 - 0.45 * done);
    g.stroke();
    if (box.x + box.w < scene.frame.width - 60) {
      g.beginPath();
      g.moveTo(box.x + box.w, box.y + box.h / 2);
      g.lineTo(box.x + box.w + 12, box.y + box.h / 2);
      g.stroke();
    }
  });
}

/**
 * The world of this pack: the repo as a network that nobody has seen before.
 * Its shape comes from the seed of the film. It opens like a plant, lights up
 * where agents go, and grows where they build.
 */
export const world: World = {
  // The course has the places, as only it knows in which order files appear.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 60, h: 60 })),
  box({ x, y, w, h }, lines) {
    const r = Math.min(w / 2, radius(lines));
    return { x: x + w / 2 - r, y: y + h / 2 - r, w: r * 2, h: r * 2 };
  },
  course: (plan) => new Network(plan),
  zoom: { near: 2, far: 0.3 },
  backdrop,
  ground,
  files(g, scene) {
    const network = scene.course;
    if (!(network instanceof Network)) return;
    for (const link of network.links) connection(g, scene, network, link);
    for (const file of [...scene.files].sort((a, b) => a.heat - b.heat)) node(g, scene, network, file);
  },
  agent: spark,
  crew: { room: stripRoom, draw: team },
};
