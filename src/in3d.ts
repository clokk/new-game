/**
 * The same stage before the show, in 3D: somebody to move, a shadow under them, stars to catch, text over it.
 * A 3D game begins here: make this the new src/main.ts and move what in3d.html has into index.html. A 2D game deletes both files.
 * See it with `npm run look -- in3d.html Space 500`.
 */
import { Atmosphere, ChaseCamera, Game3D, Input, Keys, Sculpt, Sound, splash, Sun, Time, TouchPad, ToyMaterial } from 'bonkjs/three';
import * as THREE from 'three';

const app = document.getElementById('app')!, score = document.getElementById('score')!, how = document.getElementById('how')!;
const game = new Game3D().init({ parent: app, fov: 45, far: 300, background: 0xff9d78, antialias: true });
const { scene, camera } = game, RIM = 13;

const sound = new Sound();
sound.register('hop', { wave: 'triangle', freq: 260, freqEnd: 620, duration: 0.16, volume: 0.35 });
sound.register('star', { wave: 'sine', freq: 780, freqEnd: 1560, duration: 0.22, volume: 0.35, jitter: 0.08 });

// ONE LIGHT FOR EVERYTHING. The atmosphere colours it, the sun throws its shadow, and every ToyMaterial stands in it
const atmos = new Atmosphere().set({ sunDir: new THREE.Vector3(-0.6, 0.75, 0.35), haze: new THREE.Color(0xff9d78), hazeSun: new THREE.Color(0xffc48a) });
const sun = new Sun(scene, atmos, { reach: 16 });
const toy = (color: number, gloss = 0.1) => new ToyMaterial(atmos, { color, surf: [gloss, 0, 1, 0] });
const put = (shape: THREE.BufferGeometry, look: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(shape, look); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
};

// the island: a flat top to stand on, and trees round its edge
put(new THREE.CylinderGeometry(RIM + 2, RIM - 2, 5, 56), toy(0x6fbf73), 0, -2.5);
put(new THREE.CylinderGeometry(RIM - 1.9, 2, 11, 40), toy(0x9a5b4f), 0, -10.4);
for (let i = 0; i < 13; i++) {
  const a = (i / 13) * Math.PI * 2 + 0.2, r = RIM + 0.6, size = 0.8 + ((i * 7) % 5) * 0.12, x = Math.sin(a) * r, z = Math.cos(a) * r;
  if (z < -RIM * 0.72) continue; // (the camera looks in from here)
  put(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 10), toy(0x7a4a3a), x, 0.7, z);
  put(new THREE.IcosahedronGeometry(1.15 * size, 3), toy(i % 3 ? 0x3f9d6b : 0xe8709a, 0.2), x, 1.4 + size, z);
}

// SOMEBODY, pressed out of clay: whatever is in one lump melts together. The way they face is +z
const clay = new Sculpt();
clay.lump({ k: 0.25, gloss: 0.35 }).egg('body', [0, 0.72, 0], [0.62, 0.72, 0.56], 0x4fb0f0).limb('body', [0.3, 0.2, 0], [0.32, 0.05, 0.16], 0.2, 0.17, 0x4fb0f0).limb('body', [-0.3, 0.2, 0], [-0.32, 0.05, 0.16], 0.2, 0.17, 0x4fb0f0);
clay.lump({ k: 0.02, gloss: 0.8 }).ball('body', [0.2, 0.92, 0.45], 0.15, 0xffffff).ball('body', [-0.2, 0.92, 0.45], 0.15, 0xffffff);
clay.lump({ k: 0.02, gloss: 1 }).ball('body', [0.2, 0.92, 0.55], 0.08, 0x15161a).ball('body', [-0.2, 0.92, 0.55], 0.08, 0x15161a);
const hero = put(clay.bake({ cell: 0.045 }).geometry, new ToyMaterial(atmos, { vertexColor: true, vertexSurf: true }));

const point = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5), Math.cos((i * Math.PI) / 5)).multiplyScalar(i % 2 ? 0.27 : 0.55)));
const star = put(new THREE.ExtrudeGeometry(point, { depth: 0.14, bevelSize: 0.07, bevelThickness: 0.07 }).center(), new ToyMaterial(atmos, { color: 0xffd043, surf: [0.6, 0.35, 1, 0] }));
const crumbs = Array.from({ length: 24 }, () => ({ mesh: put(new THREE.IcosahedronGeometry(0.11, 1), toy(0xffe08a), 0, -99), v: new THREE.Vector3(), life: 0 }));

const pad = new TouchPad({ parent: app, buttons: [{ key: Keys.Space, label: 'Hop' }] }); // seen only by those who touch
const me = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: Math.PI, squash: 0 }, goal = { x: 3, y: 1.9, z: 4 };
let caught = 0, next = 0, hop = false;

game.onFixedUpdate(() => {
  const dt = Time.fixedDeltaTime, ease = Math.min(1, dt * 11);
  // the camera looks along +z, and from behind +x is on the left
  let sx = -(pad.x || Input.getAxisRaw('horizontal')), sz = -(pad.y || Input.getAxisRaw('vertical')); const l = Math.max(1, Math.hypot(sx, sz)); sx /= l; sz /= l;
  me.vx += (sx * 7 - me.vx) * ease; me.vz += (sz * 7 - me.vz) * ease;
  me.x += me.vx * dt; me.z += me.vz * dt;
  const out = Math.hypot(me.x, me.z) / (RIM - 1); if (out > 1) { me.x /= out; me.z /= out; }
  if ((hop || Input.getKey(Keys.Space)) && me.y === 0) { me.vy = 9.5; me.squash = -0.25; sound.play('hop'); }
  hop = false;
  const up = me.y > 0; me.vy -= 26 * dt; me.y = Math.max(0, me.y + me.vy * dt);
  if (me.y === 0) { if (up) { me.squash = 0.3; burst(me.x, 0.1, me.z, 6); } me.vy = 0; }
  if (Math.hypot(me.x - goal.x, me.y + 0.7 - goal.y, me.z - goal.z) < 1.1) {
    sound.play('star'); burst(goal.x, goal.y, goal.z, 14); score.textContent = String(++caught); how.style.opacity = '0';
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * (RIM - 5); goal.x = Math.sin(a) * r; goal.z = Math.cos(a) * r;
  }
});

const view = new ChaseCamera(camera, { distance: 13, height: 1.6, shoulder: 0, fov: 45, follow: 5 }); view.pitch = 0.42;
game.onUpdate(() => {
  const dt = Time.deltaTime, t = Time.time;
  if (Input.getMouseButtonDown(0) && Input.inputMode !== 'touch') hop = true; // a click hops too
  if (Math.hypot(me.vx, me.vz) > 0.5) { const to = Math.atan2(me.vx, me.vz) - me.face; me.face += Math.atan2(Math.sin(to), Math.cos(to)) * (1 - Math.exp(-14 * dt)); }
  me.squash *= Math.exp(-9 * dt);
  hero.position.set(me.x, me.y, me.z); hero.rotation.y = me.face; const s = 1 - me.squash + Math.sin(t * 5) * 0.015; hero.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  star.position.set(goal.x, goal.y + Math.sin(t * 3) * 0.15, goal.z); star.rotation.y = t * 2;
  for (const c of crumbs) { if (c.life <= 0) continue; c.life -= dt; c.v.y -= 14 * dt; c.mesh.position.addScaledVector(c.v, dt); c.mesh.scale.setScalar(Math.max(0.001, c.life * 1.8)); }
});
const at = new THREE.Vector3();
game.onLateUpdate(() => { view.update(at.set(me.x, 0, me.z), Time.deltaTime); sun.follow(at); });

function burst(x: number, y: number, z: number, n: number) {
  for (let i = 0; i < n; i++) { const c = crumbs[next++ % crumbs.length], a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3; c.mesh.position.set(x, y, z); c.v.set(Math.cos(a) * v, 2 + Math.random() * 4, Math.sin(a) * v); c.life = 0.6; }
}
await game.warm();
await splash({ sound }); // the bonkjs logo, once a visit. Without this line it is gone
game.start();
