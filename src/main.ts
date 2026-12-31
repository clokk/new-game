/** The stage before the show: somebody to move, a hill to hop over, stars to catch. All of it is here to be replaced by the real game */
import { Game, Input, Keys, Particles, Sound, splash, Time } from 'bonkjs';
import { Container, FillGradient, Graphics } from 'pixi.js';

const W = 1280, H = 720, GROUND = 560;
const game = new Game();
const { canvas, world } = await game.init({ width: W, height: H, backgroundColor: 0x2a1152, scaleMode: 'fit' });
document.getElementById('app')!.appendChild(canvas);
canvas.tabIndex = 0;

const sound = new Sound();
sound.register('hop', { wave: 'triangle', freq: 260, freqEnd: 620, duration: 0.16, volume: 0.35 });
sound.register('star', { wave: 'sine', freq: 780, freqEnd: 1560, duration: 0.22, volume: 0.35, jitter: 0.08 });

// the sky, a sun, and hills that move at their own pace
world.sortableChildren = true;
const dusk = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: [{ offset: 0, color: 0x2a1152 }, { offset: 0.55, color: 0x8a3560 }, { offset: 1, color: 0xff8a5c }] });
const sky = new Graphics().rect(0, 0, W, GROUND).fill(dusk);
sky.circle(900, 380, 96).fill(0xffe8a3);
world.addChild(sky);
const hills = [0x6d2a63, 0x4a1d5e].map((color, layer) => {
  const g = new Graphics();
  for (let i = 0; i < 9; i++) g.ellipse(i * 320, GROUND + 60, 230, 190 - layer * 70 + (i % 2) * 40).fill(color);
  world.addChild(g);
  return g;
});
world.addChild(new Graphics().rect(0, GROUND, W, H - GROUND).fill(0x2b1340).rect(0, GROUND, W, 7).fill(0xffd08a));

const hero = new Container();
hero.addChild(new Graphics()
  .roundRect(-34, -72, 68, 72, 28).fill(0x6cc1f5)
  .circle(2, -44, 10).circle(26, -44, 10).fill(0xffffff)
  .circle(5, -43, 5).circle(29, -43, 5).fill(0x15161a));
hero.zIndex = 2;
world.addChild(hero);

const star = new Graphics().star(0, 0, 5, 24, 12).fill(0xffd043);
star.zIndex = 2;
world.addChild(star);
const sparks = new Particles(world, { zIndex: 3 });

const me = { x: 360, y: GROUND, vx: 0, vy: 0, squash: 0 };
const goal = { x: 760, y: 380 };
const touch = { x: 0, down: false, hop: false };
canvas.addEventListener('pointerdown', (e) => { touch.down = true; touch.hop = true; aim(e); canvas.focus(); });
canvas.addEventListener('pointermove', aim);
for (const over of ['pointerup', 'pointercancel']) addEventListener(over, () => { touch.down = false; });
function aim(e: PointerEvent) { const r = canvas.getBoundingClientRect(); touch.x = ((e.clientX - r.left) / r.width) * W; }

game.onFixedUpdate(() => {
  const dt = Time.fixedDeltaTime, key = Input.getAxisRaw('horizontal');
  const way = key || (touch.down && Math.abs(touch.x - me.x) > 30 ? Math.sign(touch.x - me.x) : 0);
  me.vx += (way * 460 - me.vx) * Math.min(1, dt * 11);
  me.x = Math.max(40, Math.min(W - 40, me.x + me.vx * dt));
  if ((Input.getKey(Keys.Space) || Input.getKey(Keys.ArrowUp) || Input.getKey(Keys.W) || touch.hop) && me.y >= GROUND) {
    me.vy = -980; me.y -= 1; me.squash = -0.25; sound.play('hop');
  }
  touch.hop = false;
  me.vy += 2500 * dt;
  const falling = me.y < GROUND;
  me.y = Math.min(GROUND, me.y + me.vy * dt);
  if (falling && me.y >= GROUND) { me.squash = 0.3; burst(me.x, GROUND, 0xffd08a, 8); }
  if (me.y >= GROUND) me.vy = 0;
  if (Math.hypot(me.x - goal.x, me.y - 40 - goal.y) < 62) {
    sound.play('star'); burst(goal.x, goal.y, 0xffd043, 22);
    goal.x = 120 + Math.random() * (W - 240); goal.y = 330 + Math.random() * 150;
  }
  sparks.update();
});

game.onUpdate(() => {
  const t = Time.time;
  me.squash *= Math.exp(-9 * Time.deltaTime);
  hero.position.set(me.x, me.y);
  hero.scale.set((me.vx < -20 ? -1 : 1) * (1 + me.squash), 1 - me.squash + Math.sin(t * 5) * 0.015);
  hero.rotation = me.vx * 0.00025;
  star.position.set(goal.x, goal.y + Math.sin(t * 3) * 8);
  star.rotation = Math.sin(t * 2) * 0.3;
  hills.forEach((g, i) => { g.x = -200 - (me.x / W) * (60 + i * 90); });
  sparks.render();
});

function burst(x: number, y: number, color: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 7;
    sparks.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 3 + Math.random() * 5, life: 34, maxLife: 34, color, blend: 'normal' });
  }
}
await splash({ sound }); // the bonkjs logo, once a visit. Without this line it is gone
game.start();
