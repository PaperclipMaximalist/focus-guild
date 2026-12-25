/**
 * What stands between the set and the eye. Air with light in it: the beams that
 * come in by the guild's windows, and a glow round each lamp. Dark where things
 * touch. And a lens that is only sharp at one distance, so there is always one
 * thing to look at. The first two are worked out at half size.
 */

import * as THREE from 'three';
import { day, lamps, PANES } from './toon';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = 'uniform sampler2D uDepth; uniform float uNear,uFar; float zAt(vec2 u){ return uNear*uFar/(uFar-(uFar-uNear)*texture2D(uDepth,u).x); }';
const HASH = 'float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }';

const depth = () => ({ uDepth: { value: null as THREE.Texture | null }, uNear: { value: 0.2 }, uFar: { value: 1500 } });

/** rgb: light hanging in the air. a: how open each place is to the light round it. */
export function airPass(fine: boolean): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: VERT,
    uniforms: { ...depth(), uPx: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uCam: { value: new THREE.Matrix4() }, uBeam: { value: new THREE.Color() }, uReach: { value: 0.5 }, uSeed: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec2 uPx,uTan; uniform mat4 uCam; uniform vec3 uBeam; uniform float uReach,uSeed;
      uniform vec3 uSun; uniform float uGobo,uTime; uniform vec3 uLampPos[8]; uniform vec3 uLampCol[8]; uniform float uLampPow[8];
      ${DEPTH} ${HASH} ${PANES}
      vec3 eye(vec2 u){ float z=zAt(u); return vec3((u*2.-1.)*uTan*z,-z); }
      float n3(vec3 p){ return .5+.25*(sin(p.x*1.1+uTime*.22+sin(p.z*.7))+sin(p.y*1.7-uTime*.13+p.x*.6)); }
      void main(){
        vec3 e=eye(vUv); float z=-e.z; vec3 o=(uCam*vec4(0.,0.,0.,1.)).xyz, w=(uCam*vec4(e,1.)).xyz; vec3 d=w-o; float far=min(length(d),34.); d=normalize(d);
        vec3 air=vec3(0.);
        if(uGobo>.01){ float s=0.; const int N=${fine ? 18 : 9}; float j=hash(gl_FragCoord.xy+uSeed); for(int i=0;i<N;i++){ vec3 p=o+d*far*((float(i)+j)/float(N)); if(abs(p.x)<12.9) s+=panes(p)*(.35+.9*n3(p)); }
          float ph=.55+.9*pow(max(dot(d,uSun),0.),3.); air+=uBeam*s/float(N)*far*.20*ph*uGobo; }
        for(int i=0;i<8;i++){ if(uLampPow[i]<.01) continue; vec3 q=uLampPos[i]-o; float t=clamp(dot(q,d),0.,far); float r=length(q-d*t); air+=uLampCol[i]*uLampPow[i]*.085/(1.+r*r*1.6)*smoothstep(0.,2.5,t); }
        // Dark in the corners.
        vec3 n=normalize(cross(dFdx(e),dFdy(e))); float ao=0.; float a0=hash(gl_FragCoord.xy*1.7+3.)*6.283; const int K=${fine ? 12 : 6};
        for(int i=0;i<K;i++){ float f=(float(i)+.6)/float(K); float a=a0+float(i)*2.4; vec2 u=vUv+vec2(cos(a),sin(a))*f*uReach/(uTan*2.*z); vec3 v=eye(u)-e; float l=length(v); ao+=max(0.,dot(n,v)/(l+.001)-.12)*smoothstep(uReach*2.2,uReach*.4,l); }
        gl_FragColor=vec4(air,clamp(1.-ao/float(K)*2.1,0.,1.));
      }`,
  });
  Object.assign(m.uniforms, day, lamps);
  return m;
}

/** Puts the two together at full size. `uMix` is 0 on paper, where there is no air. */
export function airOver(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: VERT,
    uniforms: { uMap: { value: null }, uAir: { value: null }, uMix: { value: 1 }, uTouch: { value: new THREE.Color('#2A1440') }, uWarm: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uMap,uAir; uniform float uMix,uWarm; uniform vec3 uTouch;
      void main(){ vec3 c=texture2D(uMap,vUv).rgb; vec4 a=texture2D(uAir,vUv); float lum=max(c.r,max(c.g,c.b)); float k=(1.-a.a)*uMix*(1.-smoothstep(1.,1.5,lum));
        c=mix(c,c*mix(uTouch,c,.25)*1.1,k*.9); c+=a.rgb*uMix*(1.-.35*clamp(lum,0.,1.));
        // One palette: what is dark leans to plum, what is lit leans to honey.
        float l=dot(c,vec3(.3,.55,.15)); vec3 g=mix(c,c*mix(vec3(.90,.84,1.16),vec3(1.12,.99,.88),smoothstep(.12,.62,l)),uWarm); gl_FragColor=vec4(g,1.); }`,
  });
}

/** rgb: the picture as a wide-open lens sees it. a: how much of that to use here. */
export function lensPass(fine: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: VERT,
    uniforms: { ...depth(), uMap: { value: null }, uPx: { value: new THREE.Vector2() }, uFocus: { value: 6 }, uOpen: { value: 0 }, uMax: { value: 14 }, uKeep: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform float uFocus,uOpen,uMax,uKeep;
      ${DEPTH} ${HASH}
      float soft(float z){ return step(uKeep,z)*clamp(abs(z-uFocus)/z*uOpen-.05,0.,1.); }
      void main(){
        float z=zAt(vUv),c0=soft(z); vec3 s=min(texture2D(uMap,vUv).rgb,vec3(3.)); float tot=1.,near=0.; float a0=.4+hash(gl_FragCoord.xy)*.12;
        const int N=${fine ? 56 : 22};
        for(int i=0;i<N;i++){ float r=sqrt((float(i)+.7)/float(N))*uMax,a=a0+float(i)*2.39996; vec2 u=vUv+vec2(cos(a),sin(a))*r*uPx; float zi=zAt(u),ci=soft(zi); if(zi>z) ci=min(ci,c0*1.6);
          vec3 q=min(texture2D(uMap,u).rgb,vec3(3.)); float w=smoothstep(r-1.6,r+1.6,ci*uMax)*(1.+2.2*smoothstep(1.05,1.9,max(q.r,max(q.g,q.b)))); s+=q*w; tot+=w; if(zi<z-.4) near+=smoothstep(r-1.6,r+1.6,ci*uMax); }
        gl_FragColor=vec4(s/tot,max(smoothstep(.06,.28,c0),smoothstep(.04,.42,near/float(N))));
      }`,
  });
}
