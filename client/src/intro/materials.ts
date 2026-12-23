/**
 * One way of shading for everything solid in the second world: three flat
 * tones with print grain where they meet, a rim of light, and mist. It is the
 * Ring line's stipple and the Star line's indigo, in three dimensions.
 *
 * Colours are used exactly as written (no colour management), so a hex here is
 * the hex in the app's tokens.
 */

import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

export const SKY = { top: '#0A0820', mid: '#2A1C6A', low: '#8A2F86', glow: '#FF85B8', mist: '#4A2A8C' } as const;

const NOISE = /* glsl */ `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;

const VERT = /* glsl */ `
varying vec3 vWorld; varying vec3 vTint; varying vec2 vUv2;
uniform float uTime;
void main(){
  vec4 p = vec4(position,1.0);
  vTint = vec3(1.0);
  vUv2 = uv;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
  #endif
  vec4 w = modelMatrix * p;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** The crystal's light on what stands near it; shared, so a scene moves one lamp. */
export const lamp = { uGlowPos: { value: new THREE.Vector3(0, 6, 0) }, uGlowCol: { value: new THREE.Color('#FF4FA8') }, uGlowPow: { value: 0 }, uMist: { value: new THREE.Color(SKY.mist) }, uMistK: { value: 0.012 }, uTime: { value: 0 }, uDim: { value: 0 } };

interface Tones { shade: string; base: string; lit: string; rim?: string; emit?: number; /** How much of its colour it keeps in a drawing. */ stain?: number }

export function solid({ shade, base, lit, rim = '#FF85B8', emit = 0, stain = 0 }: Tones): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...lamp, uShade: { value: new THREE.Color(shade) }, uBase: { value: new THREE.Color(base) }, uLit: { value: new THREE.Color(lit) }, uRim: { value: new THREE.Color(rim) }, uEmit: { value: emit }, uStain: { value: stain } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vWorld; varying vec3 vTint;
      uniform vec3 uShade,uBase,uLit,uRim,uGlowPos,uGlowCol,uMist; uniform float uGlowPow,uMistK,uEmit,uDim,uStain;
      void main(){
        vec3 n = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 v = normalize(cameraPosition - vWorld);
        float g = hash(floor(gl_FragCoord.xy*.75)) - .5;
        float l = dot(n, normalize(vec3(-.45,.75,.5)))*.5+.5 + g*.22;
        vec3 c = l<.42 ? uShade : (l<.74 ? uBase : uLit);
        c *= vTint;
        float rim = pow(1.-max(dot(n,v),0.),3.) + g*.35;
        c = mix(c, uRim, step(.62,rim)*.55);
        vec3 d = uGlowPos - vWorld; float r2 = dot(d,d);
        float k = uGlowPow*max(dot(n,normalize(d)),0.)/(1.+r2*.012) + g*.18;
        c += uGlowCol*(step(.34,k)*.22 + step(.62,k)*.26);
        c += c*uEmit;
        float f = 1.-exp(-length(cameraPosition-vWorld)*uMistK);
        c = mix(c, uMist, clamp(f + g*.05,0.,1.));
        gl_FragColor = vec4(c*(1.-uDim),1.-uStain);
      }`,
  });
}

/** Cut crystal: each facet its own flat tone, light inside, and bright enough to bloom. */
export function crystalMaterial(power = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...lamp, uPower: { value: power } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vWorld; varying vec3 vTint;
      uniform vec3 uMist; uniform float uMistK,uPower,uTime,uDim;
      void main(){
        vec3 n = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 v = normalize(cameraPosition - vWorld);
        float g = hash(floor(gl_FragCoord.xy*.75)) - .5;
        float facet = dot(n, normalize(vec3(-.5,.6,.45)))*.5+.5;
        float glint = pow(max(dot(reflect(-v,n), normalize(vec3(-.3,.8,.5))),0.),14.);
        float k = facet + g*.16;
        vec3 deep=vec3(.27,.05,.33), mid=vec3(.62,.11,.50), hot=vec3(.94,.30,.62), top=vec3(1.,.62,.82);
        vec3 c = k<.3 ? deep : (k<.56 ? mid : (k<.8 ? hot : top));
        c = mix(c, c*vTint*1.12, .85);
        c += vec3(.9,.35,.75)*pow(1.-max(dot(n,v),0.),3.)*.4;
        c += vec3(1.,.85,1.)*glint*.7;
        c *= uPower;
        float f = 1.-exp(-length(cameraPosition-vWorld)*uMistK*.8);
        c = mix(c, uMist, clamp(f,0.,1.));
        gl_FragColor = vec4(c*(1.-uDim),1.);
      }`,
  });
}

/** Plain light: signs, windows, rings. */
export function light(color: string, power = 1.4, opacity = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1, side: THREE.DoubleSide,
    blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { ...lamp, uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uOpacity: { value: opacity } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vTint; uniform vec3 uColor,uMist; uniform float uPower,uOpacity,uMistK,uDim;
      void main(){ float f = 1.-exp(-length(cameraPosition-vWorld)*uMistK*.6);
        gl_FragColor = vec4(mix(uColor*vTint*uPower,uMist,f)*(1.-uDim*.8),uOpacity); }`,
  });
}

/** A soft shaft or pool of light, brightest along its middle, faded at its ends. */
export function beam(color: string, opacity = 0.3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { ...lamp, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec2 vUv2; uniform vec3 uColor; uniform float uOpacity,uDim;
      void main(){ float a = pow(sin(vUv2.x*3.14159),2.)*smoothstep(0.,.25,vUv2.y)*smoothstep(1.,.35,vUv2.y);
        a *= .8+.4*hash(floor(gl_FragCoord.xy*.75));
        gl_FragColor = vec4(uColor*a*uOpacity*(1.-uDim),1.); }`,
  });
}

/** The guild hall's floor: a clock face of light set in dark stone. `uFill` lights the day's hours. */
export function floorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...lamp, uFill: { value: 0 }, uPulse: { value: -1 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vWorld; uniform vec3 uMist; uniform float uFill,uPulse,uMistK,uDim,uTime;
      float ring(float r,float at,float w){ return smoothstep(w,0.,abs(r-at)); }
      void main(){
        vec2 p=vWorld.xz; float r=length(p); float a=atan(p.x,-p.y)/6.28318; a=fract(a+1.);
        float g=hash(floor(gl_FragCoord.xy*.75))-.5;
        vec3 c=mix(vec3(.10,.08,.26),vec3(.16,.13,.38),step(.5,fract(r*.5+g*.1)));
        float seam=step(.985,fract(a*24.))+step(.97,fract(r*.5)); c*=1.-.45*clamp(seam,0.,1.);
        c+=vec3(.95,.25,.62)*exp(-r*.22)*(.55+g*.35);
        float on=step(a,uFill);
        vec3 pink=vec3(1.,.52,.72), blue=vec3(.47,.89,1.), vio=vec3(.65,.55,1.);
        c+=blue*ring(r,5.2,.07)*1.5 + pink*ring(r,7.4,.05) + vio*ring(r,10.2,.05);
        float band=smoothstep(5.5,5.6,r)*smoothstep(7.2,7.1,r);
        c+=mix(pink,vec3(1.,.64,.30),a)*band*on*(.55+.25*step(.0,g));
        float tick=step(.93,fract(a*12.+.035))*band; c+=vec3(.8,.75,1.)*tick*.5;
        if(uPulse>0.) c+=pink*ring(r,uPulse,1.1)*1.4;
        float f=1.-exp(-length(cameraPosition-vWorld)*uMistK); c=mix(c,uMist,f);
        gl_FragColor=vec4(c*(1.-uDim),1.);
      }`,
  });
}

const FBM = /* glsl */ `
${NOISE}
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  float a=mix(mix(mix(hash(i.xy+i.z*17.),hash(i.xy+vec2(1,0)+i.z*17.),f.x),mix(hash(i.xy+vec2(0,1)+i.z*17.),hash(i.xy+vec2(1,1)+i.z*17.),f.x),f.y),
  mix(mix(hash(i.xy+(i.z+1.)*17.),hash(i.xy+vec2(1,0)+(i.z+1.)*17.),f.x),mix(hash(i.xy+vec2(0,1)+(i.z+1.)*17.),hash(i.xy+vec2(1,1)+(i.z+1.)*17.),f.x),f.y),f.z); return a; }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s; }
`;

/** The sky is worked out once and kept as a picture, so every frame after is cheap. */
export function bakeSky(renderer: THREE.WebGLRenderer, width: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, width / 2, { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `
      ${FBM}
      varying vec2 vUv2; uniform vec2 uSize;
      void main(){
        float th=vUv2.x*6.28318, ph=(vUv2.y-.5)*3.14159; vec3 d=vec3(sin(th)*cos(ph),sin(ph),-cos(th)*cos(ph));
        float g=hash(floor(vUv2*uSize*.9)+3.);
        float h=d.y;
        vec3 c=mix(vec3(.30,.12,.44),vec3(.13,.09,.36),smoothstep(-.12,.3,h)); c=mix(c,vec3(.035,.03,.12),smoothstep(.25,.95,h));
        c=mix(c,vec3(.80,.26,.52),smoothstep(.20,-.06,h)*.62); c=mix(c,vec3(1.,.62,.55),smoothstep(.07,-.05,h)*.45);
        float w=fbm(d*2.1+fbm(d*3.)*1.3); float w2=fbm(d*3.4+11.);
        float neb=smoothstep(.46,.78,w+(g-.5)*.07); 
        c=mix(c,vec3(.36,.18,.66),neb*.75); c=mix(c,vec3(.78,.24,.62),smoothstep(.56,.8,w*.65+w2*.45+(g-.5)*.08)*.7);
        c=mix(c,vec3(.32,.50,.92),smoothstep(.60,.8,fbm(d*2.6+31.)+(g-.5)*.06)*.45);
        // A river of dust, printed in dots.
        float band=exp(-pow((d.y*.86-d.x*.42-.22+.16*sin(d.x*3.+d.z*2.))*5.5,2.)); 
        c+=vec3(1.,.86,.80)*step(1.-band*.16*smoothstep(.3,.6,w2),g)*.55;
        vec2 cell=floor(vUv2*uSize/5.); vec2 q=fract(vUv2*uSize/5.)-.5; float s=hash(cell+9.7);
        float star=step(.985,s)*smoothstep(.34,.0,length(q))*(.4+.9*hash(cell+2.)); c+=vec3(.95,.92,1.)*star*smoothstep(-.02,.2,h);
        gl_FragColor=vec4(c,1.);
      }`,
    uniforms: { uSize: { value: new THREE.Vector2(width, width / 2) } }, depthTest: false, depthWrite: false,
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

export function skyDome(texture: THREE.Texture): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: texture }, uDim: lamp.uDim },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vDir; uniform sampler2D uSky; uniform float uDim; void main(){ vec3 d=normalize(vDir); vec2 uv=vec2(atan(d.x,-d.z)/6.28318, asin(d.y)/3.14159+.5); vec2 u2=vec2(fract(uv.x),uv.y); gl_FragColor=vec4(textureLod(uSky,u2,0.).rgb*(1.-uDim),1.); }',
  }));
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/** A striped, ringed planet in the Ring line's print. */
export function planet(radius: number): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.ShaderMaterial({
    uniforms: { uDim: lamp.uDim },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vN; varying vec3 vP; uniform float uDim;
      void main(){ float g=hash(floor(gl_FragCoord.xy*.6))-.5;
        float b=fract(vP.y*3.6+sin(vP.x*3.+vP.z*2.)*.07); vec3 c=b<.4?vec3(.46,.36,.76):(b<.72?vec3(.58,.48,.88):vec3(.42,.31,.70));
        float l=dot(vN,normalize(vec3(-.7,.45,.55)))+g*.55; c=l<-.02?c*.42:(l<.4?c*.8:c*1.08); if(l>.86) c=vec3(.88,.80,1.);
        gl_FragColor=vec4(c*(1.-uDim),1.); }`,
  }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 1.35, radius * 2.15, 96, 1), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uR: { value: radius }, uDim: lamp.uDim },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vP; uniform float uR,uDim;
      void main(){ float r=length(vP)/uR; float g=hash(floor(gl_FragCoord.xy*.6)); float d=.5+.5*sin(r*46.)*sin(r*17.);
        if(g>.35+.6*d) discard; vec3 c=mix(vec3(.62,.52,.94),vec3(1.,.80,.92),d); gl_FragColor=vec4(c*(1.-uDim),.92); }`,
  }));
  ring.rotation.x = Math.PI / 2;
  g.add(ball, ring);
  return g;
}
