import { safeArea, type Box, type Frame } from "@atogaki/stage";

/**
 * Where everything stands in the frame: track names at the left, the tape
 * next to them, and a deck with the hardware along the bottom. In an upright
 * frame that is the bottom of the safe part, and the deck goes on below it.
 * One unit of
 * the world is one pixel, so the same numbers serve the world and the
 * animations.
 */
export interface Desk {
  wide: boolean;
  /** Width of the column with the names of the tracks. The tape begins there. */
  names: number;
  /** Where the playhead comes to rest. From then on the tape moves past it. */
  rest: number;
  /** Lower edge of the tracks. */
  floor: number;
  /** Upper edge of the deck. */
  deck: number;
  /** The window in the deck that shows the whole song, and every command. */
  display: Box;
  /** The middle of both reels, and their size. */
  reels: { x: number; y: number; r: number }[];
  /** The faces of the level meters. */
  dials: Box[];
}

/** Space between the top of the frame, or a team's overview, and the first track. The ruler is in it. */
export const HEADROOM = 66;

/** Middle of the ruler, counted from the same edge. */
export const RULER = 40;

export function deskOf({ width, height, safe }: Frame): Desk {
  const wide = width > height;
  const deck = safe.y + safe.h - 150;
  const middle = deck + 75;
  const dial = (x: number): Box => ({ x, y: deck + 22, w: 148, h: 106 });
  return {
    wide, deck,
    names: wide ? 300 : 256,
    rest: wide ? 1020 : 850,
    floor: deck - 22,
    display: wide ? { x: 330, y: deck + 20, w: 1220, h: 110 } : { x: 256, y: deck + 20, w: 632, h: 110 },
    reels: wide ? [{ x: 92, y: middle, r: 56 }, { x: 234, y: middle, r: 56 }] : [{ x: 70, y: middle, r: 45 }, { x: 178, y: middle, r: 45 }],
    dials: wide ? [dial(1580), dial(1744)] : [dial(908)],
  };
}

/** Lower edge of the tracks while there is code in the lower half of a frame that is not wide. Below the overview of a large team they keep some height. */
export const raisedOf = ({ width, height, safe }: Frame, inset: number): number => Math.max(width < height ? safe.y + 500 : 488, inset + HEADROOM + 216);

/** The part of the frame for code: the tape that is still empty, or the lower half of a frame that is not wide. */
export function boardOf(frame: Frame, inset: number): Box {
  const { wide, rest, floor } = deskOf(frame);
  const raised = raisedOf(frame, inset);
  if (!wide) return { ...safeArea(frame), y: raised + 22, h: floor - raised - 22 };
  const y = inset + HEADROOM;
  return { x: rest + 66, y, w: frame.width - 36 - rest - 66, h: floor - y };
}
