/** The levitation exam: a circle of runes lights up under him, and everything loose in the room comes up with him. */

import * as THREE from 'three';
import { outBack, ramp, rnd, TAU, window01 } from './ease';
import { lamp } from './materials';
import { Kit, NOISE } from './toon';

const LONG = 2.4;

export function levitation(paint: THREE.Material) {
  const group = new THREE.Group(), on = { value: 0 }, turn = { value: 0 };
  const shine = (vertex: string, fragment: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uOn: on, uTurn: turn, uTime: lamp.uTime }, vertexShader: vertex, fragmentShader: `${NOISE}\nvarying vec2 vP; uniform float uOn,uTurn,uTime;\n${fragment}`,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), shine('varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', /* glsl */ `
    float ring(float r,float at,float w){ return smoothstep(w,w*.3,abs(r-at)); }
    // Two squares laid across each other, as a line drawing.
    float star(vec2 p,float a,float at){ float c=cos(a),s=sin(a); p=mat2(c,-s,s,c)*p; vec2 q=abs(p); float d=max(q.x,q.y); return smoothstep(.012,.004,abs(d-at)); }
    void main(){ float r=length(vP),a=atan(vP.y,vP.x)/6.28318+.5; float drawn=step(a,uOn*1.02);
      float outer=fract(a+uTurn*.05),inner=fract(a-uTurn*.09); vec2 cell=vec2(outer*44.,(r-.80)/.115*3.); float rune=step(.42,hash(floor(cell)))*step(.16,fract(cell.x*3.))*step(.8,r)*step(r,.915)*step(.2,fract(outer*44.))*step(.18,fract(cell.y));
      float marks=smoothstep(.12,.05,abs(fract(inner*60.)-.5))*step(.63,r)*step(r,.69);
      float s=ring(r,.95,.012)+ring(r,.77,.008)+ring(r,.71,.006)+ring(r,.60,.01)+ring(r,.27,.008)+(star(vP,uTurn*.3,.43)+star(vP,uTurn*.3+.7854,.43))*step(r,.61)+rune*.8+marks*.7;
      vec3 c=mix(vec3(.55,.85,1.),vec3(1.,.50,.86),smoothstep(.2,.95,r)); gl_FragColor=vec4(c*(s*1.5*drawn+exp(-r*r*5.)*.5*uOn*smoothstep(1.,.8,r)),1.); }`));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 5.4, 64, 1, true), shine('varying vec2 vP; void main(){ vP=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', /* glsl */ `
    void main(){ float up=vP.y; float streak=pow(vnoise(vec2(vP.x*90.,up*1.2-uTime*1.4)),3.)*1.6+pow(vnoise(vec2(vP.x*34.+7.,up*.8-uTime*.8)),2.)*.6; float s=streak*pow(1.-up,1.8)*smoothstep(0.,.03,up); gl_FragColor=vec4(mix(vec3(1.,.46,.84),vec3(.52,.80,1.),up)*s*uOn*.5,1.); }`));
  wall.position.y = 2.7;
  group.add(disc, wall);

  const loose: THREE.Object3D[] = [];
  const thing = (build: (k: Kit) => void) => { const k = new Kit(); build(k); const m = k.mesh(paint); loose.push(m); group.add(m); };
  const tome = (c: string) => (k: Kit) => { k.box(0.62, 0.05, 0.46, c, 'cloth', [0, 0.09, 0]); k.box(0.62, 0.05, 0.46, c, 'cloth', [0, -0.09, 0]); k.box(0.05, 0.2, 0.46, c, 'cloth', [-0.3, 0, 0]); k.box(0.56, 0.13, 0.41, '#F3E6CC', 'plain', [0.02, 0, 0]); k.box(0.1, 0.02, 0.47, '#F2C470', 'metal', [0.12, 0.12, 0]); };
  const candle = (k: Kit) => { k.add(new THREE.CylinderGeometry(0.07, 0.075, 0.36, 12), '#FFF0D2', 'plain', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.CylinderGeometry(0.15, 0.11, 0.05, 16), '#D9A24A', 'metal', [0, -0.2, 0], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.SphereGeometry(0.055, 10, 8), '#FFD070', 'glow', [0, 0.27, 0], [0, 0, 0], [1, 1.9, 1], true); };
  const mug = (k: Kit) => { k.add(new THREE.CylinderGeometry(0.17, 0.15, 0.34, 16), '#9A5A34', 'plain', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); for (const y of [-0.11, 0.11]) k.add(new THREE.CylinderGeometry(0.182, 0.182, 0.045, 16), '#E2AC52', 'metal', [0, y, 0], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.TorusGeometry(0.11, 0.028, 8, 16), '#E2AC52', 'metal', [0.2, 0, 0], [0, 0, 0], [1, 1, 1], true); };
  for (let i = 0; i < 12; i += 1) thing(i % 3 === 0 ? tome(['#8E3B52', '#3E4C9A', '#3B7A70', '#7A4A9A'][i / 3]!) : i % 3 === 1 ? candle : mug);

  return {
    group,
    set(t: number, from: number, at: readonly [number, number, number]) {
      const s = t - from;
      group.visible = s >= 0 && s < LONG;
      if (!group.visible) return;
      group.position.set(...at);
      on.value = ramp(s, 0, 0.7);
      turn.value = s * 2;
      loose.forEach((m, i) => {
        const near = i % 2, a = (i / loose.length) * TAU + s * (near ? 0.55 : 0.4) + 0.5, r = near ? 1.75 : 2.55, up = outBack(ramp(s, 0.2 + rnd(i, 2) * 0.5, 1.5 + rnd(i, 3) * 0.6), 0.8);
        m.position.set(Math.cos(a) * r, 0.2 + up * (0.7 + rnd(i, 5) * 3.0) + Math.sin(t * 2.4 + i) * 0.07, Math.sin(a) * r * 0.8);
        m.rotation.set(up * (rnd(i, 7) - 0.5) * 0.9 + Math.sin(t * 1.7 + i) * 0.12, a + i, up * (rnd(i, 8) - 0.5) * 0.9);
      });
    },
    /** For the lamp that stands in for its light. */
    glow: (t: number, from: number) => window01(t, from + 0.1, from + LONG, 0.6, 0.05),
  };
}
