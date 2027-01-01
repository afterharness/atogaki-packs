import { clamp, defineOpening, easeBack, easeInOut, easeOut, fade, glow, mix, part, ring, rounded, safeArea, vignette, type Box, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { noise } from "./kit.js";

/** The cold opens: below the map, where the trains are. */

const TURN = Math.PI * 2;

/** The dark below the city: the navy of the signs, without any light on it. */
const darkOf = ({ theme }: OpeningShot): string => mix(theme.colors.panel, "#000000", 0.62);

const box = (g: Brush, { x, y, w, h }: Box, radius: number, color: string | CanvasGradient): void => {
  rounded(g, { x, y, w, h }, Math.max(0, Math.min(radius, w / 2, h / 2)));
  g.fillStyle = color;
  g.fill();
};

/** The front of a train around the origin, 1 wide, scaled by `w`. `lit` is how bright its lamps are. */
function front(g: Brush, { theme: { colors } }: OpeningShot, w: number, lit: number): void {
  const navy = mix(colors.panel, "#000000", 0.15);
  g.save();
  g.scale(w, w);
  box(g, { x: -0.5, y: -0.62, w: 1, h: 1.18 }, 0.2, mix(navy, "#000000", 0.35));
  const face = g.createLinearGradient(0, -0.6, 0, 0.55);
  face.addColorStop(0, mix(colors.onPanel, navy, 0.25));
  face.addColorStop(1, mix(colors.onPanel, navy, 0.62));
  box(g, { x: -0.47, y: -0.59, w: 0.94, h: 1.1 }, 0.18, face);
  box(g, { x: -0.47, y: 0.06, w: 0.94, h: 0.45 }, 0.1, mix(colors.agent, navy, 0.12));
  g.fillStyle = mix(colors.agent, "#000000", 0.25);
  g.fillRect(-0.47, 0.06, 0.94, 0.025);
  // The window: the cab is dark, with a strip of light where the cars begin.
  box(g, { x: -0.39, y: -0.4, w: 0.78, h: 0.38 }, 0.07, mix(navy, "#000000", 0.5));
  const glass = g.createLinearGradient(-0.39, -0.4, 0.3, 0);
  glass.addColorStop(0, fade(colors.look, 0.5));
  glass.addColorStop(0.45, fade(colors.look, 0.06));
  glass.addColorStop(1, fade(colors.look, 0.2));
  box(g, { x: -0.39, y: -0.4, w: 0.78, h: 0.38 }, 0.07, glass);
  g.fillStyle = mix(navy, "#000000", 0.4);
  g.fillRect(-0.012, -0.4, 0.024, 0.38);
  // Where it goes, on a small board that nobody can read at this speed.
  box(g, { x: -0.22, y: -0.535, w: 0.44, h: 0.09 }, 0.02, mix(navy, "#000000", 0.6));
  g.fillStyle = colors.agent;
  for (let letter = 0; letter < 9; letter++) if (letter !== 4) g.fillRect(-0.19 + letter * 0.043, -0.512, 0.028, 0.045);
  box(g, { x: -0.4, y: 0.47, w: 0.8, h: 0.1 }, 0.03, mix(navy, "#000000", 0.55));
  for (const side of [-1, 1]) {
    const at = { x: side * 0.31, y: 0.24 };
    g.beginPath();
    g.arc(at.x, at.y, 0.09, 0, TURN);
    g.fillStyle = mix(navy, "#000000", 0.4);
    g.fill();
    g.beginPath();
    g.arc(at.x, at.y, 0.07, 0, TURN);
    g.fillStyle = mix(colors.agent, "#ffffff", 0.5 + 0.5 * lit);
    g.fill();
  }
  g.restore();
}

/** Two lights far away in a tunnel, which are a train. */
export const headlights = defineOpening({
  id: "metro/headlights",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const black = darkOf(shot);
    const white = mix(colors.agent, "#ffffff", 0.72);
    g.fillStyle = mix(black, "#000000", 0.4);
    g.fillRect(0, 0, width, height);
    // How far away it is. It gets larger by the same share every moment, as things do that come straight at somebody.
    const deep = 9 * (0.4 / 9) ** (part(p, -0.02, 1) ** 1.35);
    const r = short * 0.92;
    const shines = clamp(1.3 - deep / 12);
    const wall = (z: number): { at: Point; r: number } => ({ at: { x: c.x, y: c.y }, r: r / z });
    const rings = 26;
    for (let nth = 0; nth <= rings; nth++) {
      const z = 0.5 + nth * 0.62 - ((p * 2.4) % 0.62);
      if (z < 0.36) continue;
      const { at, r: wide } = wall(z);
      // The walls behind the train are not there to be seen, and those in front of it are lit by it.
      const ahead = deep - z;
      const light = ahead > 0 ? clamp(0.12 + 1.05 * shines * Math.exp(-ahead * 0.42)) : 0.05;
      const tone = mix(black, mix(colors.look, white, 0.45), light * 0.7);
      g.beginPath();
      g.arc(at.x, at.y, wide * 1.02, 0, TURN);
      g.fillStyle = mix(tone, "#000000", 0.35);
      g.fill();
      g.beginPath();
      g.arc(at.x, at.y, wide * 0.94, 0, TURN);
      g.fillStyle = tone;
      g.fill();
      g.beginPath();
      g.arc(at.x, at.y, wide * 0.9, 0, TURN);
      g.fillStyle = mix(black, "#000000", 0.3);
      g.fill();
      // A lamp on the wall, and cables along it.
      if ((nth + Math.floor((p * 2.4) / 0.62)) % 4 === 0) {
        const lamp = { x: at.x - wide * 0.79, y: at.y - wide * 0.4 };
        glow(g, lamp, wide * 0.3, colors.files[1] as string, 0.7);
        g.fillStyle = mix(colors.files[1] as string, "#ffffff", 0.5);
        g.fillRect(lamp.x - wide * 0.02, lamp.y - wide * 0.05, wide * 0.04, wide * 0.1);
      }
    }
    // The floor with its rails, which catch the light first.
    const at = (x: number, z: number): [number, number] => [c.x + (x * r) / z, c.y + (0.62 * r) / z];
    g.beginPath();
    for (const [x, z] of [[-0.66, 0.4], [0.66, 0.4], [0.66, 16], [-0.66, 16]] as const) g.lineTo(...at(x, z));
    g.closePath();
    g.fillStyle = mix(black, "#000000", 0.25);
    g.fill();
    for (let tie = 0; tie < 34; tie++) {
      const z = 0.44 + tie * 0.42 - ((p * 2.4) % 0.42);
      if (z < 0.4 || z > deep) continue;
      const light = clamp(shines * Math.exp(-(deep - z) * 0.4));
      g.beginPath();
      for (const [x, deeper] of [[-0.5, 0], [0.5, 0], [0.5, 0.12], [-0.5, 0.12]] as const) g.lineTo(...at(x, z + deeper));
      g.closePath();
      g.fillStyle = mix(black, white, 0.07 + 0.32 * light);
      g.fill();
    }
    for (const x of [-0.34, 0.34]) {
      g.beginPath();
      for (const [dx, z] of [[-0.022, 0.4], [0.022, 0.4], [0.022, Math.max(0.45, deep)], [-0.022, Math.max(0.45, deep)]] as const) g.lineTo(...at(x + dx, z));
      g.closePath();
      const rail = g.createLinearGradient(0, at(0, Math.max(0.45, deep))[1], 0, height);
      rail.addColorStop(0, white);
      rail.addColorStop(0.3, mix(black, white, 0.25 + 0.6 * shines));
      rail.addColorStop(1, mix(black, white, 0.12 + 0.75 * shines ** 3));
      g.fillStyle = rail;
      g.fill();
    }
    const w = (r * 1.12) / deep;
    const shake = { x: Math.sin(age * 47) * w * 0.008, y: Math.sin(age * 61) * w * 0.01 };
    g.save();
    g.translate(c.x + shake.x, c.y + shake.y + w * 0.02);
    front(g, shot, w, shines);
    g.restore();
    for (const side of [-1, 1]) {
      const lamp = { x: c.x + shake.x + side * w * 0.31, y: c.y + shake.y + w * 0.26 };
      glow(g, lamp, short * 0.16 + w * 0.85, white, 1.5);
      glow(g, lamp, short * 0.03 + w * 0.16, "#ffffff", 1.6);
      // Light that is stretched across, as in any lens.
      const flare = g.createLinearGradient(lamp.x - short * 0.7, 0, lamp.x + short * 0.7, 0);
      flare.addColorStop(0, fade(colors.look, 0));
      flare.addColorStop(0.5, fade(mix(colors.look, "#ffffff", 0.6), 0.55));
      flare.addColorStop(1, fade(colors.look, 0));
      g.fillStyle = flare;
      g.fillRect(lamp.x - short * 0.7, lamp.y - 2 - w * 0.008, short * 1.4, 4 + w * 0.016);
    }
    const over = part(p, 0.9, 1) ** 1.5;
    if (over > 0) {
      g.fillStyle = fade("#ffffff", over);
      g.fillRect(0, 0, width, height);
    }
    vignette(g, frame, c, "#000000", 0.6 * (1 - over));
  },
  affect: ({ p }) => ({ shake: 3 + 22 * p ** 3 }),
});

/** When the train stands still. */
const STANDS = 0.56;

/** A train comes in at full speed, stops right here, and its doors open. */
export const doors = defineOpening({
  id: "metro/doors",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const black = darkOf(shot);
    const warm = mix(colors.agent, "#ffffff", 0.72);
    const high = Math.min(area.h * 0.8, width * 1.35);
    const top = c.y - high * 0.5;
    const car = high * 2.5;
    const left = (1 - part(p, -0.25, STANDS)) ** 2;
    const speed = (1 - part(p, -0.25, STANDS));
    const shift = -left * car * 3.4;
    const opens = easeInOut(part(p, 0.66, 0.93));
    const blur = speed * high * 0.55;
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    // The tiles of the wall on the other side, above the train.
    g.fillStyle = mix(black, colors.look, 0.1);
    for (let tile = 0; tile < 60; tile++) for (const row of [0, 1, 2, 3]) g.fillRect(tile * high * 0.13 - 20, top - high * (0.1 + row * 0.07), high * 0.124, high * 0.062);
    const line = colors.files[0] as string;
    const body = g.createLinearGradient(0, top, 0, top + high);
    body.addColorStop(0, mix(start.ground, colors.panel, 0.42));
    body.addColorStop(0.1, mix(start.ground, "#ffffff", 0.15));
    body.addColorStop(0.62, mix(start.ground, colors.panel, 0.2));
    body.addColorStop(1, mix(start.ground, colors.panel, 0.62));
    g.fillStyle = body;
    g.fillRect(0, top, width, high);
    g.fillStyle = line;
    g.fillRect(0, top + high * 0.72, width, high * 0.07);
    g.fillStyle = colors.agent;
    g.fillRect(0, top + high * 0.79, width, high * 0.018);

    const lit = g.createLinearGradient(0, top + high * 0.14, 0, top + high * 0.6);
    lit.addColorStop(0, mix(warm, "#ffffff", 0.4));
    lit.addColorStop(1, mix(warm, colors.files[1] as string, 0.32));
    /** Something behind a window: a seat, a pole, or somebody who stands there. */
    const people = (key: number, x: number, w: number, y: number, h: number): void => {
      g.fillStyle = mix(colors.panel, line, 0.25);
      for (let nth = 0; nth < 3; nth++) {
        if (noise(key, nth + 40) < 0.42) continue;
        const at = x + w * (0.2 + 0.3 * nth);
        const tall = h * (0.5 + 0.16 * noise(key, nth + 50));
        g.beginPath();
        g.arc(at, y + h - tall, h * 0.095, 0, TURN);
        g.fill();
        rounded(g, { x: at - h * 0.15, y: y + h - tall + h * 0.12, w: h * 0.3, h: tall }, h * 0.1);
        g.fill();
      }
    };
    for (let nth = -5; nth <= 2; nth++) {
      const x = c.x + shift + nth * car;
      // A car from door to door: the one that stops here has its door in the middle of the frame.
      for (const [from, wide, isDoor] of [[-0.17, 0.34, true], [0.24, 0.24, false], [0.52, 0.24, false]] as const) {
        const [bx, bw] = [x + from * car, wide * car];
        if (bx > width + blur || bx + bw < -blur) continue;
        const y = top + high * 0.16;
        const h = high * (isDoor ? 0.8 : 0.42);
        if (!isDoor) {
          for (const [grow, alpha] of blur > 8 ? ([[1, 0.3], [0.6, 0.45], [0.2, 0.9]] as const) : ([[0, 1]] as const)) {
            g.globalAlpha = alpha;
            box(g, { x: bx - blur * grow, y, w: bw + blur * grow * 2, h }, high * 0.045, lit);
            g.globalAlpha = 1;
          }
          if (blur < high * 0.3) {
            g.save();
            rounded(g, { x: bx, y, w: bw, h }, high * 0.045);
            g.clip();
            g.globalAlpha = 1 - blur / (high * 0.3);
            people(nth * 10 + from * 100, bx, bw, y, h);
            g.restore();
          }
          continue;
        }
        const half = bw / 2;
        const gap = nth === 0 ? opens * half * 0.94 : 0;
        const edge = { x: bx - high * 0.025, y: y - high * 0.03, w: bw + high * 0.05, h: h + high * 0.06 };
        box(g, edge, high * 0.04, mix(colors.panel, start.ground, blur > high * 0.2 ? 0.55 : 0.25));
        // What is behind the doors: light, and nothing else yet.
        const inside = g.createRadialGradient(x, y + h * 0.45, 0, x, y + h * 0.45, h * 0.9);
        inside.addColorStop(0, "#ffffff");
        inside.addColorStop(1, mix(warm, colors.agent, 0.3));
        g.fillStyle = inside;
        g.fillRect(bx, y, bw, h);
        g.save();
        g.beginPath();
        g.rect(bx, y, bw, h);
        g.clip();
        for (const side of [-1, 1]) {
          const dx = side === -1 ? x - half - gap : x + gap;
          const leaf = g.createLinearGradient(dx, 0, dx + half, 0);
          leaf.addColorStop(0, mix(line, "#ffffff", side === 1 ? 0.28 : 0.1));
          leaf.addColorStop(1, mix(line, side === 1 ? "#000000" : "#ffffff", 0.1));
          g.fillStyle = leaf;
          g.fillRect(dx, y, half, h);
          box(g, { x: dx + half * 0.17, y: y + h * 0.08, w: half * 0.66, h: h * 0.46 }, high * 0.04, lit);
          g.fillStyle = mix(line, "#000000", 0.5);
          g.fillRect(side === -1 ? dx + half - high * 0.008 : dx, y, high * 0.008, h);
        }
        g.restore();
        if (gap > 0) glow(g, { x, y: y + h * 0.45 }, high * (0.4 + 0.9 * opens), warm, 1.4 * opens);
      }
      g.fillStyle = mix(colors.panel, "#000000", 0.4);
      g.fillRect(x + car * 0.815, top, high * 0.045, high);
    }
    if (blur > 6) {
      // Lines of speed over all of it.
      for (let streak = 0; streak < 46; streak++) {
        const y = top + high * noise(streak, 61);
        const long = high * (0.5 + 1.4 * noise(streak, 62));
        const x = ((((noise(streak, 63) * 3 - left * 9) % 3) + 3) % 3) * width * 0.6 - long;
        g.fillStyle = fade(streak % 3 ? "#ffffff" : line, 0.34 * clamp(speed * 1.6));
        g.fillRect(x, y, long, 2 + 5 * noise(streak, 64));
      }
    }
    // The platform, with the yellow line that nobody should step over.
    const ground = top + high * 1.02;
    g.fillStyle = mix(black, start.ground, 0.16);
    g.fillRect(0, ground, width, height - ground);
    g.fillStyle = mix(colors.agent, black, 0.15);
    g.fillRect(0, ground + high * 0.025, width, high * 0.045);
    if (opens > 0) {
      const spill = g.createLinearGradient(0, ground, 0, ground + high * 0.5);
      spill.addColorStop(0, fade(warm, 0.75 * opens));
      spill.addColorStop(1, fade(warm, 0));
      const half = 0.17 * car * opens;
      g.beginPath();
      g.moveTo(c.x - half, ground);
      g.lineTo(c.x + half, ground);
      g.lineTo(c.x + half * 2.1, height);
      g.lineTo(c.x - half * 2.1, height);
      g.closePath();
      g.fillStyle = spill;
      g.fill();
    }
    vignette(g, frame, c, black, 0.72);
  },
  affect: ({ p }) => ({ shake: 12 * (1 - part(p, 0, STANDS)), lens: { zoom: 1 + 0.35 * easeInOut(part(p, 0.68, 1.04)) } }),
});

/** The way that all lines take together, in lanes: corners of a path that only ever turns by half a right angle. */
const WAY: Point[] = [[-9, 0], [5, 0], [9, 4], [15, 4], [21, -2], [27, -2], [30, 1], [46, 1]].map(([x, y]) => ({ x: x as number, y: y as number }));

/** The same way, `off` to the side of it. */
function beside(off: number): Point[] {
  return WAY.map((corner, index) => {
    const [before, after] = [WAY[index - 1] ?? corner, WAY[index + 1] ?? corner];
    const [a, b] = [Math.atan2(corner.y - before.y, corner.x - before.x), Math.atan2(after.y - corner.y, after.x - corner.x)];
    const [from, to] = [index === 0 ? b : a, index === WAY.length - 1 ? a : b];
    const middle = (from + to) / 2;
    const long = off / Math.cos((to - from) / 2);
    return { x: corner.x - Math.sin(middle) * long, y: corner.y + Math.cos(middle) * long };
  });
}

/** All lines race side by side through the dark, around the same corners, into one station. */
export const race = defineOpening({
  id: "metro/race",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const black = mix(colors.panel, "#000000", 0.45);
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    const lanes = 8;
    const apartBy = 0.62;
    const station = 36;
    const runs = part(p, -0.08, 0.76);
    const lead = 1 + (station - 1) * (0.55 * runs + 0.45 * easeInOut(runs));
    const arrives = part(p, 0.74, 0.86);
    const back = easeInOut(part(p, 0.62, 1));
    /** How high the way is at some x. */
    const heightAt = (x: number): number => {
      for (const [index, b] of WAY.entries()) {
        const a = WAY[index - 1];
        if (a && x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
      }
      return (WAY.at(-1) as Point).y;
    };
    const look = Math.min(lead - 0.8, station);
    const eye = { x: look - (width > height ? 1.2 : 0.4) * (1 - back), y: (heightAt(look - 1) + heightAt(look) + heightAt(look + 1)) / 3 };
    const unit = (short / 8.4) * (1 - 0.12 * back);
    g.save();
    g.translate(c.x, c.y);
    g.rotate(-0.1 * (1 - back));
    g.scale(unit, unit);
    g.translate(-eye.x, -eye.y);
    // A faint grid, so that it can be seen how fast this is.
    g.beginPath();
    for (let x = Math.floor(eye.x - 14); x < eye.x + 14; x++) {
      g.moveTo(x, eye.y - 14);
      g.lineTo(x, eye.y + 14);
    }
    for (let y = Math.floor(eye.y - 14); y < eye.y + 14; y++) {
      g.moveTo(eye.x - 14, y);
      g.lineTo(eye.x + 14, y);
    }
    g.lineWidth = 0.018;
    g.strokeStyle = fade(colors.mutedOnPanel, 0.2);
    g.stroke();
    for (let lane = 0; lane < lanes; lane++) {
      const off = (lane - (lanes - 1) / 2) * apartBy;
      const corners = beside(off);
      const ends = Math.min(station, lead - 2.6 * noise(lane, 71) * (1 - part(p, 0.62, 0.78)) + 0.9 * Math.sin(p * 9 + lane * 2.1) * (1 - part(p, 0.6, 0.76)));
      const color = mix(colors.files[lane % 8] as string, "#ffffff", 0.16);
      const path = new Path2D();
      const points: Point[] = [];
      for (const [index, corner] of corners.entries()) {
        const before = corners[index - 1];
        if (corner.x <= ends || !before) points.push(corner);
        else {
          const k = (ends - before.x) / (corner.x - before.x);
          points.push({ x: ends, y: before.y + (corner.y - before.y) * k });
          break;
        }
      }
      path.moveTo((points[0] as Point).x, (points[0] as Point).y);
      for (let index = 1; index < points.length - 1; index++) {
        const [corner, after] = [points[index] as Point, points[index + 1] as Point];
        path.arcTo(corner.x, corner.y, after.x, after.y, Math.min(2.2, 2 * Math.hypot(after.x - corner.x, after.y - corner.y)));
      }
      const tip = points.at(-1) as Point;
      path.lineTo(tip.x, tip.y);
      g.lineJoin = "round";
      g.lineCap = "round";
      for (const [wide, tone] of [[0.9, fade(color, 0.1)], [0.42, color], [0.09, fade("#ffffff", 0.32)]] as const) {
        g.lineWidth = wide;
        g.strokeStyle = tone;
        g.stroke(path);
      }
      // Stops, which are passed without a halt.
      for (let stop = 0; stop < 9; stop++) {
        const x = 2 + stop * 3.9 + noise(lane, stop + 80) * 2.4;
        if (x > ends - 0.6 || x > station - 1.5 || noise(lane, stop + 90) < 0.35) continue;
        const spot = corners.reduce<Point | undefined>((found, b, index) => {
          const a = corners[index - 1];
          return found ?? (a && x >= a.x + 1.3 && x <= b.x - 1.3 ? { x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) } : undefined);
        }, undefined);
        if (!spot) continue;
        for (const [r, tone] of [[0.19, black], [0.13, colors.onPanel]] as const) {
          g.beginPath();
          g.arc(spot.x, spot.y, r * easeBack(part(ends - x, 0.6, 1.8)), 0, TURN);
          g.fillStyle = tone;
          g.fill();
        }
      }
      if (arrives < 1) {
        glow(g, tip, 1.5 * (1 - arrives), color, 1.3);
        g.beginPath();
        g.arc(tip.x, tip.y, 0.3 * (1 - arrives), 0, TURN);
        g.fillStyle = "#ffffff";
        g.fill();
      }
    }
    if (arrives > 0) {
      // The station where all of them change, which closes around the lines like a clasp.
      const tall = lanes * apartBy + 0.35;
      const at = { x: station, y: heightAt(station) };
      const k = easeBack(arrives);
      const after = part(p, 0.78, 1);
      glow(g, at, 6, colors.agent, 1.3 * (1 - after));
      box(g, { x: at.x - 0.62 * k, y: at.y - (tall / 2 + 0.25) * k, w: 1.24 * k, h: (tall + 0.5) * k }, 0.62, black);
      box(g, { x: at.x - 0.46 * k, y: at.y - (tall / 2 + 0.09) * k, w: 0.92 * k, h: (tall + 0.18) * k }, 0.46, colors.onPanel);
      for (let lane = 0; lane < lanes; lane++) {
        g.beginPath();
        g.arc(at.x, at.y + (lane - (lanes - 1) / 2) * apartBy * k, 0.2 * k, 0, TURN);
        g.fillStyle = colors.files[lane % 8] as string;
        g.fill();
      }
      ring(g, at, 2.5 + 9 * easeOut(after), 0.3 * (1 - after), fade(colors.agent, 1 - after));
    }
    g.restore();
    vignette(g, frame, c, mix(colors.panel, "#000000", 0.75), 0.7);
  },
  affect: ({ p }) => ({ shake: 14 * part(p, 0.76, 0.77) * (1 - part(p, 0.8, 1)) }),
});
