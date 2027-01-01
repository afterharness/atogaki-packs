# Contributing a pack

This page is about getting a pack into this repo. How to write one is explained at [atogaki.dev/packs](https://atogaki.dev/packs/). `atogaki pack guide` prints where the same guide is on your computer.

## Add your pack

1. [Install Atogaki](https://atogaki.dev/install/), fork this repo, and clone your fork.
2. Start a pack in a folder of its own. The name of the folder is the name of the pack: lowercase letters and digits, with single hyphens in between.

   ```sh
   atogaki pack new packs/my-pack
   ```

3. Write it, and test it until you like what you see:

   ```sh
   atogaki pack test packs/my-pack --stills pictures
   ```

4. Fill in `description`, `author`, and `license` in its `package.json`. They are shown in the gallery. Then add a `LICENSE` file with your name in it.
5. Check that it can be published, and try what others will get:

   ```sh
   atogaki pack build packs/my-pack --out dist
   atogaki pack install dist/my-pack-0.1.0.tgz
   atogaki plan latest --pack my-pack
   ```

6. Open a pull request, and fill in its template.

To change a pack that is here already, do the same from step 3, and raise its `version`. A published version never changes. If the pack is not yours, ask its author in the pull request.

## What a pack may use

- **Code** can only import `@atogaki/stage` and the pack's own files. People read and change the packs they install, so write it to be read, and do not minify it.
- **Fonts and recordings** are files in the pack, or npm paths of packages in this repo's `package.json`, such as `@fontsource/silkscreen`. Those are copied into the archive with their license. Their license has to allow that.
- **Size:** the archive can have up to 3 MB. Most have less than 0.1 MB.

## What happens to a pull request

GitHub builds the archive of every pack that you changed, installs it, and runs the pack test on it. The pictures and a preview are attached to that run, under **Artifacts**. If this is your first contribution, the run waits until a maintainer starts it.

Then a maintainer reviews it. A test cannot tell whether a pack is good, so this is what we look at:

- Can you tell what the agent is doing, without knowing the pack?
- Does it work in all three frame shapes, in a very short film, and with all text hidden?
- Is it different from the packs that are here?
- Is the code only there to draw?

Once it is merged, the pack is published by itself: anyone can install it with `atogaki pack install my-pack`, and it is in the [gallery](https://atogaki.dev/gallery/) a few minutes later.

## Working on this repo

Types, unit tests, and the scripts need Node 22.19 or newer, `ffmpeg`, and Atogaki's packages. `npm install` links those from a checkout of `atogaki` next to this one that is built, or else from your installation.

```sh
npm install
npm run check                 # types
npm test                      # unit tests
npm run build                 # the archives of all packs, in dist
node scripts/preview.mjs arcade    # the preview of one, in dist
```

A pack can have unit tests of its own in `packs/<name>/test`. They are optional, and are not published.

Pull requests are checked with the commit of Atogaki in `atogaki.ref`. Raise it when a pack needs something newer.
