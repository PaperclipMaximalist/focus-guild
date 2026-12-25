/** The guild's one great room: he comes in under a heap of worries, and this is where every quest is handed over and stamped. */

import * as THREE from 'three';
import { clamp, inOut, mix, outCubic, ramp, window01 } from './ease';
import { Engine } from './engine';
import { buildHall, HALL, noticeCloth } from './hall';
import { setLamp, setMood, shadowLight, type Mood } from './light';
import { crystalMaterial, lamp } from './materials';
import { guildRoom } from './metal';
import { COUNTER_LAMPS, dressRoom } from './dressing';
import type { V3 } from './parts';
import { blinks, CLOAKS, Hero, Receptionist, talking } from './people';
import { CUE, line } from './timeline';
import { levitation } from './spell';
import type { Tock } from './tock3d';
import { Kit, NOISE, toon } from './toon';

const WARM: Mood = { sun: [-0.62, 0.56, 0.42], sunCol: '#FFC27E', shade: '#5A4676', sky: '#7A5AA0', haze: '#4A2C62', hazeK: 0.014, indoors: true };
export const BALL: V3 = [0, 2.02, HALL.ball[2]];
export const SHE: V3 = [1.75, 0.42, -8.75];

/** The crystal ball: a small night with a crystal turning in it. */
function glass(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPow: { value: 0.4 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); vP=position; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime,uPow;
      void main(){ vec3 n=normalize(vN),v=normalize(vV); float f=1.-max(dot(n,v),0.); vec3 r=refract(-v,n,.72); vec2 q=r.xy*1.6+vP.xy*.4;
        float m=brush(q*2.2+vec2(uTime*.12,-uTime*.08)); float m2=brush(q*4.+m*2.-uTime*.1);
        vec3 c=mix(vec3(.10,.05,.30),vec3(.52,.16,.62),smoothstep(.3,.62,m)); c=mix(c,vec3(1.,.42,.74),smoothstep(.52,.74,m2)*.8); c+=step(.985,hash(floor((q+3.)*46.)))*.8;
        // The crystal inside.
        vec2 p=vP.xy; float a=abs(p.x)*1.9+abs(p.y)*.9; float cr=smoothstep(.36,.33,a); float side=step(0.,p.x+p.y*.12*sin(uTime)); c=mix(c,mix(vec3(1.,.72,.88),vec3(.86,.22,.60),side),cr*.92);
        c*=.75+uPow*.9; c+=vec3(1.,.55,.85)*pow(f,3.)*(.5+uPow*1.4); float s=pow(max(dot(reflect(-v,n),normalize(vec3(-.45,.7,.55))),0.),40.); c+=vec3(1.)*step(.4,s)*.9;
        gl_FragColor=vec4(c,1.); }`,
  });
}

/** Where he is while he still carries everything. */
export function carrierAt(t: number): V3 {
  const walk = inOut(ramp(t, CUE.room, CUE.room + 3.0)), reach = ramp(t, CUE.touch - 0.9, CUE.touch + 0.1);
  return [mix(0, -1.35, walk) + reach * 0.45, 0, mix(6.4, -4.7, walk) - reach * 0.55];
}

export function buildRoom(quality: 'high' | 'low', tock: Tock) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1A1244');
  const paint = toon(), crystal = crystalMaterial(1.15);
  scene.add(buildHall(paint, crystal));
  const engine = new Engine(paint, HALL.engine[2]);
  engine.group.position.set(...(HALL.engine as [number, number, number]));
  scene.add(engine.group);
  shadowLight(scene, WARM, [0, 0, -5], 20, quality === 'high' ? 4096 : 2048);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 4.3), new THREE.MeshBasicMaterial({ map: noticeCloth() }));
  board.position.set(-12.3, 3.2, -7);
  board.rotation.y = Math.PI / 2;
  scene.add(board);

  const orb = new THREE.Group();
  const glassM = glass();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.66, 48, 36), glassM);
  const stand = new THREE.Group();
  // Four brass claws on a turned foot, with a stone in every knuckle.
  const cast = new Kit(), stones = new Kit(cast);
  for (const [r, h, y] of [[0.62, 0.07, -0.86], [0.54, 0.06, -0.8], [0.4, 0.1, -0.72]] as const) cast.add(new THREE.CylinderGeometry(r * 0.94, r, h, 28), '#B07A34', 'metal', [0, y, 0], [0, 0, 0], [1, 1, 1], true);
  cast.add(new THREE.TorusGeometry(0.47, 0.05, 8, 36), '#D9A24A', 'metal', [0, -0.5, 0], [Math.PI / 2, 0, 0], [1, 1, 1], true);
  for (let i = 0; i < 18; i += 1) cast.add(new THREE.SphereGeometry(0.028, 6, 5), '#F2C470', 'metal', [Math.sin((i / 18) * Math.PI * 2) * 0.58, -0.8, Math.cos((i / 18) * Math.PI * 2) * 0.58], [0, 0, 0], [1, 1, 1], true);
  for (let i = 0; i < 4; i += 1) cast.at([0, 0, 0], (i / 4) * Math.PI * 2 + Math.PI / 8, () => {
    const c = new THREE.CatmullRomCurve3([[0.3, -0.76, 0], [0.58, -0.66, 0], [0.7, -0.36, 0], [0.71, -0.02, 0], [0.62, 0.2, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    cast.add(new THREE.TubeGeometry(c, 18, 0.045, 8), '#D9A24A', 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); cast.add(new THREE.SphereGeometry(0.062, 10, 8), '#F2C470', 'metal', [0.62, 0.2, 0], [0, 0, 0], [1, 1, 1], true); cast.add(new THREE.SphereGeometry(0.075, 10, 8), '#D9A24A', 'metal', [0.71, -0.34, 0], [0, 0, 0], [1, 1, 1], true);
    stones.add(new THREE.OctahedronGeometry(0.055), '#FFFFFF', 'glow', [0.785, -0.34, 0]);
  });
  const jewels = stones.mesh(crystal);
  jewels.castShadow = false;
  stand.add(cast.mesh(paint), jewels);
  orb.add(ball, stand);
  orb.position.set(...(BALL as [number, number, number]));
  scene.add(orb);

  const hero = new Hero(), she = new Receptionist();
  scene.add(hero.root, she.root);
  const others = ([['red', [6.2, 0, 3.4], 2.6], ['blue', [8.8, 0, 3.1], 3.6], ['cream', [-6.4, 0, 5.2], 2.2], ['plum', [-9.7, 0, -5.4], -1.6], ['blue', [-9.3, 0, -8.6], -1.4], ['red', [7.8, 0, -2.4], 3.0]] as const).map(([c, at, turn], i) => {
    const h = new Hero(CLOAKS[c]);
    h.wear({ pack: i % 3 === 0, badge: true, eyes: i % 2 ? 'happy' : 'open' });
    scene.add(h.root);
    return { h, at: at as V3, turn };
  });
  // The letter, folded and sent; and a library book with a temper.
  const bird = new THREE.Group();
  const fold = new Kit();
  for (const w of [-1, 1]) { const g = new THREE.BufferGeometry(); const v = [0, 0, 0.62, w * 0.46, 0.12, -0.42, 0, 0, -0.4, 0, 0, 0.62, 0, 0, -0.4, 0, -0.2, -0.36]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals(); fold.add(g, w > 0 ? '#FFF6E2' : '#EBDCC0', 'plain'); }
  bird.add(fold.mesh(toon({ side: THREE.DoubleSide })));
  const book = new THREE.Group(), jaw = new THREE.Group();
  const lower = new Kit(), upper = new Kit();
  for (const [k, s] of [[lower, 1], [upper, -1]] as const) {
    k.box(1.0, 0.07, 0.74, '#8E3B52', 'cloth', [0, 0, 0.37]); k.box(0.92, 0.13, 0.66, '#F3E6CC', 'plain', [0, 0.1 * s, 0.36]);
    for (let i = 0; i < 6; i += 1) k.add(new THREE.ConeGeometry(0.055, 0.15, 4), '#FFFFFF', 'plain', [-0.38 + i * 0.152, 0.2 * s, 0.68], [s > 0 ? 0 : Math.PI, 0, 0]);
  }
  for (const s of [-1, 1]) { upper.add(new THREE.SphereGeometry(0.1, 14, 10), '#FFFFFF', 'plain', [s * 0.22, 0.1, 0.5], [0, 0, 0], [1, 1, 1], true); upper.add(new THREE.SphereGeometry(0.05, 10, 8), '#1A0B38', 'plain', [s * 0.21, 0.12, 0.585], [0, 0, 0], [1, 1, 1], true); }
  jaw.add(upper.mesh(paint));
  book.add(lower.mesh(paint), jaw);
  scene.add(bird, book);
  const things = dressRoom(paint, toon({ sway: 1, side: THREE.DoubleSide }), quality);
  scene.add(things.group);

  const spell = levitation(paint);
  scene.add(spell.group);

  const lights = guildRoom();
  const said = ['r1', 'r2', 'r3'].map(line);

  const update = (t: number) => {
    const wake = t >= CUE.engine ? 1 : 0;
    const jam = window01(t, CUE.late + 1.4, CUE.replan, 0.6, 0.3);
    setMood(WARM, 0, lights);
    scene.add(tock.root);
    // The machine idles; it runs when it is given a day; it stops dead with a slime in it.
    // Awake, it keeps time with the music: a stamp on every other beat, from the bar it starts on.
    const idle = wake ? 48 : Math.min(t, CUE.engine) * 0.22;
    const ran = wake ? Math.min(t, CUE.late + 1.7) - CUE.engine : 0;
    const shudder = jam * Math.sin(t * 46) * 0.03;
    const again = t > CUE.replan ? t - CUE.replan + outCubic(ramp(t, CUE.replan, CUE.replan + 1.2)) * 4.8 : 0;
    const power = (0.4 + 0.45 * window01(t, CUE.room, 77.4, 0.1, 0.5) + wake * 0.6 * ramp(t, CUE.engine, CUE.engine + 1.2)) * (1 - jam * 0.92);
    engine.set(idle + ran + shudder + again, power, t);
    const touch = window01(t, CUE.touch - 0.2, CUE.ball + 0.4, 2.2, 0.3);
    glassM.uniforms.uTime!.value = t;
    glassM.uniforms.uPow!.value = 0.35 + touch * 1.6 + (wake ? 0.12 * power : 0) + Math.sin(t * 2.4) * 0.06;
    ball.rotation.y = t * 0.1;
    const flicker = 1 + Math.sin(t * 9) * 0.03 + Math.sin(t * 5.3) * 0.04, dim = 1 - jam * 0.45;
    setLamp(0, [-6.4, 8.2, -1], '#FFA04A', 0.85 * dim);
    setLamp(1, [6.4, 8.2, -1], '#FFA04A', 0.85 * dim);
    setLamp(2, [3.5, 7.7, -12.2], '#FF5CB4', 0.35 + 1.5 * power);
    const lift = spell.glow(t, CUE.exam);
    spell.set(t, CUE.exam, [0, 0, 0]);
    if (lift > 0) setLamp(3, [0, 0.4, 1.2], '#FF8AE0', lift * 2.4); else setLamp(3, [0, 2.6, -6.2], '#FF7AD0', 0.3 + touch * 2.6);
    setLamp(4, [COUNTER_LAMPS[0]![0], COUNTER_LAMPS[0]![1], COUNTER_LAMPS[0]![2] + 0.3], '#FFA850', 0.55 * flicker * dim);
    setLamp(5, [COUNTER_LAMPS[1]![0], COUNTER_LAMPS[1]![1], COUNTER_LAMPS[1]![2] + 0.3], '#FFA850', 0.42 * flicker * dim);
    // The furnace, low down on the left of the machine, and the works lit from inside.
    setLamp(6, [-4.6, 2.2, -11.0], '#FF8A3A', (0.5 + 0.75 * power) * (1 + Math.sin(t * 7) * 0.08));
    setLamp(7, [-7.4, 10.6, -10.8], '#FFB060', 0.4 + 0.8 * power);
    lamp.uMist.value.set('#C98AA8');
    lamp.uMistK.value = 0.004;
    things.set(t);
    others.forEach(({ h, at, turn }, i) => h.pose({ at, turn: turn + Math.sin(t * 0.6 + i * 2) * 0.12, squash: Math.sin(t * 2 + i) * 0.012, look: Math.sin(t * 0.5 + i * 1.7) * 0.3, right: [i % 2 ? 0.9 + Math.sin(t * 3 + i) * 0.25 : 0, 0.2] }));

    // She stands behind the counter and does the talking.
    const now = said.find((l) => t >= l.at && t < l.at + l.dur);
    const mouth = now ? talking(t, now.at, now.dur) : 0;
    const hi = window01(t, CUE.room + 0.3, line('r2').at - 0.3, 0.3, 0.4), show = window01(t, line('r3').at + 0.5, CUE.ball, 0.4, 0.3), stamp = t >= CUE.book && t < CUE.late;
    const beat = stamp ? clamp((t - CUE.book - 1.1) / 0.5) : 0;
    she.express(jam > 0.3 ? 'wow' : t > line('r2').at && t < line('r3').at ? 'wow' : stamp || t > CUE.replan + 1.2 ? 'happy' : 'smile', mouth, blinks(t, 1));
    she.pose({
      at: SHE, scale: 1.15, turn: -0.3 + show * -0.25, tilt: Math.sin(t * 1.1) * 0.04 + hi * 0.08, squash: Math.sin(t * 2.3) * 0.01, nod: mouth * 0.05,
      right: [mix(0.15 + show * 1.35, stamp ? 0.5 + Math.sin(beat * Math.PI) * 1.7 : 0.15, stamp ? 1 : 0), 0.2 + hi * (2.2 + Math.sin(t * 11) * 0.25) * (1 - show)],
      left: [0.2 + jam * 1.9, 0.2 + jam * 0.6],
    });

    // He shuffles in, gives up his load, and touches the ball.
    if (t < CUE.engine - 1) {
      const walk = inOut(ramp(t, CUE.room, CUE.room + 3.0));
      const reach = ramp(t, CUE.touch - 0.9, CUE.touch + 0.1);
      hero.wear({ eyes: t < line('r3').at ? 'worried' : 'wide' });
      hero.pose({ at: carrierAt(t), turn: Math.PI - 0.2 * walk - reach * 0.15, stride: walk < 1 ? walk * 5.5 : 0, squash: Math.sin(t * 2.2) * 0.012, lean: 0.1 * (1 - walk), right: [reach * 1.75, 0.15], look: walk * -0.2, scale: 1.1 });
    } else {
      const shock = jam, relief = ramp(t, CUE.replan + 0.6, CUE.replan + 1.4), breathe = Math.sin(t * 2.2) * 0.012;
      hero.wear({ pack: false, badge: true, eyes: shock > 0.4 ? 'worried' : t >= CUE.start && t < CUE.exam - 1.4 ? 'set' : (t >= CUE.start && t < CUE.late) || relief > 0.5 ? 'happy' : 'wide' });
      if (t >= CUE.start && t < CUE.exam) {
        // The letter: ten minutes at the end of the counter, and it is gone.
        const s = t - CUE.start, send = ramp(s, 1.7, 2.1);
        hero.pose({ at: [-2.7, 0, -5.6], turn: -2.55 + send * 1.5, scale: 1.1, nod: 0.2 * (1 - send), squash: breathe, right: [1.2 + (send > 0 ? send * 0.9 : Math.sin(s * 22) * 0.12), 0.1 + (send > 0 ? 0 : Math.cos(s * 19) * 0.1)], left: [0.9 * (1 - send), 0.1] });
      } else if (t >= CUE.exam && t < CUE.book) {
        // Off the ground, at last.
        const up = inOut(ramp(t, CUE.exam + 0.25, CUE.exam + 1.7));
        hero.pose({ at: [Math.sin(t * 2.3) * 0.12, up * 1.75 + Math.sin(t * 3) * 0.06 * up, 0], turn: 0.1 + Math.sin(t * 1.4) * 0.16, scale: 1.15, squash: breathe - 0.05 * up, tilt: Math.sin(t * 2.6) * 0.06, left: [0.3, 0.5 + up * 1.5 + Math.sin(t * 7) * 0.1], right: [0.3, 0.5 + up * 1.5 + Math.cos(t * 7) * 0.1] });
      } else if (t >= CUE.book && t < CUE.late) {
        hero.pose({ at: [-0.55, 0, -5.5], turn: Math.PI - 0.55, scale: 1.1, squash: breathe, right: [1.1, 0.1], left: [0.2, 0.2] });
      } else if (t >= CUE.replan + 2.2) {
        const cheer = ramp(t, CUE.desk - 1.5, CUE.desk - 1.2);
        hero.pose({ at: [-1.6, Math.abs(Math.sin(t * 5.2)) * 0.22 * cheer, -4.8], turn: 0.5, scale: 1.1, squash: breathe, tilt: 0.08 * window01(t, line('b9').at, line('t11').at + 0.4, 0.2, 0.3), look: 0.35 * (1 - cheer), left: [0.3 + cheer * 2, 0.25], right: [0.3 + cheer * 2, 0.25] });
      } else hero.pose({ at: [-1.5, 0, -4.7], turn: Math.PI - 0.35, scale: 1.1, nod: -0.22, squash: breathe });
    }
    const fly = t - CUE.start - 1.85;
    bird.visible = fly > 0 && t < CUE.exam;
    if (bird.visible) { bird.position.set(-2.4 + fly * 1.6, 2.1 + fly * 1.1 + Math.sin(fly * 5) * 0.16, -4.9 + fly * 1.4 - fly * fly * 1.5); bird.rotation.set(-0.35, 1.9 - fly * 0.3, Math.sin(fly * 9) * 0.35); }
    book.visible = t >= CUE.book - 0.1 && t < CUE.late;
    if (book.visible) {
      const s = t - CUE.book, calm = ramp(s, 1.35, 1.5), snap = Math.abs(Math.sin(s * 8)) * (1 - calm);
      book.position.set(0.72, 1.3 + Math.abs(Math.sin(s * 8 + 0.6)) * 0.2 * (1 - calm), -6.82); book.rotation.y = -0.15 + Math.sin(s * 5) * 0.2 * (1 - calm);
      jaw.position.y = 0.3; jaw.rotation.x = -snap * 0.75;
    }
  };
  return { scene, update, hero };
}

