# Contributing

Changes go into `main` through pull requests.

## Show visual changes

If a pull request changes what the game looks like (models, colours, effects,
the HUD, menus, the map), put screenshots in its description, so reviewers can
see the change without running it:

- Show the new look, and the old one next to it if that helps to compare.
- Take them in the running game (`cd game && npm run dev`), from where a player
  would normally see the change; add one from further away if it should be
  recognisable at a distance.
- For something that moves (an animation, a particle effect), add a short
  screen recording or GIF.
- To add an image, drag it into the description on GitHub. Images can also be
  pushed to a separate branch (not the pull request's branch) and linked as
  `https://raw.githubusercontent.com/keyboardDrummer/worldOfPlayers/<branch>/<file>.png`,
  so they stay out of the code.

## Try a pull request

Each open pull request from a branch in this repository gets a playable preview
at `https://keyboarddrummer.github.io/FlowersAndFelonies/pr/<number>/`. A
comment on the pull request has the link, and says which commit the preview
shows. The preview is rebuilt a few minutes after each push, once the tests
pass. The **Preview** check of the pull request says whether that is done:

- yellow: not updated yet, the preview still shows an earlier push;
- green: it shows the last push (*Details* opens it);
- red: it will not be updated, because the tests or the build failed.

The preview is removed when the pull request is closed. Pull requests from forks
get none.

## Adding things without getting in each other's way

Several features are usually being built at once. To keep them from
conflicting, a feature lives in files of its own, and only adds a line to a
list elsewhere:

- **A building**: `game/src/buildings/`, two files (its rules and texts, and its
  model), added to the lists in `index.ts` and `models.ts`.
- **A feature with rules of its own**: a file in `game/src/sim/rules/`, added in
  `rules/index.ts`. Its numbers, state, id counters, what guests are sent and
  what players can order all go in that file.
- **Lists have one item per line**, in alphabetical order where the order does
  not matter, so that two additions end up in different places. Add yours where
  it belongs, not at the end. `npm run format:imports` does this for imports,
  and a test checks it.

## Before opening a pull request

In `game/`:

```
npm test       # unit tests
npm run build  # type check and production build
```

The same checks run on every pull request.
