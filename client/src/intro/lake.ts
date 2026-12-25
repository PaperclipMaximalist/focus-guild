/**
 * The floor inside the crystal: black water, dead still, with the day's hours
 * let into it in light. Everything above it is drawn a second time from below.
 */

import * as THREE from 'three';
import { lamp } from './materials';
import { NOISE } from './toon';

const HORIZON = 90;

export function lake(renderer: THREE.WebGLRenderer, deep: boolean) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
  const below = new THREE.PerspectiveCamera(), size = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: { ...lamp, uFill: { value: 0 }, uPulse: { value: -1 }, uSeen: { value: target.texture }, uView: { value: new THREE.Matrix4() }, uDeep: { value: deep ? 1 : 0 } },
    vertexShader: 'uniform mat4 uView; varying vec3 vWorld; varying vec4 vSeen; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; vSeen=uView*w; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec3 vWorld; varying vec4 vSeen; uniform sampler2D uSeen; uniform vec3 uMist; uniform float uFill,uPulse,uMistK,uDim,uTime,uDeep;
      float ring(float r,float at,float w){ return smoothstep(w,0.,abs(r-at)); }
      void main(){
        vec2 p=vWorld.xz; float r=length(p),a=fract(atan(p.x,-p.y)/6.28318+1.); vec3 v=cameraPosition-vWorld; float far=length(v); v/=far;
        // Barely moving: long slow swells, and a ring that runs out when something happens.
        vec2 sway=vec2(vnoise(p*.55+uTime*.16),vnoise(p*.55+40.-uTime*.13))-.5; sway+=(vec2(vnoise(p*2.1-uTime*.3),vnoise(p*2.1+9.+uTime*.26))-.5)*.35;
        float wave=uPulse>0.?exp(-pow((r-uPulse)*.9,2.)):0.; vec2 uv=vSeen.xy/vSeen.w*.5+.5; uv+=sway*vec2(.010,.030)+wave*normalize(p+1e-3)*.03;
        vec3 seen=texture2D(uSeen,clamp(uv,.002,.998)).rgb; vec3 soft=(texture2D(uSeen,clamp(uv+vec2(0.,.008),.002,.998)).rgb+texture2D(uSeen,clamp(uv-vec2(0.,.008),.002,.998)).rgb+seen)/3.;
        float grazing=pow(1.-max(v.y,0.),2.6); vec3 c=vec3(.022,.014,.066); c+=min(soft,vec3(1.6))*mix(.52,.95,grazing)*uDeep+uMist*.4*(1.-uDeep);
        vec3 pink=vec3(1.,.52,.72),blue=vec3(.47,.89,1.),gold=vec3(1.,.76,.42); float px=fwidth(r)*1.2;
        float hour=abs(fract(a*24.)-.5)*2.,quarter=abs(fract(a*96.)-.5)*2.; float w1=.022*24./6.28/max(r,1.);
        float marks=step(1.-w1*2.4,hour)*smoothstep(10.1,10.,r)*smoothstep(8.7,8.8,r)+step(1.-w1*4.5,quarter)*smoothstep(10.1,10.,r)*smoothstep(9.5,9.6,r)*.7;
        c+=gold*(ring(r,10.2,.05+px)+ring(r,8.6,.03+px)*.8+ring(r,13.6,.04+px)*.6+marks*.8)*.85;
        float band=smoothstep(8.7,8.8,r)*smoothstep(10.1,10.,r)*step(a,uFill); c+=mix(pink,vec3(1.,.64,.30),a)*band*.30;
        float rune=step(.62,hash(floor(vec2(a*150.,r*3.2))))*step(.3,fract(a*150.))*step(.35,fract(r*3.2))*smoothstep(12.0,12.1,r)*smoothstep(13.3,13.2,r); c+=blue*rune*.22;
        c+=pink*wave*.55+blue*ring(r,3.0,.03+px)*.7;
        c+=vec3(1.,.28,.66)*exp(-r*.34)*.35;
        float f=smoothstep(60.,${(HORIZON * 2.6).toFixed(1)},far); c=mix(c,vec3(.80,.36,.56),f*.85);
        gl_FragColor=vec4(c*(1.-uDim),1.);
      }`,
  });
  material.addEventListener('dispose', () => target.dispose());
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(HORIZON * 3, 96), material);
  mesh.rotation.x = -Math.PI / 2;
  const plane = new THREE.Plane(), q = new THREE.Vector4(), ahead = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    mesh, material,
    reflect(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
      if (!deep) return;
      renderer.getSize(size);
      const w = Math.max(4, Math.ceil(size.x / 2)), h = Math.max(4, Math.ceil(size.y / 2));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      cam.getWorldDirection(ahead);
      up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      below.position.set(cam.position.x, -cam.position.y, cam.position.z);
      below.up.set(up.x, -up.y, up.z);
      below.lookAt(below.position.x + ahead.x, below.position.y - ahead.y, below.position.z + ahead.z);
      below.near = cam.near; below.far = cam.far;
      below.updateMatrixWorld();
      below.projectionMatrix.copy(cam.projectionMatrix);
      // The picture comes out mirrored left to right; asking for the same place through the same lens puts it right.
      material.uniforms.uView!.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
      // Nothing from under the water: the near side of the lens is laid along its surface.
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.02, 0)).applyMatrix4(below.matrixWorldInverse);
      const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = below.projectionMatrix.elements;
      q.set((Math.sign(c.x) + e[8]!) / e[0]!, (Math.sign(c.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
      c.multiplyScalar(2 / c.dot(q));
      e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
      mesh.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, below);
      renderer.setRenderTarget(null);
      mesh.visible = true;
    },
  };
}
