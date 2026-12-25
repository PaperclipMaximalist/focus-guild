/**
 * Daylight. The town is shaded like a painted cartoon background: two tones
 * with a warm edge between them, violet shadows, and surfaces (tiles, stone,
 * timber, plaster, leaves) worked out in the shader from where they are, so a
 * whole street is one mesh and no pictures are downloaded.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const KIND = { plain: 0, tile: 1, stone: 2, plaster: 3, wood: 4, cobble: 5, grass: 6, leaf: 7, glow: 8, cloth: 9, metal: 10, skin: 11 } as const;
export type Kind = keyof typeof KIND;

/** Shared by everything standing in daylight; a set changes these when it is drawn. */
export const day = {
  uSun: { value: new THREE.Vector3(-0.45, 0.72, 0.53).normalize() },
  uSunCol: { value: new THREE.Color('#FFF1DA') },
  uShade: { value: new THREE.Color('#9F98CE') },
  uSky: { value: new THREE.Color('#BFE3FF') },
  uHaze: { value: new THREE.Color('#BFE0F6') },
  uHazeK: { value: 0.0032 },
  uTime: { value: 0 },
  uDark: { value: 0 },
  /** 1 where the sun only comes in by the guild's windows. */
  uGobo: { value: 0 },
  /** A round hole in the world: its middle and how wide it is (0 is no hole), and which way it faces. */
  uHole: { value: new THREE.Vector4(0, 0, 0, 0) },
  uHoleN: { value: new THREE.Vector3(0, 1, 0) },
};

/** What shiny things reflect: each set hangs its own (metal.ts). At 0 there is nothing to see in them. */
export const mirror = { uEnv: { value: null as THREE.Texture | null }, uEnvPow: { value: 0 } };

/** How much sun reaches a place through the four tall windows on the left wall. */
export const PANES = /* glsl */ `
float panes(vec3 p){ float s=(-13.-p.x)/min(uSun.x,-.01); if(s<0.) return 0.; vec2 q=vec2(p.y+uSun.y*s,p.z+uSun.z*s); float e=.10+s*.012;
  float dz=abs(mod(q.y-4.5+3.1,6.2)-3.1); float w=(1.-smoothstep(1.35-e,1.35+e,dz))*smoothstep(-16.,-15.6,q.y)*(1.-smoothstep(5.9,6.1,q.y));
  float h=smoothstep(7.6-e,7.6+e,q.x)*(1.-smoothstep(12.8-e,12.8+e,q.x)); float bar=1.-.75*(1.-smoothstep(.03,.05+e,dz)); bar*=1.-.75*(1.-smoothstep(.03,.05+e,abs(mod(q.x-7.6+.87,1.73)-.87))); return w*h*bar; }
`;

/**
 * What a hole hides. `uWay` 1 is the world round it: anything seen through the
 * hole is not there. `uWay` -1 is whoever falls in: once past the edge, only
 * what the hole lets us see is left of them.
 */
export const HOLE = /* glsl */ `
uniform vec4 uHole; uniform vec3 uHoleN; uniform float uWay;
bool hidden(vec3 p){ if(uHole.w<=0.||uWay==0.) return false; float dp=dot(p-uHole.xyz,uHoleN),dc=dot(cameraPosition-uHole.xyz,uHoleN); if(dp>=0.) return false;
  if(dc<=0.) return uWay>0.; vec3 q=mix(cameraPosition,p,dc/(dc-dp)); bool in_=distance(q,uHole.xyz)<uHole.w; return uWay>0.?in_:!in_; }
`;

export const NOISE = /* glsl */ `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float brush(vec2 p){ return vnoise(p)*.5+vnoise(p*2.1+7.)*.3+vnoise(p*4.3+3.)*.2; }
`;

const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute float kind;
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vKind;
uniform float uSway,uTime;
void main(){
  vec4 p=vec4(position,1.); vec3 objectNormal=normal;
  vCol=vec3(1.);
  #ifdef USE_COLOR
    vCol=color;
  #endif
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; objectNormal=mat3(instanceMatrix)*objectNormal;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol*=instanceColor;
  #endif
  vKind=kind;
  vec4 worldPosition=modelMatrix*p;
  if(kind>6.5&&kind<7.5) worldPosition.xz+=sin(uTime*1.3+worldPosition.x*.35+worldPosition.y*.6)*.05*uSway;
  vec4 mvPosition=viewMatrix*worldPosition;
  vec3 transformedNormal=normalMatrix*objectNormal;
  vPos=worldPosition.xyz; vNor=normalize(mat3(modelMatrix)*objectNormal);
  gl_Position=projectionMatrix*mvPosition;
  #include <shadowmap_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${NOISE}
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vKind;
uniform vec3 uSun,uSunCol,uShade,uSky,uHaze,uEmit; uniform float uHazeK,uTime,uDark,uRim;
uniform float uGobo,uStain,uEnvPow; uniform sampler2D uEnv; uniform vec3 uLampPos[8]; uniform vec3 uLampCol[8]; uniform float uLampPow[8];
${PANES}
${HOLE}
void main(){
  if(hidden(vPos)) discard;
  vec3 n=normalize(vNor); vec3 v=normalize(cameraPosition-vPos); if(!gl_FrontFacing) n=-n;
  vec3 c=vCol; float far=length(cameraPosition-vPos); float fine=1.-smoothstep(26.,90.,far); float bump=0.; float glow=0.;
  // Along the surface and up it, whatever way it faces.
  vec3 h=abs(n.y)>.995?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n)); float a=dot(vPos,h), b=abs(n.y)>.995?vPos.z:vPos.y;
  int k=int(vKind+.5);
  if(k==1){
    float slope=max(.35,length(n.xz)); vec2 q=vec2(a*2.1,b*2.5/slope); float row=floor(q.y); q.x+=mod(row,2.)*.5; vec2 f=fract(q); float id=hash(vec2(floor(q.x),row));
    float lip=smoothstep(.42,.5,length(vec2(f.x-.5,max(0.,.42-f.y)*.9))); c*=mix(1.,.86+id*.28,fine); c*=1.-.34*lip*fine*step(f.y,.42); c+=.09*smoothstep(.12,.0,abs(f.y-.12-abs(f.x-.5)*.35))*fine; c*=.93+.14*brush(vPos.xz*.5);
  } else if(k==2){
    vec2 q=vec2(a*.95,b*1.7); if(abs(n.y)>.9) q=vPos.xz*.8; float row=floor(q.y); q.x+=mod(row,2.)*.5+hash(vec2(row,3.))*.3; vec2 f=fract(q); float id=hash(vec2(floor(q.x),row)+5.);
    float gap=smoothstep(.0,.06,min(min(f.x,1.-f.x)*.9,min(f.y,1.-f.y)*.6)); c*=mix(1.,.84+id*.3,fine); c*=mix(1.,.68+.32*gap,fine); c=mix(c,c*vec3(1.05,.98,.9),step(.6,id)*fine); c+=.05*fine*smoothstep(.75,.95,f.y)*gap; c*=.9+.2*brush(vec2(a,b)*.7);
  } else if(k==3){
    float m=brush(vec2(a,b)*.9); c*=.93+.13*m; c=mix(c,c*vec3(.93,.88,.86),smoothstep(.62,.7,brush(vec2(a,b)*.55+9.))*.7);
  } else if(k==4){
    float g=vnoise(vec2(a*1.2+b*.05,b*1.2)*vec2(9.,9.)*.35)+vnoise(vec2(a,b)*vec2(14.,2.))*.6; c*=.84+.22*g;
  } else if(k==5){
    vec2 q=vPos.xz*1.15; vec2 i=floor(q),f=fract(q); float d1=9.,d2=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); float r=hash(i+o),r2=hash(i+o+17.); float d=length(o+vec2(.2+.6*r,.2+.6*r2)-f); if(d<d1){d2=d1;d1=d;id=r;}else if(d<d2)d2=d; }
    float gap=smoothstep(.02,.12,d2-d1); c*=mix(1.,.86+id*.26,fine); c*=mix(1.,.72+.28*gap,fine); c+=.05*fine*smoothstep(.32,.1,d1); c*=.88+.24*brush(vPos.xz*.16);
  } else if(k==6){
    float m=brush(vPos.xz*.12); c=mix(c*vec3(.80,.92,.88),c*vec3(1.16,1.10,.86),smoothstep(.35,.65,m)); float s=hash(floor(vPos.xz*5.)); c*=1.+(s-.5)*.12*fine; c=mix(c,c*vec3(.86,.95,.9),step(.62,brush(vPos.xz*.9))*fine*.7);
  } else if(k==7){
    float m=brush(vPos.xy*2.3+vPos.z*vec2(1.7,-1.3)); bump=(m-.5)*1.3; c*=.88+.26*m;
  } else if(k==8){
    glow=1.; c*=.92+.16*smoothstep(-.6,.6,sin((a+b)*1.6+1.))*step(abs(n.y),.5);
  } else if(k==9){ c*=.94+.1*brush(vec2(a*2.,b*.7)); }
  else { c*=.97+.06*brush(vec2(a,b)*1.3); }
  float shadow=getShadowMask(); if(uGobo>.01) shadow*=mix(1.,panes(vPos),uGobo);
  float l=dot(n,uSun)+bump*.55; float lit=smoothstep(.02,.11,l)*shadow; float edge=smoothstep(.0,.06,l)*(1.-smoothstep(.10,.24,l))*shadow;
  float up=n.y*.5+.5;
  vec3 dark=c*uShade*(.80+.32*up)+c*uSky*.10*up; vec3 bright=c*uSunCol*(.97+.09*smoothstep(.55,1.,l));
  if(k==11){ dark=c*vec3(.93,.75,.78); lit=mix(lit,smoothstep(-.25,-.1,l),.35); edge=0.; } vec3 o=mix(dark,bright,lit); o=mix(o,o*vec3(1.16,.92,.80),edge*.5);
  if(k==10){ float s=pow(max(dot(reflect(-v,n),uSun),0.),10.); o+=vec3(1.,.9,.65)*(step(.5,s)*.35+step(.2,s)*.12);
    if(uEnvPow>.01){ vec3 r=reflect(-v,n); vec3 e=textureLod(uEnv,vec2(atan(r.x,-r.z)/6.28318+1.,asin(clamp(r.y,-1.,1.))/3.14159+.5),1.8).rgb; o=mix(o,o*.42+c*e*1.75+e*pow(1.-max(dot(n,v),0.),4.)*.5,min(.8,.8*uEnvPow)); } }
  float soft=k==11?.62:1.; float gloss=k==10?1.:k==4?(n.y>.95?.55:.16):k==9||k==7?0.:.12; vec3 rv=reflect(-v,n);
  for(int i=0;i<8;i++){ if(uLampPow[i]<.004) continue; vec3 d=uLampPos[i]-vPos; float r2=dot(d,d); vec3 dn=normalize(d); float dl=dot(n,dn); float wrap=smoothstep(-.35,.9,dl); float s=soft*uLampPow[i]*(wrap*.55+step(.12,dl)*.3+.08)/(1.+r2*.16); o+=c*uLampCol[i]*s;
    float sp=max(dot(rv,dn),0.); o+=uLampCol[i]*uLampPow[i]*gloss*(pow(sp,26.)*.8+pow(sp,5.)*.10)/(1.+r2*.035); }
  float rim=pow(1.-max(dot(n,v),0.),4.); o+=(uSky*.5+uSunCol*.25*lit)*smoothstep(.35,.6,rim)*uRim;
  o=mix(o,c*1.08,glow)+uEmit;
  float f=1.-exp(-max(0.,far-14.)*uHazeK); f*=mix(1.,.62,smoothstep(0.,90.,vPos.y)); o=mix(o,uHaze,f*(1.-glow*.4));
  // How much of its own colour it keeps in a drawing (inkpass.ts) goes along in the fourth channel.
  gl_FragColor=vec4(o*(1.-uDark),1.-uStain);
}`;

export const lamps = {
  uLampPos: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3()) },
  uLampCol: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Color('#FFB46A')) },
  uLampPow: { value: [0, 0, 0, 0, 0, 0, 0, 0] },
};

export function toon({ rim = 0.3, sway = 0, tinted = true, side = THREE.FrontSide, stain = 0, way = 0 }: { stain?: number; way?: number; rim?: number; sway?: number; tinted?: boolean; side?: THREE.Side } = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    lights: true, vertexColors: tinted, side,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uRim: { value: rim }, uSway: { value: sway }, uEmit: { value: new THREE.Color(0) }, uStain: { value: stain }, uWay: { value: way } },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  Object.assign(m.uniforms, day, lamps, mirror);
  return m;
}

type V3 = readonly [number, number, number];
const c0 = new THREE.Color();

/**
 * Builds a set out of simple parts, each with a colour and a surface, and
 * hands back one mesh. `at` nests: everything added inside is placed by it.
 */
export class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4();
  private readonly lead?: Kit;

  /** A kit that follows another's placing: for parts of the same thing in a different material. */
  constructor(lead?: Kit) {
    this.lead = lead;
  }

  at(p: V3, turn: number, inside: () => void, scale = 1) {
    const before = this.m;
    this.m = before.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(scale, scale, scale)));
    inside();
    this.m = before;
  }

  add(geo: THREE.BufferGeometry, color: string, kind: Kind, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1], smoothed = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!smoothed) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    g.applyMatrix4(this.lead ? this.lead.m : this.m);
    const n = g.getAttribute('position').count;
    c0.set(color);
    const col = new Float32Array(n * 3), k = new Float32Array(n).fill(KIND[kind]);
    for (let i = 0; i < n; i += 1) { col[i * 3] = c0.r; col[i * 3 + 1] = c0.g; col[i * 3 + 2] = c0.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('kind', new THREE.BufferAttribute(k, 1));
    this.parts.push(g);
  }

  box(w: number, h: number, d: number, color: string, kind: Kind, p: V3, r: V3 = [0, 0, 0]) {
    this.add(new THREE.BoxGeometry(w, h, d), color, kind, p, r);
  }

  /** A round or many-sided post, standing on `p`. */
  post(r1: number, r2: number, h: number, sides: number, color: string, kind: Kind, p: V3, turn = 0) {
    this.add(new THREE.CylinderGeometry(r1, r2, h, sides), color, kind, [p[0], p[1] + h / 2, p[2]], [0, turn, 0], [1, 1, 1], sides > 14);
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts.length = 0;
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** The day sky, worked out once: deep blue to cream, with heaped clouds lit from the side. */
export function bakeDaySky(renderer: THREE.WebGLRenderer, width: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, width / 2, { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uSun: day.uSun },
    vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec2 vUv2; uniform vec3 uSun;
      float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s; }
      // Heaped cloud: round tops, flat feet, more of it low down.
      float puff(vec3 p){ float s=0.; for(int i=0;i<3;i++){ float k=pow(2.1,float(i)); vec3 q=p*k+float(i)*5.; s+=(1.-abs(n3(q)*2.-1.))*(.55/k); } return s; }
      float cloud(vec3 d){ vec3 p=vec3(d.x,d.y*1.9,d.z)*3.1; float big=fbm(p*.62+2.); float round=puff(p*1.5); float low=smoothstep(.62,.05,d.y)*smoothstep(-.02,.07,d.y); return big*1.18+round*.24-.80+low*.17-smoothstep(.45,.95,d.y)*.22; }
      void main(){
        float th=vUv2.x*6.28318, ph=(vUv2.y-.5)*3.14159; vec3 d=vec3(sin(th)*cos(ph),sin(ph),-cos(th)*cos(ph));
        float y=d.y; vec3 c=mix(vec3(.45,.76,.97),vec3(.14,.40,.86),smoothstep(.05,.75,y)); c=mix(vec3(.93,.95,.93),c,smoothstep(-.03,.28,y)); c=mix(c,vec3(1.,.90,.76),smoothstep(.14,-.04,y)*.55);
        float s=max(dot(d,uSun),0.); c+=vec3(1.,.86,.62)*(pow(s,6.)*.18+pow(s,60.)*.5+smoothstep(.9985,.9992,s)*1.2);
        // A thin veil, high up.
        float veil=smoothstep(.52,.8,fbm(vec3(d.x*2.,d.y*9.,d.z*2.)+20.)); c=mix(c,vec3(.93,.97,1.),veil*.28*smoothstep(.1,.4,y));
        float m=cloud(d); vec3 tow=normalize(uSun-d*dot(uSun,d)); float m2=cloud(normalize(d+tow*.05)), m3=cloud(normalize(d+tow*.12));
        float a=smoothstep(.0,.06,m); float sh=clamp((m-m2)*5.5+.52+(m-m3)*1.6,0.,1.);
        vec3 k=mix(vec3(.66,.74,.94),vec3(.80,.86,.98),smoothstep(.12,.42,sh)); k=mix(k,vec3(1.,.985,.95),smoothstep(.38,.64,sh)); k=mix(k,vec3(.90,.92,.95),smoothstep(.16,.0,y)*.6); k+=vec3(1.,.8,.5)*pow(s,8.)*.15;
        c=mix(c,k,a*smoothstep(-.03,.03,y));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  mat.dispose();
  return target;
}
