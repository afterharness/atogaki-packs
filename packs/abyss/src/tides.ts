import { clamp, defineAnimation, easeInOut, easeOut, fade, keepInside, mix, part, pulse, safeBottom, tag, type AgentState, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { band } from "./growth.js";
import { bubble, burst, command, glowing, isCheck, known, mote, noise, pop, regrow, spread, tipsOf } from "./kit.js";
import { isReef } from "./reef.js";
import { offCode } from "./room.js";
import { blowAt, crack, hullOf, lampOf, vessel } from "./vessel.js";
import { passage, passerAt } from "./water.js";
import { besideName } from "./world.js";

/** Commands and the web: what goes through the whole sea at once. */

/** How high a growth stands among those that are known, from 0 at the bottom of the reef to 1 at the top. */
const heightAmong = (files: FileState[], file: FileState): number => {
  const all = files.map(({ view }) => view.y + view.h);
  const [low, high] = [Math.max(...all), Math.min(...all)];
  return low - high < 1 ? 0 : (low - file.view.y - file.view.h) / (low - high);
};

/** The growths closest to somebody. A command that checks nothing only stirs what is around the submarine. */
const around = (files: FileState[], agent: Point): FileState[] => {
  const far = ({ view }: FileState) => Math.hypot(view.x + view.w / 2 - agent.x, view.y + view.h / 2 - agent.y);
  return [...files].sort((a, b) => far(a) - far(b)).slice(0, 2);
};

/** A pass: once a year all corals of a reef let go of their seeds in the same hour. Light runs up the reef, and bright grains rise from every tip. */
export const spawning = defineAnimation<"run">({
  id: "abyss/spawning",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { p, out, scene, theme, agent, data } = shot;
      const { colors } = theme;
      const alpha = 1 - out;
      const check = isCheck(data.class);
      const all = known(scene);
      const files = check ? all : around(all, agent);
      const each = clamp(Math.round(150 / Math.max(1, files.length)), 5, 13);
      if (!check) burst(g, { x: agent.x, y: agent.y - hullOf(scene, agent) }, 12, 230, part(p, 0.34, 1), mix(scene.scenery.horizon, "#ffffff", 0.6), alpha, 5, 11);
      for (const file of files) {
        const from = 0.28 + 0.26 * heightAmong(files, file);
        const k = part(p, from, from + 0.24);
        if (k <= 0) continue;
        const own = colors.files[file.group % colors.files.length] as string;
        band(g, scene, file, -0.2 + 1.5 * easeInOut(k), 0.26, glowing(scene, check ? colors.good : colors.look, 0.5), 0.85 * alpha);
        const tips = spread(tipsOf(scene, file), each);
        for (const [index, tip] of tips.entries()) {
          const key = file.index * 29 + index;
          const late = from + 0.12 + 0.14 * noise(key, 1);
          const up = part(p, late, late + 0.5);
          if (up <= 0) continue;
          const high = (90 + 190 * noise(key, 2)) * easeOut(up);
          const at = { x: tip.x + Math.sin(scene.t * 1.6 + key) * 9 * up + (noise(key, 3) - 0.5) * 44 * up, y: tip.y - high };
          mote(g, at, (1.9 + 1.7 * noise(key, 4)) * Math.min(1, up * 8), index % 3 ? mix(own, "#ffffff", 0.45) : mix(colors.good, "#ffffff", 0.4), alpha * (1 - part(up, 0.7, 1)));
        }
      }
    });
    command(g, shot);
  },
});

/** A small check mark, as far as it has been drawn. */
function tick(g: Brush, at: Point, size: number, k: number, color: string): void {
  if (k <= 0) return;
  g.beginPath();
  g.moveTo(at.x - size * 0.5, at.y);
  g.lineTo(at.x - size * 0.12, at.y + size * 0.4);
  g.lineTo(at.x + size * 0.55, at.y - size * 0.42);
  g.setLineDash([size * 1.8 * k, size * 4]);
  g.lineWidth = Math.max(3, size * 0.24);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

/** A pass as daylight: a broad shaft of sun wanders over the reef, and whatever it touches is fine. */
export const daybreak = defineAnimation<"run">({
  id: "abyss/daybreak",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { p, out, scene, theme, agent, data, frame } = shot;
      const { colors } = theme;
      const alpha = 1 - out;
      const check = isCheck(data.class);
      const files = known(scene);
      const top = scene.inset * 0.9;
      const k = part(p, 0.22, 0.86);
      const show = Math.min(1, k * 6, (1 - k) * 5) * alpha;
      // Without a check it only comes down on the submarine.
      const head = check ? frame.width * (-0.08 + 1.3 * easeInOut(k)) : agent.x + 0.2 * (agent.y - top);
      const wide = check ? Math.min(frame.width * 0.17, 250) : 110;
      const lean = -0.2;
      const foot = (y: number) => head + lean * (y - top);
      const color = mix(mix(scene.scenery.line, colors.agent, 0.35), "#ffffff", 0.6);
      if (show > 0) {
        for (const [share, give] of [[1, 0.3], [0.55, 0.3]] as const) {
          const light = g.createLinearGradient(0, top, 0, frame.height);
          light.addColorStop(0, fade(color, give * show));
          light.addColorStop(0.7, fade(color, give * 0.5 * show));
          light.addColorStop(1, fade(color, 0));
          g.beginPath();
          g.moveTo(head - (wide * share) / 2, top);
          g.lineTo(head + (wide * share) / 2, top);
          g.lineTo(foot(frame.height) + wide * share * 0.9, frame.height);
          g.lineTo(foot(frame.height) - wide * share * 0.9, frame.height);
          g.closePath();
          g.fillStyle = light;
          g.fill();
        }
      }
      for (const file of check ? files : []) {
        const at = { x: file.view.x + file.view.w / 2, y: file.view.y };
        // When the light gets there, from how far it has come.
        const reached = clamp((head - (at.x - lean * (at.y - top))) / 260 + 0.25);
        if (reached <= 0) continue;
        band(g, scene, file, -0.1 + 1.3 * reached, 0.3, mix(colors.good, "#ffffff", 0.35), 0.75 * alpha * pulse(reached));
        const mark = besideName(scene, file) ?? { x: at.x, y: at.y - 26, clear: 1 };
        const own = part(reached, 0.3, 1) * alpha * mark.clear;
        if (own <= 0) continue;
        g.beginPath();
        g.arc(mark.x, mark.y, 15 * pop(part(reached, 0.3, 0.9)), 0, Math.PI * 2);
        g.fillStyle = fade(colors.panel, 0.7 * own);
        g.fill();
        tick(g, mark, 14, part(reached, 0.45, 1), fade(colors.good, own));
      }
    });
    command(g, shot);
  },
});

/** The files that a failure is about. */
const sick = (scene: Scene): FileState[] => scene.files.filter((file) => file.bad > 0.05);

/** What is sick glows in the color of trouble, twice, from the root to the sore tips. */
function ache(g: Brush, scene: Scene, color: string, p: number, alpha: number): void {
  for (const file of sick(scene)) {
    const beat = Math.max(pulse(part(p, 0.43, 0.66)), 0.75 * pulse(part(p, 0.64, 0.95)));
    g.save();
    g.globalAlpha *= 0.62 * beat * alpha;
    if (beat > 0.02) regrow(g, scene, file, () => ({ color: () => color }));
    g.restore();
    for (const [index, tip] of spread(tipsOf(scene, file), 12).entries()) mote(g, tip, (2.6 + 1.6 * beat) * part(p, 0.42 + 0.01 * index, 0.5 + 0.01 * index), color, 0.85 * alpha);
  }
}

/** A failure: the water presses in from all sides, the hull gives way for a moment, and air escapes. The glass keeps the crack. */
export const pressure = defineAnimation<"run">({
  id: "abyss/pressure",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { p, out, scene, theme, agent, frame } = shot;
      const { bad, panel } = theme.colors;
      const alpha = 1 - out;
      const hit = part(p, 0.4, 0.5);
      const [x, y] = [frame.width / 2, frame.height / 2];
      const weight = (0.35 * hit + 0.45 * pulse(part(p, 0.4, 0.72))) * (1 - part(p, 0.8, 1)) * alpha;
      if (weight > 0.01) {
        const far = Math.hypot(x, y);
        const dark = g.createRadialGradient(x, y, far * (0.62 - 0.2 * pulse(part(p, 0.4, 0.72))), x, y, far * 1.02);
        dark.addColorStop(0, fade(panel, 0));
        dark.addColorStop(1, fade(panel, weight));
        g.fillStyle = dark;
        g.fillRect(0, 0, frame.width, frame.height);
      }
      ache(g, scene, bad, p, alpha);
      const air = mix(scene.scenery.horizon, "#ffffff", 0.7);
      const r = hullOf(scene, agent);
      burst(g, { x: agent.x, y: agent.y - r * 0.6 }, 26, 330, part(p, 0.41, 1), air, alpha, 3, 15);
      // A little of it comes in through the crack, too.
      const blow = blowAt(scene);
      for (let index = 0; index < 7; index++) {
        const k = part(p, 0.44 + index * 0.05, 0.72 + index * 0.05);
        if (k > 0 && k < 1) bubble(g, { x: blow.x + Math.sin(k * 7 + index) * 9 - 8 * index, y: blow.y - 78 * k }, 3 + 3 * noise(index, 8), air, alpha * (1 - k));
      }
    });
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, 0.41, 0.43) * (1 - part(p, 0.45, 0.72)), dark: 0.16 * part(p, 0.42, 0.55) * (1 - part(p, 0.85, 1)) }),
});

/** A failure: the lamps go out. In the dark only the sore tips of what is sick can be seen, until the lamp comes back, weaker than before. */
export const blackout = defineAnimation<"run">({
  id: "abyss/blackout",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { p, out, scene, theme, agent, frame } = shot;
      const { bad, panel } = theme.colors;
      const alpha = 1 - out;
      const night = easeInOut(part(p, 0.38, 0.52)) * (1 - 0.45 * easeInOut(part(p, 0.72, 1))) * alpha;
      g.fillStyle = fade(mix(panel, scene.scenery.sky, 0.1), 0.66 * night);
      g.fillRect(0, 0, frame.width, frame.height);
      ache(g, scene, bad, p, alpha);
      crack(g, scene);
      // The lamp tries twice, slowly, as a filament does.
      const tries = 0.5 * pulse(part(p, 0.6, 0.74)) + 0.9 * easeInOut(part(p, 0.8, 1));
      const back = lampOf(scene) * (1 - night + night * tries);
      if (night > 0 && isReef(scene)) vessel(g, agent as AgentState, scene, back);
      burst(g, { x: agent.x, y: agent.y - hullOf(scene, agent) }, 9, 200, part(p, 0.44, 1), mix(scene.scenery.horizon, "#ffffff", 0.5), 0.7 * alpha, 11, 10);
    });
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 4 * part(p, 0.41, 0.43) * (1 - part(p, 0.45, 0.65)) }),
});

/** Waves of sound that travel from one place to another, as arcs across their way. */
function song(g: Brush, from: Point, to: Point, k: number, count: number, color: string, alpha: number): void {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const aim = Math.atan2(to.y - from.y, to.x - from.x);
  for (let wave = 0; wave < count; wave++) {
    const own = part(k, (wave / count) * 0.45, 0.55 + (wave / count) * 0.45);
    if (own <= 0 || own >= 1) continue;
    const radius = 46 + (far - 80) * own;
    const half = Math.min(0.5, 62 / radius + 0.05);
    g.beginPath();
    g.arc(from.x, from.y, radius, aim - half, aim + half);
    g.lineWidth = 4.4 * (1 - 0.45 * own);
    g.lineCap = "round";
    g.strokeStyle = fade(color, alpha * 0.9 * Math.min(1, own * 5, (1 - own) * 5));
    g.stroke();
  }
}

/** The side of the frame with more room, for what comes from outside: 1 for the right. It goes by where the submarine was when it asked, as it may leave before the answer is in. */
const freeSide = (scene: Scene, agent: AgentState, age: number): 1 | -1 => (scene.agentAt(agent.id, scene.t - age).x > scene.frame.width / 2 ? -1 : 1);

/** Somebody far away calls through the sea, and gets an answer. The first time it can be seen who it is. */
export const call = defineAnimation<"web">({
  id: "abyss/call",
  handles: "web",
  draw(g, { data, p, out, age, scene, theme, agent, frame }) {
    const color = glowing(scene, theme.colors.look, 0.45);
    const alpha = 1 - out;
    const k = passage(scene);
    const seen = k > 0.05 && k < 0.9;
    const way = freeSide(scene, agent, age);
    const top = Math.max(scene.inset + 130, frame.height * 0.25);
    const there = seen ? passerAt(scene) : { x: frame.width / 2 + way * frame.width * 0.44, y: top };
    const mouth = seen ? { x: there.x - Math.min(frame.width * 0.13, 210), y: there.y + 10 } : there;
    song(g, agent, mouth, part(p, 0.04, 0.5), 3, color, alpha);
    song(g, mouth, agent, part(p, 0.42, 1), 5, mix(color, theme.colors.agent, 0.25), alpha);
    tag(g, scene, data.host, { x: there.x, y: there.y + (seen ? 84 : 44) }, { size: 26, anchor: "top", alpha: part(p, 0.08, 0.24) * alpha });
  },
});

/** A cable comes in over the sea floor. The question runs out along it as light, and the answer comes back. */
export const cable = defineAnimation<"web">({
  id: "abyss/cable",
  handles: "web",
  draw(g, { data, p, out, age, scene, theme, agent, frame }) {
    const { look, agent: warm, panel } = theme.colors;
    const alpha = (1 - out) * part(p, 0, 0.08);
    const way = freeSide(scene, agent, age);
    const r = hullOf(scene, agent);
    const base = { x: frame.width / 2 + way * frame.width * 0.36, y: safeBottom(frame, 0) - frame.safe.h * 0.16 };
    const plug = { x: agent.x + way * r * 0.2, y: agent.y + r * 1.1 };
    const reach = easeInOut(part(p, 0.02, 0.3));
    const low = Math.max(base.y, plug.y) + 46;
    const point = (k: number): Point => {
      const [a, b, c, d] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
      const sway = Math.sin(scene.t * 1.2 + k * 4) * 7 * Math.sin(k * Math.PI);
      return { x: base.x * a + (base.x - way * 210) * b + plug.x * c + plug.x * d + sway, y: base.y * a + low * b + low * c + plug.y * d };
    };
    for (const [wide, color] of [[9, mix(panel, scene.scenery.sky, 0.25)], [4, mix(look, panel, 0.45)]] as const) {
      g.beginPath();
      for (let step = 0; step <= 44 * reach; step++) {
        const at = point(step / 44);
        step === 0 ? g.moveTo(at.x, at.y) : g.lineTo(at.x, at.y);
      }
      g.lineWidth = wide;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = fade(color, alpha);
      g.stroke();
    }
    for (const [from, back] of [[0.28, true], [0.35, true], [0.58, false], [0.64, false], [0.7, false]] as const) {
      const k = part(p, from, from + 0.24);
      if (k <= 0 || k >= 1) continue;
      for (let tail = 0; tail < 5; tail++) mote(g, point(clamp((back ? 1 - easeInOut(k) : easeInOut(k)) + (back ? 1 : -1) * tail * 0.014)), 5 - tail * 0.8, back ? warm : look, alpha * (1 - tail * 0.18));
    }
    // The station at the other end, half sunk into the sand.
    const lit = Math.max(pulse(part(p, 0.44, 0.66)), 0.25);
    g.beginPath();
    g.roundRect(base.x - 46, base.y - 34, 92, 74, [30, 30, 8, 8]);
    g.fillStyle = fade(mix(panel, look, 0.2), alpha);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = fade(mix(look, panel, 0.25), alpha);
    g.stroke();
    for (const side of [-1, 0, 1]) mote(g, { x: base.x + side * 21, y: base.y - 2 }, 3 + 2.4 * lit, look, alpha * (side === 0 ? 1 : 0.4 + 0.6 * lit));
    const box = keepInside(scene, { x: base.x - 150, y: base.y - 96, w: 300, h: 44 });
    tag(g, scene, data.host, { x: box.x + 150, y: box.y + 44 }, { size: 26, alpha: part(p, 0.08, 0.24) * alpha });
  },
});
