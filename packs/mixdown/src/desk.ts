import type { Box, Frame } from "@atogaki/stage";

/**
 * Where everything stands in the frame: track names at the left, the tape
 * next to them, and a deck with the hardware along the bottom. One unit of
 * the world is one pixel, so the same numbers serve the world and the
 * animations.
 */
export interface Desk {
  wide: boolean;
  /** Width of the column with the names of the tracks. The tape begins there. */
  names: number;
  /** Where the playhead comes to rest. From then on the tape moves past it. */
  rest: number;
  /** Lower edge of the tracks, without and with code in the lower half of a square frame. */
  floor: number;
  raised: number;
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

export function deskOf({ width, height }: Frame): Desk {
  const wide = width > height;
  const deck = height - 150;
  const middle = deck + 75;
  const dial = (x: number): Box => ({ x, y: deck + 22, w: 148, h: 106 });
  return {
    wide, deck,
    names: wide ? 300 : 236,
    rest: wide ? 1020 : 850,
    floor: deck - 22,
    raised: 488,
    display: wide ? { x: 330, y: deck + 20, w: 1220, h: 110 } : { x: 236, y: deck + 20, w: 652, h: 110 },
    reels: wide ? [{ x: 92, y: middle, r: 56 }, { x: 234, y: middle, r: 56 }] : [{ x: 66, y: middle, r: 44 }, { x: 170, y: middle, r: 44 }],
    dials: wide ? [dial(1580), dial(1744)] : [dial(908)],
  };
}

/** The part of the frame for code: the tape that is still empty, or the lower half of a square frame. */
export function boardOf(frame: Frame, inset: number): Box {
  const { wide, rest, floor, raised } = deskOf(frame);
  if (!wide) return { x: 36, y: raised + 22, w: frame.width - 72, h: floor - raised - 22 };
  const y = inset + HEADROOM;
  return { x: rest + 66, y, w: frame.width - 36 - rest - 66, h: floor - y };
}
