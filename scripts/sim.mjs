/**
 * PLAYERS MADE OF CODE. `npm run sim` lets them play the rules hundreds of times, with no picture, and says who wins:
 *
 *   npm run sim              # 200 games each
 *   npm run sim -- 1000 boss # more games, and only the players with "boss" in their name
 *
 * It needs `src/rules/players.ts`, which you write once the game has rules. An example, for a game where `step` takes what is pressed:
 *
 *   import type { Rng } from 'bonkjs';                        // ('bonkjs/three' in 3D)
 *   import { Rules, type Pressed } from './rules';
 *
 *   // one new game. It needs `step(dt, pressed)`, and `over`: '' while it goes on, then 'won' or 'lost'
 *   export const begin = (rng: Rng) => new Rules(rng);
 *
 *   // each is made anew for every game, looks at the game 60 times a second, and says what they press
 *   const nothing: Pressed = { x: 0, jump: false };
 *   export const players = {
 *     'does nothing': () => () => nothing,
 *     'only mashes': (rng: Rng) => () => ({ x: 0, jump: rng.bool(0.1) }),
 *     'newcomer': (rng: Rng) => someone(rng, 0.45),            // answers late, and only to what can be seen on the screen
 *     'good player': (rng: Rng) => someone(rng, 0.2),
 *   };
 *
 *   // if you like: numbers to see the average of
 *   export const says = (g: Rules) => ({ score: g.score, wave: g.wave });
 *
 * People are slower than code. Give a player 0.2 s or more to answer, let them miss now and then, and don't let them know what the screen doesn't show.
 */
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/rules/players.ts', STEP = 1 / 60, LONGEST = 900 /* s of play */, PATIENCE = 50_000 /* ms for everything */;
if (!existsSync(FILE)) { console.error(`There is no ${FILE} yet. The top of scripts/sim.mjs shows what to put in it.`); process.exit(1); }

const said = process.argv.slice(2), count = Number(said.find((a) => Number(a) > 0) ?? 200), only = said.find((a) => !(Number(a) > 0)) ?? '';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let bad = 0;
try {
  const { Rng } = await vite.ssrLoadModule('bonkjs/three'), { begin, players, says } = await vite.ssrLoadModule(`/${FILE}`);
  const who = Object.entries(players).filter(([name]) => name.toLowerCase().includes(only.toLowerCase())), wide = Math.max(6, ...who.map(([n]) => n.length));
  if (!who.length) throw new Error(`no player has "${only}" in their name`);
  const table = who.map(([name, make]) => ({ name, make, won: 0, lost: 0, games: 0, time: 0, sum: {} })), begun = performance.now();
  // everybody plays the same games, one each in turn: if time runs out, all have played as many
  let seed = 0; for (; seed < count && performance.now() - begun < PATIENCE; seed++) for (const p of table) {
    const game = begin(new Rng(seed + 1)), press = p.make(new Rng(seed + 1e6)); let t = 0;
    while (!game.over && t < LONGEST) { game.step(STEP, press(game, STEP)); if (game.events) game.events.length = 0; t += STEP; }
    p.games++; p.time += t; if (game.over === 'won') p.won++; else if (game.over) p.lost++;
    for (const [k, v] of Object.entries(says?.(game) ?? {})) p.sum[k] = (p.sum[k] ?? 0) + Number(v);
  }
  const part = (n, of) => `${Math.round((n / of) * 100)}%`.padStart(5);
  console.log(`${seed} games each${seed < count ? ` (of ${count}: time ran out)` : ''}\n${'player'.padEnd(wide)}   wins  loses  never ends  seconds`);
  for (const p of table) {
    const open = p.games - p.won - p.lost; if (open) bad++;
    console.log(`${p.name.padEnd(wide)}  ${part(p.won, p.games)}  ${part(p.lost, p.games)}  ${part(open, p.games).padStart(10)}  ${String(Math.round(p.time / p.games)).padStart(7)}${Object.entries(p.sum).map(([k, v]) => `   ${k} ${(v / p.games).toFixed(1)}`).join('')}`);
  }
  if (bad) console.log(`"Never ends": still going after ${LONGEST / 60} minutes of play. Somebody may be stuck.`);
} catch (e) { vite.ssrFixStacktrace(e); console.error(e.stack); process.exitCode = 1; } finally { await vite.close(); }
