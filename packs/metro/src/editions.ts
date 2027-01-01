import { clamp, crewNames, defineAnimation, easeInOut, easeOut, measure, mix, part, pulse, safeArea, safeBottom, write, type Box, type Brush, type FileState, type Scene, type Shot } from "@atogaki/stage";
import { extentOf, linesOf, rangeOf } from "./extent.js";
import { rounded, Track } from "./geometry.js";
import { line, onMap, pop, serviceOf, stationOf, veil } from "./kit.js";
import { capsule, cross, disc, inksOf, lineColor, plate, stroke, textOn, tick, trace, type Inks } from "./print.js";
import { placeOf, stretchOf } from "./rails.js";
import { RADIUS } from "./service.js";
import { liveryOf, looseTrain, train } from "./trains.js";
import { drawHub } from "./world.js";

/** Commits, subagents, and the end: what concerns the network as a whole. */

/** The map as a small print: only its lines and interchanges. `k` is how much of it is printed, from left to right. */
function miniature(g: Brush, scene: Scene, box: Box, k: number, inks: Inks): void {
  const service = serviceOf(scene);
  g.save();
  g.beginPath();
  g.rect(box.x, box.y, box.w * k, box.h);
  g.clip();
  const { bounds, lines, hubs } = service?.map ?? { bounds: { x: 0, y: 0, w: 160, h: 90 }, lines: [], hubs: [] };
  const size = Math.min(box.w / bounds.w, box.h / bounds.h);
  g.translate(box.x + box.w / 2, box.y + box.h / 2);
  g.scale(size, size);
  g.translate(-bounds.x - bounds.w / 2, -bounds.y - bounds.h / 2);
  const width = 9 / size;
  for (const own of linesOf(scene, lines).reverse()) {
    stroke(g, stretchOf(own, ...extentOf(scene, own).there), width, lineColor(scene, own.group, inks), { cap: "round" });
  }
  for (const { x, calls } of hubs) {
    const [top, low] = [(calls[0] as { y: number }).y, (calls.at(-1) as { y: number }).y];
    capsule(g, { x: x - width, y: top - width, w: width * 2, h: low - top + width * 2 }, "#ffffff", scene.theme.colors.panel, width * 0.4);
  }
  // Without a map, a few lines that could be one.
  if (!service) for (let nth = 0; nth < 4; nth++) stroke(g, rounded([{ x: 8, y: 14 + nth * 8, r: 0 }, { x: 60, y: 14 + nth * 8, r: 9 }, { x: 90, y: 44 + nth * 8, r: 9 }, { x: 152, y: 44 + nth * 8, r: 0 }]), width, lineColor(scene, nth, inks));
  g.restore();
}

/** What a commit says, at the foot of the frame. */
function subject(g: Brush, { data, p, out, scene, theme }: Shot<"commit">): void {
  line(g, scene, data.subject, part(p, 0, 0.35), out, { from: "●", mark: theme.colors.agent });
}

/** A new edition of the map: the sheet is printed, folded in three, and its cover is checked off. */
export const newEdition = defineAnimation<"commit">({
  id: "metro/new-edition",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const room = { w: frame.width * (isWide ? 0.5 : 0.8), h: (safeBottom(frame, 0) - scene.inset) * 0.56 };
    const h = Math.min(room.h, room.w * 0.66);
    const fold = h * 0.5;
    const w = fold * 3;
    const center = { x: frame.width / 2, y: scene.inset + (safeBottom(frame, 0) - 120 - scene.inset) / 2 };
    const show = easeOut(part(p, 0, 0.16));
    const printed = easeInOut(part(p, 0.04, 0.34));
    const [first, second] = [easeInOut(part(p, 0.37, 0.48)), easeInOut(part(p, 0.45, 0.56))];
    g.globalAlpha = 1 - out;
    veil(g, scene, 0.8 * show);
    // The middle of what is left of the sheet stays in the middle of the frame.
    const left = center.x - w / 2 + ((second - first) * fold) / 2;
    const y = center.y - h / 2 + (1 - show) * 80;
    const white = "#ffffff";
    const shade = mix(white, colors.panel, 0.09);
    const border = mix(white, colors.panel, 0.3);
    /** One third of the sheet, cut out of the whole print, and squeezed while it turns over. */
    const third = (nth: number, x: number, turned: number, hinge: "left" | "right") => {
      const wide = Math.abs(1 - 2 * turned);
      const isBack = turned > 0.5;
      const way = (hinge === "left" ? 1 : -1) * (isBack ? -1 : 1);
      const from = hinge === "left" ? (way > 0 ? x : x - fold * wide) : way < 0 ? x - fold * wide : x;
      const box = { x: from, y, w: fold * wide, h };
      if (box.w < 1) return;
      plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, border, 5);
      plate(g, box, isBack ? shade : nth === 1 ? white : mix(white, shade, turned * 2 + 0.3), 3);
      if (isBack) return;
      g.save();
      g.beginPath();
      g.rect(box.x, box.y, box.w, box.h);
      g.clip();
      g.translate(box.x, 0);
      g.scale(wide, 1);
      g.translate(-nth * fold, 0);
      const pad = h * 0.09;
      miniature(g, scene, { x: pad, y: y + pad, w: w - pad * 2, h: h - pad * 2 }, printed, { ...inks, paper: white, ink: colors.panel });
      g.restore();
    };
    third(1, left + fold, 0, "left");
    third(0, left + fold, first, "right");
    third(2, left + fold * 2, second, "left");
    if (second >= 1) {
      // The cover: a dark plate with a few lines on it, and a mark that it is done.
      const cover = { x: left + fold, y, w: fold, h };
      const k = easeOut(part(p, 0.56, 0.66));
      plate(g, { x: cover.x - 4, y: y - 4, w: fold + 8, h: h + 8 }, border, 5);
      plate(g, cover, mix(shade, colors.panel, k), 3);
      g.save();
      trace(g, [{ x: cover.x, y }, { x: cover.x + fold, y }, { x: cover.x + fold, y: y + h }, { x: cover.x, y: y + h }]);
      g.clip();
      const pitch = fold * 0.1;
      for (let nth = 0; nth < 4; nth++) {
        const points = rounded([
          { x: cover.x - 10, y: y + h * 0.6 + nth * pitch, r: 0 }, { x: cover.x + fold * 0.32 - nth * pitch * 0.41, y: y + h * 0.6 + nth * pitch, r: 46 - nth * 8 },
          { x: cover.x + fold * 0.62 - nth * pitch * 0.41, y: y + h * 0.6 + nth * pitch + fold * 0.3, r: 22 + nth * 8 }, { x: cover.x + fold + 10, y: y + h * 0.6 + nth * pitch + fold * 0.3, r: 0 },
        ]);
        const track = new Track(points);
        stroke(g, track.slice(0, track.length * part(k, nth * 0.12, 0.6 + nth * 0.12)), pitch * 0.62, lineColor(scene, nth, inks));
      }
      g.restore();
      const seal = pop(part(p, 0.62, 0.74));
      const at = { x: cover.x + fold / 2, y: y + h * 0.28 };
      disc(g, at, fold * 0.2 * seal, colors.agent);
      tick(g, at, fold * 0.2 * seal, part(p, 0.68, 0.8), colors.panel);
    }
    subject(g, shot);
  },
});

/** The files that were changed until now, or all of them if none was. */
function changed(scene: Scene): FileState[] {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const files = scene.files.filter((file) => file.born > 0.5);
  const own = files.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : files;
}

/** The round trip is over: a ticket with a stop for every changed file gets the stamp of the day. */
export const stamp = defineAnimation<"commit">({
  id: "metro/stamp",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const [w, h] = [Math.min(frame.safe.w, frame.width * (isWide ? 0.5 : 0.84)), 290];
    const show = easeOut(part(p, 0, 0.18));
    const box = { x: (frame.width - w) / 2, y: scene.inset + (safeBottom(frame, 0) - 150 - scene.inset - h) / 2 + (1 - show) * 260, w, h };
    g.globalAlpha = 1 - out;
    veil(g, scene, 0.66 * show);
    plate(g, { x: box.x - 7, y: box.y - 7, w: w + 14, h: h + 14 }, inks.paper, 26);
    plate(g, box, colors.agent, 20);
    for (const x of [box.x, box.x + w]) for (const y of [0.25, 0.5, 0.75]) disc(g, { x, y: box.y + h * y }, 13, inks.paper);
    const files = changed(scene).slice(0, isWide ? 9 : 7);
    const rail = box.y + h * 0.5;
    const [from, to] = [box.x + 70, box.x + w * 0.66];
    const gap = (to - from) / Math.max(1, files.length);
    for (const [index, file] of files.entries()) {
      const k = part(p, 0.1 + (index / files.length) * 0.22, 0.18 + (index / files.length) * 0.22);
      if (k > 0) stroke(g, [{ x: from + gap * index, y: rail }, { x: from + gap * (index + k), y: rail }], 18, lineColor(scene, serviceOf(scene)?.map.stations.get(file.path)?.line.group ?? file.group, inks));
    }
    for (const [index] of files.entries()) {
      const k = pop(part(p, 0.12 + (index / files.length) * 0.22, 0.24 + (index / files.length) * 0.22));
      const r = 15 * k;
      capsule(g, { x: from + gap * (index + 0.5) - r, y: rail - r, w: r * 2, h: r * 2 }, "#ffffff", colors.panel, 5);
    }
    for (let bar = 0; bar < 26; bar++) {
      const wide = 3 + ((bar * 7) % 5) * 1.7;
      g.fillStyle = colors.panel;
      g.fillRect(from + bar * 13, box.y + h * 0.77, wide, h * 0.11);
    }
    g.fillRect(from, box.y + h * 0.14, w * 0.34, 9);
    g.fillRect(from, box.y + h * 0.21, w * 0.2, 9);
    // The stamp comes down from close to the eye, and stays a little crooked.
    const hit = part(p, 0.53, 0.62);
    if (hit > 0) {
      const size = 1 + 1.3 * (1 - easeOut(hit));
      const r = h * 0.35;
      g.save();
      g.globalAlpha *= clamp(hit * 1.4);
      g.translate(box.x + w * 0.83, box.y + h * 0.5);
      g.rotate(-0.16);
      g.scale(size, size);
      for (const [radius, width] of [[r, 8], [r * 0.76, 3.5]] as const) {
        g.beginPath();
        g.arc(0, 0, radius, 0, Math.PI * 2);
        g.lineWidth = width;
        g.strokeStyle = colors.panel;
        g.stroke();
      }
      for (let mark = 0; mark < 24; mark++) {
        const turn = (mark / 24) * Math.PI * 2;
        stroke(g, [{ x: Math.cos(turn) * r * 0.83, y: Math.sin(turn) * r * 0.83 }, { x: Math.cos(turn) * r * 0.92, y: Math.sin(turn) * r * 0.92 }], 4, colors.panel);
      }
      tick(g, { x: 0, y: 0 }, r * 0.85, part(p, 0.63, 0.76), colors.panel, r * 0.17);
      g.restore();
    }
    subject(g, shot);
  },
  affect: ({ p }) => ({ shake: 5 * part(p, 0.59, 0.61) * (1 - part(p, 0.63, 0.78)) }),
});

/** The depot opens: a track for each subagent fans out of it, and one train after another leaves. */
export const depot = defineAnimation<"spawn">({
  id: "metro/depot",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors, fonts } = theme;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const count = data.agents.length;
    const row = clamp((frame.safe.h * 0.7) / count, 62, 104);
    const high = count * row;
    const middle = scene.inset + (safeBottom(frame, 0) - scene.inset) / 2;
    const show = easeOut(part(p, 0, 0.14));
    const left = Math.max(186, frame.width * 0.14);
    // It is gone by the time that the agents begin with their work.
    g.globalAlpha = 1 - Math.max(out, part(p, 0.9, 1));
    veil(g, scene, 0.9 * show);
    const right = safeArea(frame, 40).x + safeArea(frame, 40).w;
    const size = Math.min(34, row * 0.42);
    const names = crewNames(data.agents.map(({ name }) => name), isWide ? 34 : frame.width < frame.height ? 20 : 26);
    const order = [...data.agents.entries()];
    for (const [index, agent] of order) {
      const y = middle + (index - (count - 1) / 2) * row;
      const color = scene.agents.find(({ id }) => id === agent.id)?.color ?? colors.look;
      const own = mix(color, inks.ink, 0.04);
      // All tracks come out of the same throat and leave it at 45 degrees.
      const rise = Math.abs(y - middle);
      const track = new Track(rounded([{ x: left - 130, y: middle, r: 0 }, { x: left + 20, y: middle, r: 40 }, { x: left + 20 + rise, y, r: 40 }, { x: frame.width + 220, y, r: 0 }]));
      const laid = easeInOut(part(p, 0.04 + index * 0.012, 0.34 + index * 0.012));
      stroke(g, track.slice(0, track.length * laid), 22, inks.paper);
      stroke(g, track.slice(0, track.length * laid), 14, own);
    }
    for (const [index, agent] of order) {
      const y = middle + (index - (count - 1) / 2) * row;
      const color = scene.agents.find(({ id }) => id === agent.id)?.color ?? colors.look;
      const rise = Math.abs(y - middle);
      const track = new Track(rounded([{ x: left - 130, y: middle, r: 0 }, { x: left + 20, y: middle, r: 40 }, { x: left + 20 + rise, y, r: 40 }, { x: frame.width + 220, y, r: 0 }]));
      const start = 0.16 + (index / count) * 0.24;
      const goal = track.nearest({ x: left + high / 2 + 170, y });
      const s = 40 + (goal - 40) * easeOut(part(p, start, start + 0.34)) + (track.length - goal) * easeInOut(part(p, 0.84, 1.02));
      if (p > start) train(g, { track, s }, liveryOf(scene, { id: agent.id, color }), 2.15, inks.paper);
      const name = names[index];
      const k = part(p, start + 0.12, start + 0.24);
      if (!name || k <= 0) continue;
      const style = { size, weight: 800, font: fonts.display, color: textOn(color) } as const;
      const wide = measure(g, scene, name, style) + size * 1.1;
      const box = { x: Math.min(left + high / 2 + 270, right - wide), y: y - size * 0.85, w: wide, h: size * 1.7 };
      g.save();
      g.globalAlpha *= k;
      plate(g, { x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 }, inks.paper, 12);
      plate(g, box, color, 8);
      write(g, scene, name, box.x + size * 0.55, y + 1, { ...style, line: index });
      g.restore();
    }
    // The gate of the depot, over the throat.
    const gate = { x: left - 150, y: middle - 78 * show, w: 148, h: 156 * show };
    plate(g, { x: gate.x - 7, y: gate.y - 7, w: gate.w + 14, h: gate.h + 14 }, inks.paper, 18);
    plate(g, gate, colors.panel, 12);
    for (let slat = 0; slat < 5; slat++) plate(g, { x: gate.x + 18, y: gate.y + (20 + slat * 25) * show, w: gate.w - 36, h: 15 * show }, mix(colors.panel, colors.onPanel, slat / 5 < 1 - part(p, 0.06, 0.24) ? 0.5 : 0.12), 3);
  },
});

/** The numbers of the session on a plate: files as stations, then the lines that came and went. */
function totals(g: Brush, { data, p, scene, theme, frame }: Shot<"end">): void {
  const { colors, fonts } = theme;
  if (data.files === 0) return;
  const style = { size: 48, weight: 800, font: fonts.display } as const;
  const cells = [
    { text: data.files.toLocaleString("en-US"), color: data.ok ? colors.onPanel : colors.bad, lead: 56 },
    { text: `+${data.added.toLocaleString("en-US")}`, color: colors.good, lead: 0 },
    ...(data.removed ? [{ text: `−${data.removed.toLocaleString("en-US")}`, color: colors.bad, lead: 0 }] : []),
  ].map((cell) => ({ ...cell, w: measure(g, scene, cell.text, { ...style, color: cell.color }) + cell.lead + 44 }));
  const w = cells.reduce((sum, cell) => sum + cell.w, 0) + 14;
  const k = easeOut(part(p, 0.3, 0.42));
  if (k <= 0) return;
  const box = { x: (frame.width - w) / 2, y: safeBottom(frame, 40) - 84 + (1 - k) * 30, w, h: 84 };
  g.save();
  g.globalAlpha *= k;
  plate(g, { x: box.x - 6, y: box.y - 6, w: w + 12, h: box.h + 12 }, inksOf(scene).paper, 18);
  plate(g, box, colors.panel, 13);
  let x = box.x + 7;
  for (const { text, color, lead, w: wide } of cells) {
    if (lead) capsule(g, { x: x + 22, y: box.y + 27, w: 46, h: 30 }, colors.panel, color, 7);
    write(g, scene, text, x + 22 + (lead ? lead + 2 : 0), box.y + 44, { ...style, color });
    x += wide;
  }
  g.restore();
}

/** The session once more, as a line with a stop for every step. A train runs along it, and on the map the stations of each step light up as it calls there. */
export const roundTrip = defineAnimation<"end">({
  id: "metro/round-trip",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const { colors } = theme;
    const inks = inksOf(scene);
    const steps = scene.steps.filter(({ step }) => step.action !== "end");
    const count = Math.max(1, steps.length);
    const [from, to] = [frame.width * 0.07, frame.width * 0.93];
    const rail = safeBottom(frame, 0) - 244;
    const k = easeInOut(part(p, 0.06, 0.74));
    const head = from + (to - from) * k;
    const spot = (index: number) => from + ((index + 0.5) / count) * (to - from);
    const show = easeOut(part(p, 0, 0.1));
    const kinds = { prompt: inks.ink, read: inks.look, search: inks.look, web: inks.look, edit: inks.good, run: inks.good, commit: inks.ink, spawn: inks.ink, end: inks.ink };
    const colorAt = (index: number): string => {
      const step = steps[index]?.step;
      return !step ? inks.ink : step.action === "run" && !step.data.ok ? inks.bad : kinds[step.action];
    };
    if (serviceOf(scene)) onMap(g, scene, () => {
      for (const file of scene.files) {
        const station = stationOf(scene, file);
        if (!station || file.born < 0.5) continue;
        const own = steps.flatMap(({ step }, index) => (("paths" in step.data && step.data.paths.includes(file.path)) || ("path" in step.data && step.data.path === file.path) || step.also?.some(({ path }) => path === file.path) ? [index] : []));
        for (const index of own) {
          const call = part(head, spot(index) - 2, spot(index) + (to - from) * 0.1);
          if (call <= 0 || call >= 1) continue;
          const r = RADIUS + 3 + 16 * easeOut(call);
          g.beginPath();
          g.arc(station.x, station.y, r, 0, Math.PI * 2);
          g.lineWidth = 6 * (1 - call);
          g.strokeStyle = colorAt(index);
          g.stroke();
        }
        const last = own.findLast((index) => spot(index) <= head);
        if (last === undefined || file.bad > 0.1) continue;
        disc(g, station, 6.4 * pop(part(head, spot(last), spot(last) + 40)), file.touch === "edit" ? inks.good : inks.look);
      }
    });
    const band = { x: from - 50, y: rail - 34, w: to - from + 100, h: 68 };
    g.save();
    g.globalAlpha *= show;
    plate(g, { x: band.x - 6, y: band.y - 6, w: band.w + 12, h: band.h + 12 }, inks.paper, 22);
    plate(g, band, mix(inks.paper, inks.ink, 0.08), 16);
    stroke(g, [{ x: from - 16, y: rail }, { x: to + 16, y: rail }], 14, mix(inks.paper, inks.ink, 0.24), { cap: "round" });
    for (let index = 0; index < count; index++) {
      const [a, b] = [spot(index) - (to - from) / count / 2, spot(index) + (to - from) / count / 2];
      if (head > a) stroke(g, [{ x: a, y: rail }, { x: Math.min(b, head) + 0.5, y: rail }], 14, colorAt(index));
    }
    const r = clamp((to - from) / count / 2 - 3, 2.4, 10);
    for (let index = 0; index < count; index++) {
      const there = pop(part(head, spot(index) - 14, spot(index) + 26));
      capsule(g, { x: spot(index) - r, y: rail - r, w: r * 2, h: r * 2 }, mix(inks.paper, "#ffffff", 0.6), mix(mix(inks.paper, inks.ink, 0.24), inks.ink, clamp(there)), r * 0.34);
    }
    looseTrain(g, scene, { x: head, y: rail }, 0, 1.75, { ...liveryOf(scene, { id: "main" }), cars: 2 }, mix(inks.paper, inks.ink, 0.08));
    if (!data.ok) {
      const shut = pop(part(p, 0.74, 0.84));
      disc(g, { x: to + 20, y: rail }, 20 * shut, colors.bad);
      cross(g, { x: to + 20, y: rail }, 7.5 * shut, 5, "#ffffff");
    }
    g.restore();
    totals(g, shot);
  },
});

/** Rush hour: trains on all lines at once, each in the color of its line. When the session failed, they stand still at a red signal. */
export const rushHour = defineAnimation<"end">({
  id: "metro/rush-hour",
  handles: "end",
  // Under the stations, so that none of them disappears behind a line.
  under: true,
  draw(g, shot) {
    const { data, p, age, scene, theme } = shot;
    const service = serviceOf(scene);
    const inks = inksOf(scene);
    const { colors } = theme;
    if (service) onMap(g, scene, () => {
      const all = linesOf(scene, service.map.lines);
      for (const [index, own] of all.entries()) {
        const { track, closed } = own;
        const from = service.middleOf(own);
        const color = lineColor(scene, own.group, inks);
        // The line swells once as the first train comes out of the interchange.
        const k = easeInOut(part(p, 0.04 + index * 0.02, 0.34 + index * 0.02));
        const swell = pulse(part(p, 0.04 + index * 0.02, 0.44 + index * 0.02));
        for (const { way, far } of rangeOf(scene, own, from)) {
          if (far < 2) continue;
          stroke(g, stretchOf(own, from, from + way * far * k), 11.5 + 5 * swell, data.ok ? color : mix(color, inks.bad, 0.35 * swell), { cap: "round" });
        }
        const count = clamp(Math.round(track.length / 330), 1, 4);
        const livery = { body: mix(color, "#ffffff", 0.82), outline: colors.panel, stripe: color, glass: colors.panel, cars: 2 };
        for (let nth = 0; nth < count; nth++) {
          const show = part(p, 0.12 + (index * 0.37 + nth * 0.21) % 0.2, 0.3 + (index * 0.37 + nth * 0.21) % 0.2);
          if (show <= 0) continue;
          const way = (index + nth) % 2 ? 1 : -1;
          // Without success, everything rolls to a stop.
          const run = data.ok ? age * 95 : 120 * (1 - Math.exp(-age * 1.1));
          const [low, high] = extentOf(scene, own).there;
          const long = Math.max(1, high - low - 52);
          const along = ((nth / count) * long * 2 + run + index * 70) % (long * 2);
          const s = closed ? (((nth / count) * track.length + way * run) % track.length + track.length) % track.length : low + 26 + (along < long ? along : long * 2 - along);
          const loop = closed ? ({ spot: (d: number) => placeOf(own, d) } as Track) : track;
          g.save();
          g.globalAlpha *= show;
          train(g, { track: loop, s }, livery, 0.92, inks.paper);
          g.restore();
        }
      }
      const lamp = { color: data.ok ? inks.good : inks.bad, open: 1 };
      for (const hub of service.map.hubs) drawHub(g, scene, hub, new Map(all.map((own) => [own, lamp])), inks, 1);
    });
    totals(g, shot);
  },
});
