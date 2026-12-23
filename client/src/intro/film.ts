/**
 * The film: give it a time and it draws that moment. The website plays it live
 * against the sound track; the video file is the same frames, saved one by one
 * (client/scripts/render-intro.mjs).
 */

import * as THREE from 'three';
import '@fontsource/patrick-hand/latin-400.css';
import { CUE } from './timeline';
import { inCubic, ramp } from './ease';
import { paintFlat, tearPoint } from './flat';
import { paintOverlay, type TextBox } from './overlay';
import { loadCast, type Cast } from './sprites';
import { World } from './world';
import { inkPass } from './inkpass';
import { airOver, airPass, lensPass } from './lens';
import { loadTock } from './tock3d';

/** Flat drawings change eight times a second, on the beat of the pen. */
const FLAT_FPS = 24;
/** So does the drawn part of the second world: twelve pictures a second, like a film made by hand. */
const HAND_FPS = 12;
const FLAT_END = CUE.tear + 1.9;

export interface FilmOptions {
  /** The WebGL canvas, under the words. */
  stage: HTMLCanvasElement;
  /** The 2D canvas over it: words, bubbles, cards. */
  words: HTMLCanvasElement;
  quest: string;
  quality?: 'high' | 'low';
  /** Told where every piece of text lands: for the check that none is cut off or covered. */
  onText?: (box: TextBox) => void;
}

export interface Film {
  render(t: number): void;
  /** `sharp`: how many times finer the words are than the picture under them. */
  resize(width: number, height: number, sharp?: number): void;
  /** Draw a moment of every scene, small and unseen, so none of them stutters when the film reaches it. */
  warm(): void;
  setQuest(quest: string): void;
  dispose(): void;
}

const FULL = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export async function createFilm({ stage, words, quest, quality = 'high', onText }: FilmOptions): Promise<Film> {
  const [cast, tock]: [Cast, THREE.Group] = await Promise.all([loadCast(), loadTock()]);
  await Promise.all(['30px "Patrick Hand"', '600 30px "Oxanium Variable"', '700 30px "Atkinson Hyperlegible Next Variable"'].map((f) => document.fonts.load(f).catch(() => [])));
  const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const ctx = words.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');

  const world = new World(renderer, tock, quality);
  const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const main = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: quality === 'high' ? 4 : 2, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const drawnOver = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
  const pencil = inkPass();
  const blurA = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
  const blurB = blurA.clone();
  const wideA = blurA.clone();
  const wideB = blurA.clone();
  const lit = drawnOver.clone();
  const airA = blurA.clone(), airB = blurA.clone(), lensed = blurA.clone();
  const fine = quality === 'high';
  const air = airPass(fine), over = airOver(), lens = lensPass(fine);

  const flat = document.createElement('canvas');
  const flatCtx = flat.getContext('2d')!;
  let flatTexture = new THREE.CanvasTexture(flat);
  flatTexture.generateMipmaps = false;
  flatTexture.minFilter = THREE.LinearFilter;

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.Camera();
  const pass = (mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = mat;
    renderer.setRenderTarget(to);
    renderer.render(quadScene, quadCam);
  };

  const bright = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uMap: { value: null }, uPx: { value: new THREE.Vector2() } }, vertexShader: FULL,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx;
      void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=min(texture2D(uMap,vUv+vec2(x,y)*uPx*1.33).rgb,vec3(4.)); c/=9.;
        float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.82,1.5,l),1.); }`,
  });
  const blur = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uMap: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: FULL,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDir;
      void main(){ vec4 c=texture2D(uMap,vUv)*.1964; vec2 a=uDir*1.4118,b=uDir*3.2941,d=uDir*5.1765;
        c+=(texture2D(uMap,vUv+a)+texture2D(uMap,vUv-a))*.2969; c+=(texture2D(uMap,vUv+b)+texture2D(uMap,vUv-b))*.0945; c+=(texture2D(uMap,vUv+d)+texture2D(uMap,vUv-d))*.0104; gl_FragColor=c; }`,
  });
  const finish = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: FULL,
    uniforms: {
      uMap: { value: null }, uGlow: { value: null }, uWide: { value: null }, uFlat: { value: flatTexture }, uTear: { value: 0 }, uAt: { value: new THREE.Vector2(0.5, 0.5) },
      uAspect: { value: 1 }, uFlash: { value: 0 }, uHaze: { value: 0 }, uFringe: { value: 0 }, uDrawn: { value: 0 }, uSeed: { value: 0 }, uDepth: { value: null }, uNear: { value: 0.2 }, uFar: { value: 1500 }, uKeep: { value: 0 }, uLens: { value: null }, uOpen: { value: 0 },
    },
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D uMap,uGlow,uWide,uFlat,uDepth,uLens; uniform float uOpen,uNear,uFar,uKeep,uTear,uAspect,uFlash,uHaze,uFringe,uDrawn,uSeed; uniform vec2 uAt;
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 world(vec2 uv){
        vec2 d=(uv-.5)*uFringe; vec3 c=vec3(texture2D(uMap,uv+d).r,texture2D(uMap,uv).g,texture2D(uMap,uv-d).b); if(uOpen>.001){ vec4 b=texture2D(uLens,uv); c=mix(c,b.rgb,b.a); }
        vec3 g=texture2D(uGlow,uv).rgb, w=texture2D(uWide,uv).rgb;
        // Out of focus and darker behind the cards; whoever is talking stands in front of that.
        float far=uNear*uFar/(uFar-(uFar-uNear)*texture2D(uDepth,uv).x), away=mix(1.,smoothstep(7.2,8.6,far),uKeep), haze=uHaze*away;
        c=mix(c, mix(w*.46+c*.16, mix(w,c,.35), uDrawn), haze); c+=(g*.75*(1.-haze*.6)+w*.55*(1.-uHaze*.8)*(.2+.8*away))*(1.-uDrawn);
        return c;
      }
      void main(){
        vec3 c;
        if(uTear<=0.) c=texture2D(uFlat,vUv).rgb;
        else {
          vec2 p=(vUv-uAt)*vec2(uAspect,1.); float r=length(p), a=atan(p.y,p.x);
          // A hole with splintered edges that opens past the corners.
          float s=a*2.2282, tooth=abs(fract(s)-.5)*2., tooth2=abs(fract(s*2.7+.3)-.5)*2.;
          float R=uTear*uTear*2.6*(.72+.42*tooth+.16*tooth2);
          if(r<R){ c=world(vUv); float e=smoothstep(R*.86,R,r); c=mix(c,vec3(1.,.72,.88),e*e*.8); }
          else {
            // The page is dragged in toward the hole, and twisted.
            float pull=exp(-(r-R)*2.4)*uTear; float tw=pull*1.5; vec2 q=p*(1.+pull*.9); q=mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*q;
            vec2 uv=uAt+q/vec2(uAspect,1.); vec2 in2=step(vec2(0.),uv)*step(uv,vec2(1.));
            c=mix(vec3(.945,.905,.835),texture2D(uFlat,uv).rgb,in2.x*in2.y);
            c=mix(c,vec3(.94,.34,.62),exp(-(r-R)*13.)*.85); c*=1.-smoothstep(.0,1.,pull)*.18;
          }
        }
        // A gentle shoulder, so light goes pale instead of flat.
        vec3 x=max(c-.78,0.); c=mix(min(c,.78)+.22*(1.-exp(-x*2.2)),min(c,1.),uTear<=0.?1.:uDrawn);
        vec2 v=vUv-.5; c*=1.-dot(v,v)*mix(.62,.22,uDrawn)*step(.0001,uTear);
        // Blinded, then eyes adjusting: more light, not a white sheet laid over.
        c=c*(1.+uFlash*3.2)+vec3(1.,.90,.95)*uFlash*uFlash*1.5;
        c+=(hash(gl_FragCoord.xy+uSeed)-.5)*.022;
        gl_FragColor=vec4(c,1.);
      }`,
  });

  let W = 4, H = 4;
  let shownFlat = -1;
  let theQuest = quest;
  const film: Film = {
    warm() {
      film.resize(96, 54);
      for (const t of [1, CUE.tear + 0.6, CUE.vista + 2, CUE.pile, CUE.open + 1.6, CUE.room + 2, CUE.ball + 2, CUE.graph + 4, CUE.engine + 2, CUE.book + 1, CUE.replan + 1, CUE.desk + 2, CUE.title + 2]) film.render(t);
    },
    resize(width, height, sharp = 1) {
      W = Math.max(2, Math.round(width));
      H = Math.max(2, Math.round(height));
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      words.width = Math.round(W * sharp);
      words.height = Math.round(H * sharp);
      main.setSize(W, H);
      drawnOver.setSize(W, H); lit.setSize(W, H);
      const h = [Math.ceil(W / 2), Math.ceil(H / 2)] as const;
      airA.setSize(...h); airB.setSize(...h); lensed.setSize(...h);
      const q = [Math.ceil(W / 4), Math.ceil(H / 4)] as const, e = [Math.ceil(W / 16), Math.ceil(H / 16)] as const;
      blurA.setSize(...q); blurB.setSize(...q); wideA.setSize(...e); wideB.setSize(...e);
      flat.width = W;
      flat.height = H;
      flatTexture.dispose();
      flatTexture = new THREE.CanvasTexture(flat);
      flatTexture.generateMipmaps = false;
      flatTexture.minFilter = THREE.LinearFilter;
      finish.uniforms.uFlat.value = flatTexture;
      shownFlat = -1;
    },
    setQuest(q) {
      theQuest = q;
      shownFlat = -1;
    },
    render(t) {
      const u = finish.uniforms;
      if (t < FLAT_END) {
        const step = Math.floor(Math.min(t, CUE.tear) * FLAT_FPS);
        if (step !== shownFlat) {
          shownFlat = step;
          paintFlat(flatCtx, W, H, step / FLAT_FPS, theQuest);
          flatTexture.needsUpdate = true;
        }
      }
      u.uTear.value = t < CUE.tear ? 0 : t < FLAT_END ? 0.02 + inCubic(ramp(t, CUE.tear, FLAT_END)) * 0.98 + ramp(t, CUE.tear, CUE.tear + 0.2) * 0.09 : 1.6;
      let flash = 0;
      if (t >= CUE.tear) {
        if (t < CUE.open) t = Math.floor(t * HAND_FPS + 0.001) / HAND_FPS;
        const f = world.update(t, W / H);
        renderer.setRenderTarget(main);
        renderer.render(world.scene(f.set), world.camera);
        const p = pencil.uniforms;
        p.uMap!.value = main.texture; p.uDepth!.value = main.depthTexture;
        p.uPx!.value.set(1 / W, 1 / H); p.uNear!.value = world.camera.near; p.uFar!.value = world.camera.far; p.uAspect!.value = W / H;
        p.uDrawn!.value = f.drawn; p.uBoil!.value = Math.floor(t * 8) % 61; p.uFrom!.value.set(f.from[0], 1 - f.from[1]);
        p.uLine!.value = f.set === 'ball' ? 0.75 : 1;
        pass(pencil, drawnOver);
        u.uDrawn!.value = f.drawn;
        const colour = 1 - f.drawn, tan = Math.tan(THREE.MathUtils.degToRad(world.camera.fov / 2));
        let picture = drawnOver;
        const half = [1 / airA.width, 1 / airA.height] as const;
        for (const m of [air, lens]) { m.uniforms.uDepth!.value = main.depthTexture; m.uniforms.uNear!.value = world.camera.near; m.uniforms.uFar!.value = world.camera.far; m.uniforms.uPx!.value.set(half[0], half[1]); }
        if (colour > 0.001 && f.set !== 'tunnel') {
          air.uniforms.uTan!.value.set(tan * world.camera.aspect, tan);
          air.uniforms.uCam!.value.copy(world.camera.matrixWorld);
          air.uniforms.uBeam!.value.set(f.beam);
          air.uniforms.uSeed!.value = Math.floor(t * 24) % 61;
          pass(air, airA);
          for (const [from, to, x, y] of [[airA, airB, 1, 0], [airB, airA, 0, 1]] as const) { blur.uniforms.uMap.value = from.texture; blur.uniforms.uDir.value.set(x * half[0], y * half[1]); pass(blur, to); }
          over.uniforms.uMap!.value = drawnOver.texture;
          over.uniforms.uAir!.value = airA.texture;
          over.uniforms.uMix!.value = colour;
          over.uniforms.uWarm!.value = f.set === 'room' || f.set === 'desk' ? 1 : 0;
          pass(over, lit);
          picture = lit;
        }
        const open = f.open * colour;
        if (open > 0.001) {
          lens.uniforms.uMap!.value = picture.texture;
          lens.uniforms.uFocus!.value = f.focus;
          lens.uniforms.uOpen!.value = open;
          lens.uniforms.uKeep!.value = f.keep;
          lens.uniforms.uMax!.value = Math.min(W, H) * 0.5 * 0.026;
          pass(lens, lensed);
        }
        u.uOpen.value = open;
        u.uLens.value = lensed.texture;
        bright.uniforms.uMap.value = picture.texture;
        bright.uniforms.uPx.value.set(1 / W, 1 / H);
        pass(bright, blurA);
        const soften = (src: THREE.WebGLRenderTarget, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, times: number) => {
          let from = src;
          for (let i = 0; i < times; i += 1) {
            blur.uniforms.uMap.value = from.texture;
            blur.uniforms.uDir.value.set((i + 1) / b.width, 0);
            pass(blur, b);
            blur.uniforms.uMap.value = b.texture;
            blur.uniforms.uDir.value.set(0, (i + 1) / b.height);
            pass(blur, a);
            from = a;
          }
        };
        soften(blurA, blurA, blurB, 2);
        soften(f.haze > 0.02 ? picture : blurA, wideA, wideB, 2);
        u.uMap.value = picture.texture;
        u.uGlow.value = blurA.texture;
        u.uWide.value = wideA.texture;
        u.uHaze.value = f.haze;
        u.uDepth.value = main.depthTexture;
        u.uNear.value = world.camera.near;
        u.uFar.value = world.camera.far;
        u.uKeep.value = f.set === 'ball' || f.set === 'room' ? 1 : 0;
        u.uFringe.value = f.set === 'tunnel' ? 0.006 : f.drawn > 0.5 ? 0 : 0.0016;
        flash = f.flash;
        const [x, y] = tearPoint(W, H);
        u.uAt.value.set(x, 1 - y);
      }
      u.uAspect.value = W / H;
      u.uFlash.value = flash;
      u.uSeed.value = Math.floor(t * 24) % 97;
      pass(finish, null);
      paintOverlay(ctx, words.width, words.height, t, { cast, quest: theQuest, project: (at) => world.project(at), log: onText });
    },
    dispose() {
      world.dispose();
      main.depthTexture?.dispose();
      for (const r of [main, drawnOver, blurA, blurB, wideA, wideB, lit, airA, airB, lensed]) r.dispose();
      for (const m of [bright, blur, finish, pencil, air, over, lens]) m.dispose();
      flatTexture.dispose();
      quad.geometry.dispose();
      renderer.dispose();
    },
  };
  return film;
}
