import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";

/** The cold opens: the tools at work, closer than the film ever gets to them, and what comes out of it. */

const TURN = Math.PI * 2;

/** A stable number from 0 to 1 for a pair of whole numbers. */
const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** Blue paper with its grid. `shift` and `zoom` move it along with what is drawn on it. */
function sheet(g: Brush, { frame: { width, height }, theme }: OpeningShot, at: Point, zoom = 1, turn = 0): void {
  const { start } = theme;
  const far = Math.hypot(width, height);
  g.fillStyle = mix(start.sky, "#000000", 0.22);
  g.fillRect(0, 0, width, height);
  g.save();
  g.translate(width / 2, height / 2);
  g.rotate(turn);
  for (const [every, alpha, thick] of [[36, 0.1, 1], [180, 0.24, 1.6]] as const) {
    const step = every * zoom;
    g.beginPath();
    for (let x = (((-at.x * zoom) % step) + step) % step - Math.ceil(far / step) * step; x < far; x += step) {
      g.moveTo(x, -far);
      g.lineTo(x, far);
    }
    for (let y = (((-at.y * zoom) % step) + step) % step - Math.ceil(far / step) * step; y < far; y += step) {
      g.moveTo(-far, y);
      g.lineTo(far, y);
    }
    g.lineWidth = thick;
    g.strokeStyle = fade(start.line, alpha);
    g.stroke();
  }
  g.restore();
}

/** A line of white pencil: a firm core in a little dust. */
function stroke(g: Brush, width: number, color: string, alpha = 1): void {
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = width * 2.6;
  g.strokeStyle = fade(color, 0.14 * alpha);
  g.stroke();
  g.lineWidth = width;
  g.strokeStyle = fade(color, 0.95 * alpha);
  g.stroke();
}

/** When the large circle is closed. */
const CLOSED = 0.52;

/**
 * A pair of compasses swings around and draws the circle that fills the frame.
 * As it closes, the whole construction springs up inside.
 */
export const compasses = defineOpening({
  id: "blueprint/compasses",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const r = Math.min(width, height) * 0.37;
    const swing = (0.36 + 0.64 * easeInOut(part(p, -0.08, CLOSED))) * TURN;
    const from = -Math.PI * 0.72;
    const turn = 0.12 - 0.16 * easeOut(p);
    const zoom = 1.16 - 0.12 * easeInOut(p);
    sheet(g, shot, { x: 0, y: 0 }, zoom, turn);
    g.translate(c.x, c.y);
    g.rotate(turn);
    g.scale(zoom, zoom);
    const ink = colors.onPanel;
    // What was there before: thin lines through the middle.
    g.beginPath();
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      g.moveTo(Math.cos(a) * r * 2.4, Math.sin(a) * r * 2.4);
      g.lineTo(-Math.cos(a) * r * 2.4, -Math.sin(a) * r * 2.4);
    }
    g.setLineDash([26, 10, 5, 10]);
    g.lineWidth = 1.6;
    g.strokeStyle = fade(start.line, 0.7);
    g.stroke();
    g.setLineDash([]);

    const grows = part(p, CLOSED, 0.9);
    if (grows > 0) {
      glow(g, { x: 0, y: 0 }, r * 1.7, colors.look, 0.7 * (1 - 0.5 * grows));
      const petals = 12;
      for (let petal = 0; petal < petals; petal++) {
        const own = easeOut(part(grows, (petal / petals) * 0.4, (petal / petals) * 0.4 + 0.5));
        if (own <= 0) continue;
        const a = from + (petal / petals) * TURN;
        g.beginPath();
        g.arc(Math.cos(a) * r, Math.sin(a) * r, r, a + Math.PI - (Math.PI / 3) * own, a + Math.PI + (Math.PI / 3) * own);
        stroke(g, 2.6, petal % 3 ? colors.look : ink, 0.85);
        g.beginPath();
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a) * r + (Math.cos(a + TURN * (5 / 12)) - Math.cos(a)) * r * own, Math.sin(a) * r + (Math.sin(a + TURN * (5 / 12)) - Math.sin(a)) * r * own);
        stroke(g, 2, colors.agent, 0.7);
      }
      for (const share of [0.27, 0.52]) {
        g.beginPath();
        g.arc(0, 0, r * share, from, from + TURN * easeOut(part(grows, 0.2, 0.7)));
        stroke(g, 3, ink);
      }
      const ring = easeOut(part(grows, 0, 0.6));
      g.beginPath();
      g.arc(0, 0, r * (1 + 0.5 * ring), 0, TURN);
      g.lineWidth = 10 * (1 - ring);
      g.strokeStyle = fade(colors.look, 1 - ring);
      if (ring < 1) g.stroke();
      for (let tick = 0; tick < 72; tick++) {
        const a = from + (tick / 72) * TURN;
        if (grows < (tick / 72) * 0.6) continue;
        const long = tick % 6 === 0 ? 0.09 : 0.045;
        g.beginPath();
        g.moveTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05);
        g.lineTo(Math.cos(a) * r * (1.05 + long), Math.sin(a) * r * (1.05 + long));
        stroke(g, 2, start.line);
      }
    }
    g.beginPath();
    g.arc(0, 0, r, from, from + swing);
    stroke(g, 8, ink);

    // The instrument, seen from above at a slant: its head stands over the middle between the two points.
    const lift = easeInOut(part(p, CLOSED + 0.02, 0.78));
    const a = from + swing;
    const away = lift * r * 2.6;
    const needle = { x: -away * 0.15, y: -away };
    const lead = { x: Math.cos(a) * r + away * 0.1, y: Math.sin(a) * r - away };
    const head = { x: (needle.x + lead.x) / 2 + r * 0.16, y: (needle.y + lead.y) / 2 - r * 0.86 };
    const leg = (to: Point, color: string): void => {
      const [dx, dy] = [to.x - head.x, to.y - head.y];
      const long = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [-dy / long, dx / long];
      g.beginPath();
      g.moveTo(head.x + nx * r * 0.045, head.y + ny * r * 0.045);
      g.lineTo(head.x + dx * 0.86 + nx * r * 0.022, head.y + dy * 0.86 + ny * r * 0.022);
      g.lineTo(to.x, to.y);
      g.lineTo(head.x + dx * 0.86 - nx * r * 0.022, head.y + dy * 0.86 - ny * r * 0.022);
      g.lineTo(head.x - nx * r * 0.045, head.y - ny * r * 0.045);
      g.closePath();
      const metal = g.createLinearGradient(head.x + nx * r * 0.05, head.y + ny * r * 0.05, head.x - nx * r * 0.05, head.y - ny * r * 0.05);
      metal.addColorStop(0, mix(color, "#ffffff", 0.55));
      metal.addColorStop(0.45, color);
      metal.addColorStop(1, mix(color, "#000000", 0.5));
      g.fillStyle = metal;
      g.fill();
    };
    if (lift < 1) {
      // Its shadow on the paper, which moves away from it as it is lifted.
      g.save();
      g.translate(r * (0.13 + lift * 0.5), r * (0.16 + lift * 1.5));
      g.beginPath();
      g.moveTo(needle.x, needle.y);
      g.lineTo(head.x, head.y + r * 0.3);
      g.lineTo(lead.x, lead.y);
      g.lineWidth = r * 0.06;
      g.lineJoin = "round";
      g.strokeStyle = fade("#000000", 0.24 * (1 - lift));
      g.stroke();
      g.restore();
      leg(needle, colors.mutedOnPanel);
      leg(lead, colors.agent);
      g.fillStyle = mix(colors.mutedOnPanel, "#ffffff", 0.4);
      g.beginPath();
      g.roundRect(head.x - r * 0.022, head.y - r * 0.2, r * 0.044, r * 0.2, 6);
      g.fill();
      g.beginPath();
      g.arc(head.x, head.y, r * 0.075, 0, TURN);
      g.fillStyle = colors.agent;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = mix(colors.agent, "#000000", 0.5);
      g.stroke();
      if (lift <= 0) glow(g, lead, r * 0.24, ink, 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    vignette(g, frame, c, mix(start.sky, "#000000", 0.55), 0.7);
  },
});

/** How many storeys the tower gets. */
const STOREYS = 15;

/** A tower is drafted from the ground up, storey by storey, while the sheet turns under it. */
export const tower = defineOpening({
  id: "blueprint/tower",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const built = (0.24 + 0.76 * easeInOut(part(p, 0, 0.88))) * STOREYS;
    const angle = 0.5 + 1.15 * p;
    const unit = Math.min(area.h / 8.6, width / 5.4) * (1.62 - 0.72 * easeInOut(p));
    const storey = 0.42;
    // The camera rises with the top, and backs off.
    const eye = built * storey * 0.56;
    const at = (x: number, y: number, z: number): Point => {
      const [rx, ry] = [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
      return { x: width / 2 + rx * unit, y: area.y + area.h * 0.56 + (ry * 0.42 - (z - eye)) * unit };
    };
    sheet(g, shot, { x: 0, y: -eye * 90 }, 0.9 + 0.2 * (1 - p));
    const line = (a: Point, b: Point, k: number): void => {
      g.moveTo(a.x, a.y);
      g.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
    };
    // The plan on the ground.
    g.beginPath();
    for (let step = -5; step <= 5; step++) {
      line(at(step * 0.6, -3, 0), at(step * 0.6, 3, 0), 1);
      line(at(-3, step * 0.6, 0), at(3, step * 0.6, 0), 1);
    }
    g.lineWidth = 1.5;
    g.strokeStyle = fade(start.line, 0.45);
    g.stroke();
    /** Half the width of the tower at a storey, which gets narrower in three steps. */
    const half = (level: number) => (level < 6 ? 1.05 : level < 11 ? 0.78 : 0.5);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    for (let level = 0; level < Math.min(STOREYS, Math.ceil(built)); level++) {
      const k = clamp(built - level);
      const w = half(level);
      const [low, high] = [level * storey, (level + 1) * storey];
      const fresh = clamp(1 - (built - level - 1) / 2.4);
      const color = mix(colors.onPanel, colors.agent, fresh);
      for (const [index, [x, y]] of corners.entries()) {
        const [nx, ny] = corners[(index + 1) % 4] as readonly [number, number];
        const [a, b, c, d] = [at(x * w, y * w, low), at(nx * w, ny * w, low), at(nx * w, ny * w, low + (high - low) * k), at(x * w, y * w, low + (high - low) * k)];
        const isFront = (a.y + b.y) / 2 > at(0, 0, low).y;
        if (isFront) {
          g.beginPath();
          for (const point of [a, b, c, d]) g.lineTo(point.x, point.y);
          g.closePath();
          g.fillStyle = fade(mix(start.ground, colors.look, 0.1 + (b.x > a.x ? 0.18 : 0)), 0.78 * k);
          g.fill();
          g.beginPath();
          for (let window = 1; window < 6; window++) {
            const s = window / 6;
            line({ x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }, { x: d.x + (c.x - d.x) * s, y: d.y + (c.y - d.y) * s }, k);
          }
          g.lineWidth = 1.6;
          g.strokeStyle = fade(colors.look, 0.55 * k);
          g.stroke();
        }
        g.beginPath();
        line(a, d, 1);
        line(d, c, k);
        stroke(g, isFront ? 3.4 : 1.6, color, isFront ? 1 : 0.3);
      }
    }
    const crown = part(p, 0.82, 0.95);
    if (crown > 0) {
      g.beginPath();
      for (const [x, y] of corners) line(at(x * 0.5, y * 0.5, STOREYS * storey), at(0, 0, STOREYS * storey + 0.9), easeOut(crown));
      line(at(0, 0, STOREYS * storey + 0.5), at(0, 0, STOREYS * storey + 1.8), crown);
      stroke(g, 3.4, colors.agent);
      glow(g, at(0, 0, STOREYS * storey + 0.9 + 0.9 * crown), unit * 1.1, colors.agent, 1.3 * crown);
    }
    // The line at which it is being drawn runs across the whole sheet, with its height marked at the side.
    const top = at(0, 0, Math.min(built, STOREYS) * storey);
    g.beginPath();
    line({ x: 0, y: top.y }, { x: width, y: top.y }, 1);
    g.setLineDash([22, 12]);
    g.lineWidth = 2;
    g.strokeStyle = fade(colors.agent, 0.7 * (1 - crown));
    g.stroke();
    g.setLineDash([]);
    const side = width / 2 - unit * 2;
    g.beginPath();
    line({ x: side, y: at(0, 0, 0).y }, { x: side, y: top.y }, 1);
    for (let level = 0; level <= built; level++) line({ x: side - 9, y: at(0, 0, level * storey).y }, { x: side + 9, y: at(0, 0, level * storey).y }, 1);
    g.lineWidth = 2;
    g.strokeStyle = fade(start.line, 0.9);
    g.stroke();
    vignette(g, frame, { x: width / 2, y: area.y + area.h * 0.5 }, mix(start.sky, "#000000", 0.55), 0.7);
  },
});

/** The way of the pencil: the walls of a house, room after room, without lifting it once. */
const WALLS: Point[] = [
  [0, 0], [6, 0], [6, 3], [9, 3], [9, 0], [14, 0], [14, 5], [11, 5], [11, 9], [14, 9], [14, 12], [8, 12], [8, 8], [5, 8], [5, 12], [0, 12], [0, 7], [3, 7], [3, 4], [0, 4], [0, 0],
].map(([x, y]) => ({ x: (x as number) - 7, y: (y as number) - 6 }));

const LENGTHS = WALLS.slice(1).map((to, index) => Math.hypot(to.x - (WALLS[index] as Point).x, to.y - (WALLS[index] as Point).y));
const ALL = LENGTHS.reduce((sum, long) => sum + long, 0);

/** The camera rides on the tip of a pencil along the walls of a plan, and then backs off to show the whole of it. */
export const pencil = defineOpening({
  id: "blueprint/pencil",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const drawn = (0.1 + 0.9 * easeInOut(part(p, -0.1, 0.8))) * ALL;
    const points: Point[] = [WALLS[0] as Point];
    let left = drawn;
    for (const [index, long] of LENGTHS.entries()) {
      const [a, b] = [WALLS[index] as Point, WALLS[index + 1] as Point];
      const k = clamp(left / long);
      points.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      left -= long;
      if (left <= 0) break;
    }
    const tip = points.at(-1) as Point;
    const back = easeInOut(part(p, 0.46, 0.94));
    const whole = Math.min(width / 17.5, area.h / 15);
    const zoom = (Math.min(width, height) / 4.6) * (1 - back) + whole * back;
    const turn = -0.22 * (1 - back);
    const eye = { x: tip.x * (1 - back), y: tip.y * (1 - back) };
    sheet(g, shot, { x: eye.x * 90, y: eye.y * 90 }, zoom / 90, turn);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    g.translate(c.x, c.y);
    g.rotate(turn);
    const at = (point: Point): Point => ({ x: (point.x - eye.x) * zoom, y: (point.y - eye.y) * zoom });
    // A faint plan of everything that is still to come.
    g.beginPath();
    for (const point of WALLS) g.lineTo(at(point).x, at(point).y);
    g.setLineDash([14, 14]);
    g.lineWidth = 2;
    g.strokeStyle = fade(start.line, 0.5);
    g.stroke();
    g.setLineDash([]);
    if (back > 0.55) {
      g.beginPath();
      for (const point of WALLS) g.lineTo(at(point).x, at(point).y);
      g.closePath();
      g.fillStyle = fade(colors.look, 0.16 * part(back, 0.55, 1));
      g.fill();
    }
    // The rooms follow by themselves, once the outer walls are closed: walls, and then doors.
    const rooms = part(p, 0.62, 0.9);
    if (rooms > 0) {
      const inner: [number, number, number, number][] = [[-1, -3, -1, 2], [-1, -1, 4, -1], [-4, -2, -1, -2], [-4, 1, 4, 1], [-2, 1, -2, 2], [4, -3, 4, -1], [-4, -6, -4, -2], [5, -6, 5, -3], [1, 1, 1, 2], [-5, 1, -5, 6], [4, 3, 4, 6]];
      g.beginPath();
      for (const [index, [x1, y1, x2, y2]] of inner.entries()) {
        const k = easeOut(part(rooms, index * 0.05, index * 0.05 + 0.4));
        const [a, b] = [at({ x: x1, y: y1 }), at({ x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k })];
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
      }
      stroke(g, Math.max(3, zoom * 0.045), colors.look);
      g.beginPath();
      for (const [index, [x, y, from]] of ([[-1, 0, 0], [2, -1, 2], [-3, 1, 3], [-5, 3, 1], [4, 4, 0], [5, -4, 2]] as const).entries()) {
        const k = easeOut(part(rooms, 0.4 + index * 0.05, 0.75 + index * 0.05));
        if (k <= 0) continue;
        const hinge = at({ x, y });
        g.moveTo(hinge.x, hinge.y);
        g.arc(hinge.x, hinge.y, zoom, (from * TURN) / 4, (from * TURN) / 4 + (TURN / 4) * k);
      }
      stroke(g, 2, colors.agent, 0.8);
    }
    g.beginPath();
    for (const point of points) g.lineTo(at(point).x, at(point).y);
    stroke(g, Math.max(5, zoom * 0.075), colors.onPanel);
    for (const point of points.slice(0, -1)) {
      const { x, y } = at(point);
      const s = Math.max(8, zoom * 0.09);
      g.beginPath();
      g.moveTo(x - s, y - s);
      g.lineTo(x + s, y + s);
      g.lineWidth = 3;
      g.strokeStyle = colors.agent;
      g.stroke();
    }
    const end = at(tip);
    const size = zoom * (0.95 - 0.1 * back);
    glow(g, end, size * 0.7, colors.agent, 0.9);
    // Dust of the lead.
    for (let grain = 0; grain < 34; grain++) {
      const old = (age * 2.6 + noise(grain, 4)) % 1;
      const a = noise(grain, Math.floor(age * 2.6 + noise(grain, 4))) * TURN;
      g.fillStyle = fade(colors.onPanel, 0.85 * (1 - old));
      g.fillRect(end.x + Math.cos(a) * size * 0.55 * old, end.y + Math.sin(a) * size * 0.4 * old, 4, 4);
    }
    if (back < 1) {
      g.save();
      g.translate(end.x, end.y);
      g.rotate(0.62 + 0.06 * Math.sin(age * 21));
      g.globalAlpha = 1 - part(back, 0.8, 1);
      const body = (from: number, to: number, w1: number, w2: number, color: string) => {
        const shade = g.createLinearGradient(-w2, 0, w2, 0);
        shade.addColorStop(0, mix(color, "#000000", 0.42));
        shade.addColorStop(0.34, mix(color, "#ffffff", 0.42));
        shade.addColorStop(0.36, color);
        shade.addColorStop(0.66, color);
        shade.addColorStop(0.68, mix(color, "#000000", 0.3));
        shade.addColorStop(1, mix(color, "#000000", 0.5));
        g.beginPath();
        g.moveTo(-w1, -from);
        g.lineTo(w1, -from);
        g.lineTo(w2, -to);
        g.lineTo(-w2, -to);
        g.closePath();
        g.fillStyle = shade;
        g.fill();
      };
      const s = size;
      g.save();
      g.translate(s * 0.3, s * 0.16);
      g.rotate(0.16);
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(-s * 0.16, -s * 7, s * 0.34, s * 6.6);
      g.restore();
      body(0, s * 0.2, 1.5, s * 0.055, mix(start.sky, "#000000", 0.3));
      body(s * 0.2, s * 0.62, s * 0.055, s * 0.19, "#e9c9a0");
      body(s * 0.6, s * 7, s * 0.19, s * 0.19, colors.agent);
      g.restore();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    vignette(g, frame, c, mix(start.sky, "#000000", 0.55), 0.7);
  },
});
