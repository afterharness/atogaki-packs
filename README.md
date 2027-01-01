# `atogaki-packs`

Packs for [Atogaki](https://github.com/afterharness/atogaki), which turns a coding agent session into a short video. A pack decides how the video looks and sounds: its world, its animations, its colors and fonts, and its sounds.

See them all move in the [gallery](https://atogaki.dev/gallery/).

| Pack | |
| --- | --- |
| [`abyss`](packs/abyss) | A reef in the deep sea. Every file is a coral that a small submarine finds with its lamp, and the water gets brighter as the work goes on |
| [`arcade`](packs/arcade) | A side scrolling game. Files are blocks to hit, edits are obstacles and enemies, and a failing test lets the boss in |
| [`blueprint`](packs/blueprint) | A floor plan. Every file is a room, filled in line by line with pencil strokes and stamps |
| [`casefile`](packs/casefile) | A detective's corkboard under a lamp. Every file is a sheet pinned to it, the agent winds red string from one to the next, and in the end the case is solved |
| [`clockwork`](packs/clockwork) | The inside of a watch. Every file is a gear that turns the next one, edits cut teeth, and a failing test jams the whole train |
| [`downpour`](packs/downpour) | Green rain made of signs, over still water. It settles into a column for every file, and the sky clears as the work gets done |
| [`front-page`](packs/front-page) | A newspaper in the making. The prompt is the headline, every file is an article, and edits are set in type |
| [`graph`](packs/graph) | A living network. Every file is a node, the agent travels along the links between them, and new files sprout from where it was |
| [`hacker`](packs/hacker) | A vault of rings and pins, seen from above. The agent picks its way in, and a failing test locks everything down |
| [`metro`](packs/metro) | A transit map. Folders are lines, files are stations, and the agent is a train. A failing test closes the line |
| [`mixdown`](packs/mixdown) | A tape machine with a track for every file. The session is recorded as a song, and played back at the end |
| [`plain-terminal`](packs/plain-terminal) | A shell and nothing else. The session is one long transcript, and every line gets its answer at the end |
| [`terminal`](packs/terminal) | A code editor with a file tree, tabs, and a shell. Subagents get windows of their own |

## Use one

```sh
atogaki pack search                    # everything that is published
atogaki pack install arcade
atogaki plan latest --pack arcade
```

`arcade`, `blueprint`, and `terminal` come with Atogaki, so there is no need to install them, except for a newer version. The city, `core`, is a part of [Atogaki itself](https://github.com/afterharness/atogaki/tree/main/packages/pack-core).

Installed packs are in `~/.atogaki/packs`, as readable code. To make one your own, copy its folder, change its name in `package.json` and in the `id`s in its code, and use it by its path.

## Make one

A theme is one JSON file, and an animation is one function. The [guide](https://atogaki.dev/packs/) explains how to write a pack, and [CONTRIBUTING.md](CONTRIBUTING.md) how to get it in here.

## Is it safe?

A pack is code from someone else, so:

- A maintainer reviews every version before it is published, and `atogaki` checks that what it downloads is what was published.
- Installing a pack runs nothing. Its code only runs in the page that draws the video, in a browser without a network.
- A pack can only read files in its own folder.

`atogaki preview` is the exception: it opens the video in your own browser, where a pack is kept from the network by the page alone. If you find a way around any of this, please [report it privately](https://github.com/afterharness/atogaki-packs/security/advisories/new).

## License

The repo is under the [MIT License](LICENSE). Every pack has a license of its own in its folder, and so do the fonts that come with it.
