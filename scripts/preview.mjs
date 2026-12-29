/**
 * Makes the video and the picture that show a pack in the gallery, from an
 * invented session, so nobody's work is in them:
 *
 *   dist/arcade.mp4
 *   dist/arcade.jpg
 *
 * Takes the names of packs, or makes those of all.
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compose, render, sampleBoards } from "@atogaki/render";
import { schedule } from "@atogaki/schema";
import { packNames, ROOT } from "./packs.mjs";

/** Steps of the sample session that make a short story: a change, a failure, the fix, and helpers at work. */
const STORY = [0, 1, 5, 9, 12, 13, 14, 16, 17, 18, -1];

/** Where in the film the picture is from, as a share of the step that fixes the failure. */
const POSTER = { step: 4, at: 0.7 };

const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

const names = process.argv.length > 2 ? process.argv.slice(2) : await packNames();
await mkdir(join(ROOT, "dist"), { recursive: true });
for (const name of names) {
  const root = await mkdtemp(join(tmpdir(), "atogaki-preview-"));
  try {
    const { full } = sampleBoards(join(ROOT, "packs", name));
    const board = { ...full, steps: STORY.map((at) => full.steps.at(at)) };
    const film = join(root, "film.mp4");
    await render(await compose(board, { size: "16:9", dir: join(root, "film") }), { output: film });
    const { start, end } = schedule(board)[POSTER.step];
    ffmpeg("-i", film, "-vf", "scale=960:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(ROOT, "dist", `${name}.mp4`));
    ffmpeg("-ss", String(start + (end - start) * POSTER.at), "-i", film, "-vf", "scale=960:-2", "-frames:v", "1", "-q:v", "4", join(ROOT, "dist", `${name}.jpg`));
    console.log(`Made the preview of ${name}`);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
