/**
 * What the machine is made of. Metal is mostly a mirror: it looks like metal
 * because of what it reflects and how it was finished, so there is a small dark
 * room with a few lights in it for everything to reflect, and three finishes
 * from watchmaking: brushed round, brushed in stripes, and left black from the forge.
 */

import * as THREE from 'three';
import { rnd } from './ease';
import { lamp } from './materials';
import { day, HOLE, lamps, mirror, NOISE, PANES } from './toon';

function room(paint: (x: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d')!;
  paint(x, 1024, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const glow = (x: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string, core = 0.25) => {
  for (const wrap of [-1024, 0, 1024]) {
    x.save(); x.translate(cx + wrap, cy); x.scale(rx, ry);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color); g.addColorStop(core, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  }
};

/** Across: 0 is behind the machine, 512 is the way it faces. Down: 0 is straight up. */
export const guildRoom = () => room((x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2A1530'); g.addColorStop(0.42, '#4A2340'); g.addColorStop(0.52, '#6A3038'); g.addColorStop(0.6, '#2A1230'); g.addColorStop(1, '#0C0618');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // Four tall windows on one side, their light cool at the edge; lamps on the other; the crystal's pink low down.
  for (let i = 0; i < 4; i += 1) { glow(x, 250 + i * 74, 170, 46, 120, 'rgba(255,190,120,.45)', 0); x.fillStyle = '#FFE9C4'; x.fillRect(236 + i * 74, 96, 26, 128); x.fillStyle = 'rgba(40,16,40,.8)'; x.fillRect(236 + i * 74, 152, 26, 5); }
  for (let i = 0; i < 9; i += 1) glow(x, 560 + i * 44, 190 + (i % 3) * 26, 26, 22, '#FFC46A', 0.2);
  glow(x, 620, 110, 120, 46, 'rgba(255,214,160,.8)', 0.1);
  glow(x, 512, 330, 190, 60, 'rgba(255,90,170,.55)', 0);
  glow(x, 60, 200, 110, 90, 'rgba(120,110,255,.5)', 0);
  for (let i = 0; i < 26; i += 1) { x.fillStyle = `rgba(16,6,24,${0.25 + rnd(i, 1) * 0.4})`; x.fillRect(rnd(i, 2) * w, 120 + rnd(i, 3) * 150, 6 + rnd(i, 4) * 22, 40 + rnd(i, 5) * 120); }
});

export const crystalRoom = () => room((x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0E0A2C'); g.addColorStop(0.3, '#2E1C74'); g.addColorStop(0.47, '#A83A98'); g.addColorStop(0.51, '#FFA0A8'); g.addColorStop(0.55, '#5A1E74'); g.addColorStop(1, '#0A0620');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i += 1) { const px = rnd(i, 1) * w, s = 20 + rnd(i, 2) * 74; x.fillStyle = ['#FF7DC0', '#FFD0EC', '#7A4AE8', '#2A1460', '#FF5CA8', '#9AD8FF'][i % 6]!; x.beginPath(); x.moveTo(px, 256 - s); x.lineTo(px + 9 + s * 0.14, 262); x.lineTo(px - 9 - s * 0.14, 262); x.fill(); }
  glow(x, 300, 80, 150, 60, 'rgba(255,240,255,.95)', 0.12); glow(x, 760, 130, 90, 90, 'rgba(120,210,255,.8)', 0.05); glow(x, 540, 60, 200, 30, 'rgba(255,190,230,.8)', 0.1);
});

const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute float kind;
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vKind; varying vec3 vObj; varying vec3 vObN; varying vec3 vSpoke;
void main(){
  vec4 p=vec4(position,1.); vec3 objectNormal=normal; vObj=position; vObN=normal; vec3 spoke=vec3(position.xy,0.);
  vCol=vec3(1.);
  #ifdef USE_COLOR
    vCol=color;
  #endif
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; objectNormal=mat3(instanceMatrix)*objectNormal; spoke=mat3(instanceMatrix)*spoke;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol*=instanceColor;
  #endif
  vKind=kind;
  vec4 worldPosition=modelMatrix*p; vec4 mvPosition=viewMatrix*worldPosition;
  vec3 transformedNormal=normalMatrix*objectNormal;
  vPos=worldPosition.xyz; vNor=normalize(mat3(modelMatrix)*objectNormal); vSpoke=mat3(modelMatrix)*spoke;
  gl_Position=projectionMatrix*mvPosition;
  #include <shadowmap_vertex>
}`;

/** kind: metal is polished and brushed, tile is a plate finished in stripes, stone is black iron, plain is enamel, skin is a jewel, glow is lit. */
const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${NOISE}
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vKind; varying vec3 vObj; varying vec3 vObN; varying vec3 vSpoke;
uniform vec3 uSun,uSunCol,uShade,uSky,uHaze; uniform float uHazeK,uTime,uDark,uGobo,uRound,uEnvPow,uDeep; uniform vec2 uDepth;
uniform vec3 uLampPos[8]; uniform vec3 uLampCol[8]; uniform float uLampPow[8]; uniform sampler2D uEnv; uniform vec3 uGlowPos,uGlowCol; uniform float uGlowPow;
${PANES}
${HOLE}
vec3 see(vec3 d,float lod){ return textureLod(uEnv,vec2(atan(d.x,-d.z)/6.28318+1.,asin(clamp(d.y,-1.,1.))/3.14159+.5),lod).rgb; }
void main(){
  if(hidden(vPos)) discard;
  vec3 n=normalize(vNor),v=normalize(cameraPosition-vPos); if(!gl_FrontFacing) n=-n; int k=int(vKind+.5);
  vec3 c=vCol; float rough=.30,metal=1.,amb=1.; vec3 along=vec3(0.); float spread=0.;
  float face=smoothstep(.75,.95,abs(vObN.z)); vec2 q=vObj.xy; float r=length(q); float px=length(fwidth(vPos)); float fine=1.-smoothstep(.006,.03,px);
  float dirt=brush(vPos.xy*1.7+vPos.z); float spot=brush(vPos.xy*7.+vPos.zx*3.);
  if(k==10){
    // Brushed on a lathe where it is round, straight where it is not.
    float line=uRound>.5?vnoise(vec2(r*150.,3.)):vnoise(vec2(vObj.y*120.,vObj.x*1.5));
    along=uRound>.5?normalize(vSpoke+vec3(1e-4)):vec3(0.,1.,0.); spread=mix(.05,.24,face); rough=.24+.10*dirt; c*=1.-(.5-line)*.20*face*fine; c*=mix(.62,1.06,smoothstep(.30,.62,dirt)); c=mix(c,c*vec3(.62,.70,.66),smoothstep(.60,.78,spot)*.35);
  } else if(k==1){
    // Stripes, each brushed the other way from the next.
    float s=vObj.x*.88+vObj.y*.47, w=fract(s*2.6); along=normalize(vec3(.88,.47,0.)); n=normalize(n+along*(w-.5)*.55*face); spread=.10; rough=.2; c*=.80+.30*w; c*=mix(.8,1.04,dirt);
  } else if(k==2){
    float pit=brush(vPos.xy*16.+vPos.z*9.); n=normalize(n+(vec3(pit,brush(vPos.yz*15.),.5)-.5)*.22); rough=.62; metal=.75; c*=.72+.5*dirt; amb=.8;
  } else if(k==11){ metal=0.; rough=.05; }
  else if(k==4){ float g=vnoise(vec2(vPos.x*3.,vPos.y*26.)); c*=.72+.4*g; metal=0.; rough=.6; }
  else if(k!=8){ metal=0.; rough=.34; c*=.92+.12*dirt; }
  vec3 rv=reflect(-v,n); float nv=max(dot(n,v),0.); float lod=rough*7.;
  vec3 env=see(rv,lod); if(spread>0.){ env=env*.4+(see(reflect(-v,normalize(n+along*spread)),lod)+see(reflect(-v,normalize(n-along*spread)),lod))*.3; }
  vec3 f0=mix(vec3(.045),c,metal); vec3 fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  float shadow=getShadowMask(); if(uGobo>.01) shadow*=mix(.45,1.,panes(vPos));
  vec3 paint=c*(1.-metal*.86); float l=max(dot(n,uSun),0.); vec3 hv=normalize(uSun+v); float sharp=mix(160.,9.,rough);
  vec3 o=paint*(uShade*.34+uSky*.10*(n.y*.5+.5))+env*fr*uEnvPow*1.25*amb; o+=(paint*l*.7+fr*pow(max(dot(n,hv),0.),sharp)*(1.6+sharp*.02))*uSunCol*shadow;
  for(int i=0;i<8;i++){ if(uLampPow[i]<.004) continue; vec3 d=uLampPos[i]-vPos; float r2=dot(d,d); vec3 dn=normalize(d); vec3 hh=normalize(dn+v); float fall=uLampPow[i]/(1.+r2*.10);
    float dl=max(dot(n,dn),0.),nh=max(dot(n,hh),0.); float hi=pow(nh,sharp); if(spread>0.){ float th=dot(normalize(cross(along,n)+1e-4),hh); hi=max(hi,pow(sqrt(max(0.,1.-th*th)),70.)*.4*face*step(0.,dot(n,dn))); }
    o+=uLampCol[i]*fall*(paint*dl*.8+c*metal*dl*.22+fr*hi*(1.4+sharp*.015)); }
  if(k==11){ vec3 rf=refract(-v,n,.6); o=c*(see(rf,1.)*1.5+.16)+env*fr*2.+c*pow(1.-nv,2.)*.5; }
  // A worn edge catches the light; the back of the machine keeps to the dark.
  float edge=clamp(length(fwidth(n))/max(px*22.,.02),0.,1.); o+=c*uSunCol*edge*.16*metal*(1.-uDark);
  o*=mix(uDeep,1.,smoothstep(uDepth.x,uDepth.y,vPos.z)); if(k==8) o=c*1.5;
  float far=length(cameraPosition-vPos); o=mix(o,uHaze,1.-exp(-max(0.,far-14.)*uHazeK));
  gl_FragColor=vec4(o*(1.-uDark),1.);
}`;

/** `round` for what was turned on a lathe about its own middle; `deep` is how dark the far side of a deep thing gets, between two depths. */
export function metal({ round = false, deep = 1, from = -99, to = -98, side = THREE.FrontSide }: { round?: boolean; deep?: number; from?: number; to?: number; side?: THREE.Side } = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    lights: true, vertexColors: true, side,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uRound: { value: round ? 1 : 0 }, uDeep: { value: deep }, uDepth: { value: new THREE.Vector2(from, to) }, uWay: { value: 0 } },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  Object.assign(m.uniforms, day, lamps, mirror, { uGlowPos: lamp.uGlowPos, uGlowCol: lamp.uGlowCol, uGlowPow: lamp.uGlowPow });
  return m;
}

/** A cut stone: the world bent through it and split a little into colours, broken up by the facets behind, with a fire in the middle. */
export function gem(power = 1, tint = '#FF62B4', inner = '#FFD2EC'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...lamp, ...mirror, uPower: { value: power }, uFire: { value: 1 }, uTint: { value: new THREE.Color(tint) }, uInner: { value: new THREE.Color(inner) } },
    vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vO; varying vec3 vMid; varying vec3 vTint; varying float vUp;
      void main(){ vec4 p=vec4(position,1.); vec4 mid=vec4(0.,.2,0.,1.); vTint=vec3(1.); vUp=position.y; vO=position;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p; mid=instanceMatrix*mid;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint=instanceColor;
        #endif
        vec4 w=modelMatrix*p; vP=w.xyz; vMid=(modelMatrix*mid).xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vP; varying vec3 vO; varying vec3 vMid; varying vec3 vTint; varying float vUp;
      uniform sampler2D uEnv; uniform float uEnvPow,uPower,uFire,uTime,uDim,uMistK; uniform vec3 uTint,uInner,uMist;
      vec3 see(vec3 d,float lod){ return textureLod(uEnv,vec2(atan(d.x,-d.z)/6.28318+1.,asin(clamp(d.y,-1.,1.))/3.14159+.5),lod).rgb; }
      // Which back facet a ray leaves by, and how it leaves.
      vec3 out_(vec3 d,vec3 n){ vec3 a=normalize(floor(d*2.6+n*1.7+.5)+vec3(.13,.31,.07)); vec3 r=reflect(d,a); return normalize(mix(d,r,.6)); }
      void main(){
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),v=normalize(cameraPosition-vP); if(dot(n,v)<0.) n=-n; float nv=max(dot(n,v),0.);
        vec3 a=out_(refract(-v,n,.66),n),b=out_(refract(-v,n,.62),n),g=out_(refract(-v,n,.58),n); vec3 bent=vec3(see(a,1.5).r,see(b,1.5).g,see(g,1.5).b);
        // How near the ray passes to the middle, where it burns.
        vec3 d=refract(-v,n,.62),m=vMid-vP; float t=max(dot(m,d),0.),near=length(m-d*t)/max(length(m),.05); float heart=exp(-near*near*3.2);
        float vein=smoothstep(.62,.70,vnoise(vO.xy*5.+d.xy*2.5+uTime*.12))*.35;
        vec3 body=uTint*vTint; vec3 c=body*(.10+bent*1.25)+mix(body,uInner,heart)*heart*(.55+vein)*uFire;
        float f=.04+.96*pow(1.-nv,5.); c+=see(reflect(-v,n),0.)*f*1.3+see(reflect(-v,n),1.)*.10; float s=pow(max(dot(reflect(-v,n),normalize(vec3(-.35,.75,.55))),0.),90.); c+=vec3(1.,.93,.98)*s*1.6;
        c*=uPower; float k=1.-exp(-length(cameraPosition-vP)*uMistK*.8); c=mix(c,uMist,clamp(k,0.,1.)); gl_FragColor=vec4(c*(1.-uDim),1.);
      }`,
  });
}

/** Light thrown outward between the arms of a turning wheel: a flat fan, `arms` rays wide. */
export function rays(color: string, arms: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: lamp.uTime, uDim: lamp.uDim, uColor: { value: new THREE.Color(color) }, uTurn: { value: 0 }, uPower: { value: 0 }, uArms: { value: arms } },
    vertexShader: 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec2 vP; uniform vec3 uColor; uniform float uTurn,uPower,uArms,uTime,uDim;
      void main(){ float r=length(vP),a=atan(vP.y,vP.x)-uTurn; float w=smoothstep(.05,.6,.5-.5*cos(a*uArms)); float fine_=.6+.7*vnoise(vec2(a*9.,r*1.2-uTime*.5)); float s=w*fine_*smoothstep(1.,.12,r)*smoothstep(.0,.16,r); gl_FragColor=vec4(uColor*s*uPower*(1.-uDim),1.); }`,
  });
}

/** A puff of steam: soft, lit from one side, thinning as it goes. `uAge` 0 to 1 for each comes in by its colour. */
export function steam(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color('#F2C4B4') }, uDark: { value: new THREE.Color('#7A4A78') } },
    vertexShader: 'varying vec2 vUv2; varying vec3 vA; void main(){ vUv2=uv*2.-1.; vA=instanceColor; vec4 c=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float s=length(instanceMatrix[0].xyz); c.xy+=position.xy*s; gl_Position=projectionMatrix*c; }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec2 vUv2; varying vec3 vA; uniform vec3 uCol,uDark;
      void main(){ float r=length(vUv2); float b=brush(vUv2*1.6+vA.g*40.+vec2(0.,-vA.r*1.4)); float a=smoothstep(1.,.15,r+(b-.5)*1.1)*(1.-vA.r)*smoothstep(0.,.12,vA.r)*vA.b; vec3 c=mix(uDark,uCol,smoothstep(-.6,.7,-vUv2.x*.4+vUv2.y*.6+(b-.5)*1.6)); gl_FragColor=vec4(c,a*.55); }`,
  });
}

