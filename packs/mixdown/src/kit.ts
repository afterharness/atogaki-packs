import { clamp, easeBack, easeInOut, easeOut, fade, measure, mix, panel, diff, part, rounded, shortName, tag, write, type Box, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { deskOf } from "./desk.js";
import { disc, line, paint, plate } from "./hardware.js";
import { Song } from "./song.js";

/** What the animations of this pack have in common. */

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/** The song, if this film happens in this pack's world. Its animations also have to work in others. */
export const songOf = (scene: Scene): Song | undefined => (scene.course instanceof Song ? scene.course : undefined);

/** The color of a file's folder. */
export const ownColor = ({ theme }: Scene, group: number): string => theme.colors.files[group % theme.colors.files.length] as string;

export const summary = (path: string, { added, removed }: { added: number; removed: number }): string => `${shortName(path)}  ${changes({ added, removed })}`;

export const changes = ({ added, removed }: { added: number; removed: number }): string =>
  `+${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;
