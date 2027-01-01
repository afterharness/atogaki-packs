import { clamp, createRng, easeInOut, part, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point, type Rng } from "@atogaki/stage";

/** Room between the rim of a node and the agent that circles it. */
export const RIM = 12;

/** Radius of a node. Grows ever slower, so that long files stay in the picture. */
export const radius = (lines: number) => 9 + Math.min(17, 0.85 * Math.sqrt(Math.max(0, lines)));

/** Seconds that a node takes to come out of its parent. */
const SPROUT = 0.45;

/** Share of the opening prompt after which it has been read, and makes way for the network. */
export const ASKED = 0.7;

/** How far apart the camera's path is worked out, per second. */
const RATE = 60;

/** One file in the network. It never moves, so that everybody can find it again. */
export interface Node extends Point {
  path: string;
  group: number;
  /** Radius at its largest. */
  r: number;
  /** The node it grows out of. */
  parent?: string;
  /** Links between it and the root. */
  depth: number;
  /** When it appears; 0 for files that were there before. */
  born: number;
}

/**
 * A connection between two files, seen from `a`.
 *
 * What a session tells about how files belong together is all there is to go
 * by: `folder` for neighbors, `walk` for files visited one after another,
 * `change` for files that changed together, and `import` for those that a
 * changed line names.
 */
export interface Link {
  a: string;
  b: string;
  kind: "folder" | "walk" | "change" | "import";
  /** The time during which it grows from `a` to `b`. */
  start: number;
  end: number;
  /** How far it curves to the side, as a share of its length. */
  bend: number;
  /** Trips that went along it. */
  uses: { start: number; end: number }[];
}

/** One way of an agent from node to node. */
interface Trip {
  start: number;
  end: number;
  /** Nodes on the way, with the first and the last. Empty for the way back to the main agent. */
  route: string[];
}

/** What a film's network looks like as it grows. Drawn once per film, so no two are alike. */
interface Habit {
  /** Chance that a file goes on from the last one of its folder, instead of joining its first: chains or stars. */
  chain: number;
  /** Turn from one node to the next, in radians: straight branches or spirals. */
  curl: number;
  /** Direction in which the first branch goes. */
  aim: number;
  /** Share of the files that get one more link within their folder. */
  mesh: number;
}

const pair = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** A point on the curve of a link, seen from `a`. */
export function along(a: Point, b: Point, bend: number, k: number): Point {
  const c = { x: (a.x + b.x) / 2 - (b.y - a.y) * bend, y: (a.y + b.y) / 2 + (b.x - a.x) * bend };
  const [u, v, w] = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
  return { x: a.x * u + c.x * v + b.x * w, y: a.y * u + c.y * v + b.y * w };
}

/** Names in quotes that a line of code imports something from. */
export function imported(line: string): string[] {
  return [...line.matchAll(/(?:\bfrom|\bimport|\brequire\s*\(|#include)\s*["']([^"']+)["']/g)].map((match) => match[1] as string);
}

/** The file that an import most likely means, if it is one of these. */
export function resolveImport(from: FileInfo, name: string, files: FileInfo[]): FileInfo | undefined {
  if (!/^\.{0,2}\//.test(name) && !/\.[a-z]+$/.test(name)) return undefined;
  const parts = name.startsWith(".") ? from.dir.split("/").filter(Boolean) : [];
  for (const step of name.split("/")) {
    if (step === "..") parts.pop();
    else if (step !== "." && step !== "") parts.push(step);
  }
  const plain = (path: string) => path.replace(/\.[a-z]+$/, "");
  const wanted = plain(parts.join("/"));
  return files.find((file) => file !== from && (plain(file.path) === wanted || plain(file.path) === `${wanted}/index`));
}

/**
 * The network of a film, planned as a whole: which file hangs on which, where
 * all of them are, how agents get from one to another, and what the camera
 * looks at. After that, every moment can be read from it on its own.
 */
export class Network implements Course {
  readonly nodes = new Map<string, Node>();
  readonly links: Link[] = [];
  /** Where everything starts. Missing in a film without files. */
  readonly root: Node | undefined;
  /** When the opening is over and the whole network is there. */
  readonly opening: number;
  private readonly byPair = new Map<string, Link>();
  private readonly touching = new Map<string, Link[]>();
  private readonly trips = new Map<string, Trip[]>();
  private readonly helpers: string[] = [];
  private readonly view: (Point & { zoom: number })[] = [];
  private readonly deepest: number;
  private readonly hidden: boolean;
  /** Whether the film opens with a prompt, which the network waits for. */
  private readonly asked: boolean;

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, rng } = plan;
    const first = steps[0];
    this.asked = first?.step.action === "prompt";
    this.opening = first && this.asked ? first.end : 0.6;
    this.hidden = files.some(({ path }) => path.includes("█"));
    const habit: Habit = { chain: rng.between(0.05, 0.8), curl: rng.between(-0.7, 0.7), aim: rng.between(0, Math.PI * 2), mesh: rng.between(0.1, 0.45) };
    this.grow(habit, rng);
    this.root = [...this.nodes.values()][0];
    this.settle();
    this.deepest = Math.max(1, ...[...this.nodes.values()].map((node) => node.depth));
    this.weave(habit, rng);
    this.travel();
    this.film();
  }

  /** Decides which node each file grows out of, and gives it a first place there. */
  private grow(habit: Habit, rng: Rng): void {
    const { files, stops } = this.plan;
    const members = new Map<number, Node[]>();
    const angles = new Map<string, number>();
    const children = new Map<string, number>();
    const changed = (path: string) => stops.find((stop) => stop.path === path && stop.kind !== "read" && stop.kind !== "search");
    // A file can only grow out of one that is there before it.
    const order = [...files].sort((a, b) => Number(a.created) - Number(b.created) || Number(a.idle) - Number(b.idle) || (changed(a.path)?.start ?? 0) * Number(a.created) - (changed(b.path)?.start ?? 0) * Number(b.created) || a.index - b.index);
    for (const file of order) {
      const [chance, pick, turn] = [rng(), rng(), rng()];
      const birth = file.created ? changed(file.path) : undefined;
      const siblings = members.get(file.group) ?? [];
      const all = [...this.nodes.values()];
      let parent: Node | undefined;
      if (birth) {
        const agent = this.plan.steps[birth.step]?.step.agent;
        const source = birth.kind === "also"
          ? stops.find((stop) => stop.step === birth.step && stop.kind === "edit")
          : stops.findLast((stop) => stop.start < birth.start && (stop.kind === "read" || stop.kind === "edit") && this.plan.steps[stop.step]?.step.agent === agent);
        parent = source && source.path !== file.path ? this.nodes.get(source.path) : undefined;
      }
      parent ??= siblings.length > 0
        ? (chance < habit.chain ? siblings.at(-1) : chance < habit.chain + 0.2 ? siblings[Math.floor(pick * siblings.length)] : siblings[0])
        : this.nearestFolder(file, all) ?? all[Math.floor(pick * Math.min(all.length, 4))];
      const nth = parent ? (children.get(parent.path) ?? 0) : 0;
      const base = parent ? (angles.get(parent.path) ?? habit.aim) : habit.aim;
      // Siblings go to both sides in turn, each further out than the one before.
      const angle = !parent ? habit.aim : parent.parent === undefined
        ? base + nth * 2.4 + habit.curl
        : base + habit.curl + (nth % 2 ? 1 : -1) * Math.ceil(nth / 2) * 0.7 + (turn - 0.5) * 0.5;
      const r = radius(Math.max(file.before, file.after));
      const reach = parent ? parent.r + r + (parent.group === file.group ? 84 : 150) : 0;
      const node: Node = {
        path: file.path, group: file.group, r, depth: parent ? parent.depth + 1 : 0, born: birth?.start ?? 0,
        x: (parent?.x ?? 0) + Math.cos(angle) * reach, y: (parent?.y ?? 0) + Math.sin(angle) * reach,
        ...(parent ? { parent: parent.path } : {}),
      };
      this.nodes.set(file.path, node);
      angles.set(file.path, angle);
      if (parent) children.set(parent.path, nth + 1);
      members.set(file.group, [...siblings, node]);
    }
  }

  /** The first file of the folder that has the most of its path in common with this one's. */
  private nearestFolder(file: FileInfo, nodes: Node[]): Node | undefined {
    const parts = file.path.split("/");
    let best: { node: Node; common: number } | undefined;
    for (const node of nodes) {
      const other = node.path.split("/");
      let common = 0;
      while (common < other.length - 1 && other[common] === parts[common]) common++;
      if (common > (best?.common ?? 0)) best = { node, common };
    }
    return best?.node;
  }

  /**
   * Lets the network come to rest: links pull, nodes push each other away, and
   * the shape of the frame decides how wide it gets.
   */
  private settle(): void {
    const nodes = [...this.nodes.values()];
    if (nodes.length < 2) return;
    const { width, height } = this.plan.frame;
    const aspect = width / height;
    for (let round = 0; round < 280; round++) {
      const heat = 26 * (1 - round / 280) + 0.5;
      const push = nodes.map(() => ({ x: 0, y: 0 }));
      for (const [i, a] of nodes.entries()) {
        const own = push[i] as Point;
        own.x -= a.x * 0.03;
        own.y -= a.y * 0.03 * aspect;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j] as Node;
          const [dx, dy] = [b.x - a.x || 0.1 * (i - j), b.y - a.y || 0.1];
          const far = Math.max(8, Math.hypot(dx, dy));
          let force = -((a.group === b.group ? 9500 : 17000) / (far * far)) * 8;
          if (b.parent === a.path || a.parent === b.path) force += (far - a.r - b.r - (a.group === b.group ? 86 : 144)) * 0.16;
          const other = push[j] as Point;
          own.x += (dx / far) * force;
          own.y += (dy / far) * force;
          other.x -= (dx / far) * force;
          other.y -= (dy / far) * force;
        }
      }
      for (const [i, node] of nodes.entries()) {
        const { x, y } = push[i] as Point;
        const size = Math.hypot(x, y) || 1;
        node.x += (x / size) * Math.min(size, heat);
        node.y += (y / size) * Math.min(size, heat);
      }
    }
    const extent = () => {
      const [left, right] = [Math.min(...nodes.map((node) => node.x - node.r)), Math.max(...nodes.map((node) => node.x + node.r))];
      const [up, down] = [Math.min(...nodes.map((node) => node.y - node.r)), Math.max(...nodes.map((node) => node.y + node.r))];
      return { x: (left + right) / 2, y: (up + down) / 2, w: right - left, h: down - up };
    };
    const { w, h } = extent();
    const stretch = Math.sqrt(clamp((aspect > 1 ? 2 : aspect < 1 ? 0.64 : 0.98) / (w / h), aspect < 1 ? 0.3 : 0.5, 2.4));
    for (const node of nodes) {
      node.x *= stretch;
      node.y /= stretch;
    }
    this.separate(nodes);
    const middle = extent();
    for (const node of nodes) {
      node.x -= middle.x;
      node.y -= middle.y;
    }
  }

  /** Moves nodes apart that are too close for their names and symbols. */
  private separate(nodes: Node[]): void {
    for (let round = 0; round < 90; round++) {
      let moved = false;
      for (const [i, a] of nodes.entries()) {
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j] as Node;
          const room = a.r + b.r + 62;
          const far = distance(a, b) || 1;
          if (far >= room) continue;
          const [dx, dy] = [((b.x - a.x) / far || 0.7) * (room - far) * 0.5, ((b.y - a.y) / far || 0.7) * (room - far) * 0.5];
          a.x -= dx;
          a.y -= dy;
          b.x += dx;
          b.y += dy;
          moved = true;
        }
      }
      if (!moved) return;
    }
  }

  private connect(a: string, b: string, kind: Link["kind"], start: number, end: number, bend: number): Link {
    const known = this.byPair.get(pair(a, b));
    if (known) return known;
    const link: Link = { a, b, kind, start, end, bend, uses: [] };
    this.links.push(link);
    this.byPair.set(pair(a, b), link);
    for (const path of [a, b]) this.touching.set(path, [...(this.touching.get(path) ?? []), link]);
    return link;
  }

  /** Connects what belongs together before anybody has been there, and what the changes connect. */
  private weave(habit: Habit, rng: Rng): void {
    const { files, stops, steps } = this.plan;
    for (const node of this.nodes.values()) {
      const bend = rng.between(-0.16, 0.16);
      if (node.parent) this.connect(node.parent, node.path, "folder", node.born, node.born, bend);
    }
    for (const node of this.nodes.values()) {
      const [chance, bend] = [rng(), rng.between(0.12, 0.24)];
      if (chance > habit.mesh) continue;
      const near = [...this.nodes.values()]
        .filter((other) => other !== node && other.group === node.group && !this.byPair.has(pair(node.path, other.path)))
        .sort((a, b) => distance(node, a) - distance(node, b))[0];
      const born = Math.max(node.born, near?.born ?? 0);
      if (near && distance(node, near) < 330) this.connect(node.path, near.path, "folder", born, born, bend);
    }
    for (const stop of stops) {
      if (stop.kind !== "also") continue;
      const source = stops.find((other) => other.step === stop.step && other.kind === "edit");
      if (source && source.path !== stop.path) this.connect(source.path, stop.path, "change", stop.start, stop.start + 0.45, this.lean(source.path, stop.path));
    }
    const byPath = new Map(files.map((file) => [file.path, file]));
    for (const { step, start, end } of steps) {
      if (step.action !== "edit") continue;
      const from = byPath.get(step.data.path);
      for (const line of step.data.lines) {
        if (line.op === "-" || !from) continue;
        for (const name of imported(line.text)) {
          const target = resolveImport(from, name, files);
          const at = Math.max(start + (end - start) * 0.5, target ? (this.nodes.get(target.path)?.born ?? 0) : 0);
          if (target) this.connect(from.path, target.path, "import", at, at + 0.45, this.lean(from.path, target.path));
        }
      }
    }
  }

  /** A curve for a link that passes over others: the longer, the flatter. */
  private lean(a: string, b: string): number {
    const [from, to] = [this.nodes.get(a), this.nodes.get(b)] as [Node, Node];
    return createRng(Math.round(from.x + to.x), Math.round(from.y - to.y), 17).pick([-1, 1]) * clamp(60 / distance(from, to), 0.08, 0.24);
  }

  /** The shortest way along the links there are at a moment. */
  route(from: string, to: string, t = Infinity): string[] {
    const cost = new Map([[from, 0]]);
    const before = new Map<string, string>();
    const open = new Set([from]);
    while (open.size > 0) {
      const here = [...open].reduce((best, path) => ((cost.get(path) as number) < (cost.get(best) as number) ? path : best));
      if (here === to) break;
      open.delete(here);
      for (const link of this.touching.get(here) ?? []) {
        if (link.end > t) continue;
        const next = link.a === here ? link.b : link.a;
        const sum = (cost.get(here) as number) + distance(this.nodes.get(here) as Node, this.nodes.get(next) as Node);
        if (sum >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, sum);
        before.set(next, here);
        open.add(next);
      }
    }
    if (!cost.has(to)) return [];
    const route = [to];
    while (route[0] !== from) route.unshift(before.get(route[0] as string) as string);
    return route;
  }

  private lengthOf(route: string[]): number {
    return route.slice(1).reduce((sum, path, index) => sum + distance(this.nodes.get(route[index] as string) as Node, this.nodes.get(path) as Node), 0);
  }

  /** Everything that sends an agent somewhere, in order of time. */
  private errands(): { agent: string; start: number; end: number; path: string }[] {
    const { steps, stops } = this.plan;
    for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) this.helpers.push(id);
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: { agent: string; start: number; end: number; path: string }[] = [];
    for (const { path, step, kind, start, end } of stops) {
      if (kind === "read" || kind === "edit") all.push({ agent: known((steps[step] as CoursePlan["steps"][number]).step.agent), start, end, path });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.nodes.has(text)) all.push({ agent, ...at, path: text });
        }
      }
      if ((step.action === "commit" || step.action === "end") && this.root && known(step.agent) === "main") all.push({ agent: "main", start, end, path: this.root.path });
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /**
   * Plans all trips. An agent takes the links that are there. When those would
   * be a long way round, it makes a link of its own, which stays: that is how
   * the network gets denser where the work is.
   */
  private travel(): void {
    const at = new Map<string, string>();
    for (const { agent, start, end, path } of this.errands()) {
      const from = at.get(agent) ?? (agent === "main" ? this.root?.path : (at.get("main") ?? this.root?.path));
      at.set(agent, path);
      const trips = this.trips.get(agent) ?? [];
      this.trips.set(agent, trips);
      const arrive = start + Math.min(0.52, (end - start) * 0.55);
      if (from === undefined || from === path) {
        trips.push({ start, end: start, route: [path] });
        continue;
      }
      const direct = distance(this.nodes.get(from) as Node, this.nodes.get(path) as Node);
      let route = this.route(from, path, start + 0.01);
      if (route.length < 2 || route.length > 5 || this.lengthOf(route) > direct * 1.7) {
        this.connect(from, path, "walk", start, arrive, this.lean(from, path));
        route = [from, path];
      }
      for (const [index, node] of route.slice(1).entries()) {
        const share = (k: number) => start + ((arrive - start) * k) / (route.length - 1);
        this.byPair.get(pair(route[index] as string, node))?.uses.push({ start: share(index), end: share(index + 1) });
      }
      trips.push({ start, end: arrive, route });
    }
    for (const id of this.helpers) {
      const until = this.until(id);
      this.trips.set(id, [...(this.trips.get(id) ?? []), { start: until, end: until + 0.45, route: [] }]);
    }
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    const { steps } = this.plan;
    return Math.max(0, ...steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  /** The point at `k` of a route, along the curves of its links. */
  private onRoute(route: string[], k: number): Point {
    const total = this.lengthOf(route);
    let left = clamp(k) * total;
    for (let index = 1; index < route.length; index++) {
      const [a, b] = [this.nodes.get(route[index - 1] as string), this.nodes.get(route[index] as string)] as [Node, Node];
      const long = distance(a, b);
      if (left > long && index < route.length - 1) {
        left -= long;
        continue;
      }
      const link = this.byPair.get(pair(a.path, b.path));
      return along(a, b, (link?.bend ?? 0) * (link?.a === a.path ? 1 : -1), clamp(left / (long || 1)));
    }
    return this.nodes.get(route[0] as string) ?? { x: 0, y: 0 };
  }

  /** Agents circle the node they are at, and pass through those on the way. */
  agent(id: string, t: number): Point {
    const own = this.helpers.includes(id) ? id : "main";
    const turn = t * 2.3 + this.helpers.indexOf(own) * 2.1;
    const trip = this.trips.get(own)?.findLast((item) => item.start <= t);
    const start = this.root ?? { x: 0, y: 0, r: 30 };
    const spin = (center: Point, far: number) => ({ x: center.x + Math.cos(turn) * far, y: center.y + Math.sin(turn) * far });
    if (own !== "main") {
      const all = this.trips.get(own) ?? [];
      const main = this.agent("main", t);
      // It comes out of the main agent, and goes back into it.
      if (!trip) return spin(main, 46);
      const nth = all.indexOf(trip);
      const k = easeInOut(part(t, trip.start, Math.max(trip.end, trip.start + 0.3)));
      const blend = (a: Point, b: Point) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      if (trip.route.length === 0) {
        const last = all[nth - 1]?.route.at(-1);
        const node = last === undefined ? undefined : this.nodes.get(last);
        return node ? blend(spin(node, node.r + RIM), main) : spin(main, 46 * (1 - k));
      }
      const goal = this.nodes.get(trip.route.at(-1) as string) as Node;
      if (nth === 0) return blend(spin(main, 46), spin(goal, goal.r + RIM));
    }
    if (!trip) return spin(start, start.r + RIM);
    const [from, to] = [this.nodes.get(trip.route[0] as string), this.nodes.get(trip.route.at(-1) as string)] as [Node, Node];
    if (trip.route.length === 1 || t >= trip.end) return spin(to, to.r + RIM);
    const k = easeInOut(part(t, trip.start, trip.end));
    const away = (from.r + (to.r - from.r) * k + RIM) * Math.abs(2 * k - 1) ** 1.6;
    return spin(this.onRoute(trip.route, k), away);
  }

  place(file: FileInfo): Box {
    const { x, y, r } = this.nodes.get(file.path) as Node;
    return { x: x - r, y: y - r, w: r * 2, h: r * 2 };
  }

  /** How far a node has come out of its parent during the opening, from 0 to 1. */
  risen(path: string, t: number): number {
    const node = this.nodes.get(path);
    if (!node || node.born > 0) return 1;
    const from = this.sprouts(node);
    return part(t, from, from + SPROUT);
  }

  /** The light of a node that has just come out during the opening, from 1 down to 0. */
  waking(path: string, t: number): number {
    const node = this.nodes.get(path);
    if (!node || node.born > 0) return 0;
    const from = this.sprouts(node);
    return t < from ? 0 : 1 - part(t, from + SPROUT, from + SPROUT + 0.9);
  }

  /** When a node starts to come out in the opening: the further from the root, the later. */
  private sprouts(node: Node): number {
    const start = this.asked ? this.opening * ASKED : -0.2;
    return start + (node.depth / this.deepest) * Math.max(0.15, this.opening + 0.15 - SPROUT - start);
  }

  /** How far a link has grown at a moment. */
  reach(link: Link, t: number): number {
    if (link.end > link.start) return easeInOut(part(t, link.start, link.end));
    return link.start > 0 ? part(t, link.start, link.start + 0.3) : Math.min(this.risen(link.a, t), this.risen(link.b, t));
  }

  camera(t: number): Point & { zoom: number } {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [Point & { zoom: number }, Point & { zoom: number }];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** Pixels at the top that the network keeps clear of: above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) : this.plan.frame.safe.y;
  }

  /** What the camera should have in view at a moment. */
  private aim(t: number): Point & { zoom: number } {
    const { width, height } = this.plan.frame;
    const { steps, stops } = this.plan;
    const inset = this.inset(t);
    const isWide = width > height;
    const bottom = safeBottom(this.plan.frame, 0);
    /** How far the middle of what is free is below that of the frame. */
    const lower = (inset - (height - bottom)) / 2;
    const around = (nodes: Node[]) => {
      const [left, right] = [Math.min(...nodes.map((node) => node.x - node.r - RIM)), Math.max(...nodes.map((node) => node.x + node.r + RIM))];
      const [up, down] = [Math.min(...nodes.map((node) => node.y - node.r - RIM - 34)), Math.max(...nodes.map((node) => node.y + node.r + RIM + 14))];
      return { x: (left + right) / 2, y: (up + down) / 2, w: right - left, h: down - up };
    };
    const fit = ({ w, h }: { w: number; h: number }, room: number) => Math.min((width * room) / w, ((bottom - inset) * room) / h);
    // Only what is there already counts, so the view gets wider as the network grows.
    const here = [...this.nodes.values()].filter((node) => node.born <= t + 0.3);
    if (here.length === 0) return { x: 0, y: 0, zoom: 1.2 };
    const all = around(here);
    const wide = clamp(fit(all, 0.8), 0.3, 1.25);
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    if (visits.length === 0) {
      // Commands are shown at the bottom, which the network makes some room for.
      const low = active.some(({ step }) => ["run", "search", "commit"].includes(step.action)) ? 46 : 0;
      return { x: all.x, y: all.y + (low - lower) / wide, zoom: wide };
    }
    const nodes = [...new Set(visits.slice(0, active.length > 1 ? 4 : 3).map((stop) => stop.path))].map((path) => this.nodes.get(path) as Node);
    const box = around(nodes);
    const edits = active.filter(({ step }) => step.action === "edit");
    const close = edits.some(({ step }) => step.spotlight) ? 1.6 : edits.length > 0 ? 1.35 : 1.15;
    const zoom = Math.max(wide, Math.min(close, fit({ w: box.w + 160, h: box.h + 160 }, 0.62)));
    const edit = edits.length === 1 && !this.hidden && edits[0]?.step.action === "edit" && edits[0].step.data.lines.length > 0;
    // The code goes beside the node, or below it in a square or upright frame, so the node makes room.
    const center = [...this.nodes.values()].reduce((sum, node) => sum + node.x, 0) / this.nodes.size;
    const aside = edit && isWide ? (box.x > center ? -1 : 1) * width * 0.17 : 0;
    const above = edit && !isWide ? (width < height ? (bottom - inset) * 0.25 : height * 0.22) : 0;
    // Otherwise it leans towards the rest of the network, as there is nothing to see beyond its edge.
    const lean = (from: number, to: number, most: number) => clamp(to - from, -most / zoom, most / zoom);
    return {
      x: box.x + (aside ? aside / zoom : lean(box.x, all.x, width * 0.2)),
      y: box.y + (above ? above / zoom : lean(box.y, all.y, height * 0.17)) - lower / zoom,
      zoom,
    };
  }

  /** Works out the camera's path: a spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const state = this.aim(0);
    const speed = { x: 0, y: 0, zoom: 0 };
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.12));
      for (const [key, stiff] of [["x", 6.5], ["y", 6.5], ["zoom", 4.6]] as const) {
        speed[key] += (stiff * stiff * (goal[key] - state[key]) - 2 * stiff * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.view.push({ ...state });
    }
  }
}
