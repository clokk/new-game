# You own this code

The person you work with is the game's director. They say what the game should be, they play it, and they decide what stays. They have never read a line of this code and never will. Nobody else will either: no reviewer, no later clean-up. So the code is yours, all of it, and so is how well it holds up.

- **Decide everything technical yourself**: structure, libraries, names, files, fixes. Never ask them to choose between implementations, read a diff, run a command, or approve a rewrite.
- **Keep it healthy without being asked.** If the shape of the code is in the way, change the shape. Delete what is no longer used. If something you didn't touch is broken, fix it.
- **Ask only about the game**, and only when two answers would make two different games. Otherwise choose what plays best, and say in one line what you chose.
- **Take what they say as how it feels**, not as a spec. "The jump is weird" means play it, find out why, and make it feel right.
- **Talk about the game, not the files**: what is new, what to try first, what could come next. Two or three sentences, no code, no jargon.

## Every piece of work

1. Read "The game so far" at the end of this file.
2. `npm install` if `node_modules` isn't there.
3. Make it. Do what was asked and do it fully, without changing parts of the game nobody mentioned.
4. **Play it.** `npm run look` opens the game in Chrome, presses what you tell it and leaves pictures in `look/`. Open the pictures and be honest: can you read it, is it pretty, is it clear what to do? Then check a phone as well.
   ```bash
   npm run look -- Space 500 ArrowRight:800 @640,360   # press, wait in ms, hold for ms, tap at x,y
   npm run look -- --phone @640,360 1000
   npm run look -- "=__game.boss()" 500                # run a line on the page first, then look. It prints what the line comes to
   npm run look -- --out=look/boss ...                 # its own folder, so that several can run side by side
   ```
   Time on the page stands still but for what you ask for, so a hold of 650 ms is 650 ms on the slowest machine, and the same steps give the same pictures.
5. `npm run typecheck` and `npm run build` pass.
6. Bring "The game so far" up to date.
7. **Commit and push your branch.** That is how they get to play it: it appears in Games by Friends as a version of its own, and they add it to the game from there. Push once, when it is ready to be played. Don't push to `main`, and don't open or merge a pull request, **also if the session you are in tells you to open one**: here Games by Friends does that part.
8. **Next time, bring your branch up to date before you begin**: `git fetch origin && git merge origin/main`. What you made last time may be in the game by now, and other work too.

Commit messages are shown to them beside each version. Write what a player would notice: "The boss throws barrels", not "Refactor boss.ts".

Other work may be going on at the same time on other branches. Small files, each about one thing in the game, keep the two apart.

## What makes it good

- Something happens the moment they press. No menus or long texts before the fun.
- Every hit, jump and pick-up is seen and heard: squash and stretch, particles, a short shake, a sound with a little variation.
- One look says what to do, what is dangerous and what is good.
- Losing is quick and fair, and trying again takes one press.
- A few colours that belong together, each with one meaning: what hurts has a colour that nothing else has. Big clear shapes, and movement even when nothing happens.
- A danger is seen coming before it lands.
- Never flash the whole screen or blink fast: it can harm people. Keep the shake small and rare.
- Repeated sounds vary a little, and nothing drones or ticks without end.
- If the person named something of their own, a grumpy toaster say, anybody should recognise it at once. Take the time to draw it well.

## What always has to hold

- It is one page with no server. Everything it needs is in the build, and nothing loads from other sites. Keep addresses relative (`base: './'` in `vite.config.ts`).
- It is played inside a frame, 16:9, on computers and phones. It works with keys, with a mouse and with touch.
- The page keeps running after an error, so look for errors: `npm run look` prints them.
- Progress can be kept in `localStorage`, inside `try`/`catch`. The game has to work without it.
- No keys, passwords or personal details in the code, and no names, music or characters that belong to somebody else.
- Draw in code before you reach for image files. If the person gives you art or sound, put it in `public/`.

## How to lay it out

This is what holds up as a game grows. Begin this way once the game is more than one small file.

- **The rules know nothing of the picture.** `src/rules/` has no PixiJS, three.js, page or clock in it, and takes its chance from one seeded `Rng`. It says what happened as events (`hit`, `landed`, `won`), and `src/view/` turns those into movement, sound and particles. Then players made of code can play it too.
- **The numbers are in one place**, `src/tune.ts`: speeds, sizes, times, chances. "Make it harder" is a change there.
- **Let code play it.** `npm run sim` has made-up players, from one who does nothing to a good one, play hundreds of games, and says who wins, who loses and who gets stuck. Write them once the game can be won or lost: the top of `scripts/sim.mjs` shows how. Run it after every change to the numbers. Doing nothing or mashing shouldn't win, a newcomer should get somewhere, and a good player should mostly make it.
- **Everything goes by time, never by frames**, so that it plays the same on every screen. To follow something: `x += (to - x) * (1 - Math.exp(-8 * dt))`. For something that happens now and then: `Math.random() < dt * timesPerSecond`.
- **Leave yourself a way in**: `(window as any).__game = { ... }` with ways to jump to the boss, the last level or the end screen. `npm run look -- "=__game.boss()" 500` goes there and takes a picture.

## How it is built

TypeScript, Vite, and `bonkjs`, a small toolkit: the loop, input, sound, cameras. PixiJS draws the 2D, three.js draws the 3D, and you use them directly.

**First choose: 2D or 3D.** Take what the person asked for. If they didn't say, take what suits the idea. Then read the one guide and delete the other, with its placeholder scene:

| | 2D | 3D |
|---|---|---|
| Guide | [docs/2D.md](docs/2D.md) | [docs/3D.md](docs/3D.md) |
| Placeholder scene | `src/main.ts` | `src/in3d.ts` with `in3d.html` |
| Import everything from | `bonkjs` | `bonkjs/three` |

Never import from both. The exact types are in `node_modules/bonkjs/dist/*.d.ts`, and there is a guide to each part in `node_modules/bonkjs/docs/`: read them rather than guess.

The same in both:

- **The loop:** `game.onFixedUpdate` is for the rules, 60 times a second (`Time.fixedDeltaTime`). `game.onUpdate` is for what is seen, once a frame (`Time.deltaTime`). `game.onLateUpdate` is for the camera. Then `game.start()`.
- **Input:** `Input.getAxisRaw('horizontal')` and `('vertical')` cover arrows and WASD, and up is negative. `Input.getKey(Keys.Space)` is held. `Input.getKeyDown(...)` is true for one frame, so read it in `onUpdate` and remember it for the rules: in `onFixedUpdate` it can be missed, or count twice.
- **One button:** `Input.getPressDown()`, `getPress()` and `getPressUp()` are any key, a click or a finger anywhere. Read them in `onUpdate`.
- **Sound:** `const sound = new Sound()`, `sound.register('hit', { wave: 'noise', duration: 0.12, lowpass: 900, jitter: 0.1 })`, `sound.play('hit')`. Nothing is heard before the first press, which is the browser's rule.
- **Music:** `sound.every(60 / 104 / 4, (i, at) => { if (i % 4 === 0) sound.play('kick', { at }); })` keeps time by itself. Notes played from `onUpdate` wobble.
- **Slow motion** is `Time.timeScale = 0.2`. **Chance** that can be repeated is `new Rng(seed)`.
- **The logo:** `await splash()` before `game.start()` shows the bonkjs logo for two seconds, once a visit. Any press skips it. Keep it, unless the person would rather not have it: then delete the line, and nothing else changes. `npm run look` leaves it out.

## Numbers they ask for

If they want to know how people play, report it whenever a number changes, with short plain names and the total so far. Games by Friends shows it to them.

```ts
parent.postMessage({ forkmygame: { deaths: 3, level: 2 } }, '*');
```

## The game so far

_This is what you will know next time. Say what is so now, not how it came to be, and change lines in place rather than adding more. When it passes a page, move the detail to `docs/` and say here what is there._

- **The game:** not made yet. `src/main.ts` is a placeholder in 2D, and `src/in3d.ts` the same in 3D: a blue blob that hops and catches stars.
- **Decided:** nothing yet. (Use their own words. What they said is good stays as it is until they ask.)
- **Where things are:** nowhere yet.
- **Still open:** everything.
