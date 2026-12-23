/**
 * The hand both worlds are drawn by. Lines go round everything in the solid
 * world wherever its depth or its tone breaks, wobbling eight times a second
 * like the pencil in the flat one, over the same paper. `uDrawn` takes it all
 * the way: 1 is a pencil drawing on grey paper, with no colour but what a thing
 * brings along (its `stain`, one less the picture's fourth channel): him, faded,
 * and the slimes. 0 is full colour with the lines kept, and between them the
 * colour runs in from a point like wet paint. `uNight` turns the page over: light
 * pencil on dark paper, shading what is lit, as in the opening.
 */

import * as THREE from 'three';

export function inkPass(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      uMap: { value: null }, uDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 2000 },
      uDrawn: { value: 0 }, uFrom: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1.78 }, uBoil: { value: 0 }, uLine: { value: 1 }, uTone: { value: new THREE.Color('#2A1238') },
      uNight: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uMap,uDepth; uniform vec2 uPx,uFrom; uniform vec3 uTone; uniform float uNear,uFar,uDrawn,uAspect,uBoil,uLine,uNight;
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float far(vec2 u){ float z=texture2D(uDepth,u).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      float tone(vec2 u){ return dot(min(texture2D(uMap,u).rgb,vec3(1.2)),vec3(.35,.45,.2)); }
      // Where one thing ends and another begins, drawn with a hand that is not quite steady.
      vec2 lines(vec2 u,float r){ vec2 a=vec2(uPx.x*r,0.),b=vec2(0.,uPx.y*r); float d=far(u),l=far(u-a),R=far(u+a),t=far(u+b),m=far(u-b);
        float e=(abs(l+R-2.*d)+abs(t+m-2.*d))/d; float g=length(vec2(tone(u+a)-tone(u-a),tone(u+b)-tone(u-b))); return vec2(smoothstep(.012,.05,e)*(1.-smoothstep(120.,420.,d)),smoothstep(.13,.34,g)); }
      float stroke(vec2 P,float dir,float gap,float k){ float c=cos(dir),s=sin(dir); vec2 q=vec2(c*P.x+s*P.y,-s*P.x+c*P.y)*k; q.y+=(vn(q*vec2(.012,.05)+uBoil*3.)-.5)*9.; float l=abs(fract(q.y/gap)-.5)*2.; return smoothstep(.62,.95,l)*(.45+.55*vn(q*vec2(.02,.4)+uBoil)); }
      void main(){
        vec2 P=vUv/uPx; float k=1./(uPx.y*1080.);
        vec2 w=(vec2(vn(P*.018*k+uBoil*7.),vn(P*.018*k+31.+uBoil*5.))-.5)*uPx*3.2/k;
        float r=(.85+.5*vn(P*.01*k+3.))/k*uLine; vec2 L=lines(vUv+w,r);
        vec3 c=texture2D(uMap,vUv).rgb; float grain=vn(P*.55*k)*.5+vn(P*.21*k+9.)*.5;
        // Colour: the line darkens what it crosses, and light sources are left alone.
        float bright=smoothstep(1.05,1.5,max(c.r,max(c.g,c.b)));
        vec3 paint=mix(c,min(c*.26+uTone*.35,uTone+.10),L.x*.85*(1.-bright)); paint*=.955+.09*grain;
        vec3 o=paint;
        if(uDrawn>.001){
          // Pencil: every line gone over twice, never in quite the same place, and shade put down in strokes.
          vec2 w2=(vec2(vn(P*.011*k+uBoil*3.+70.),vn(P*.011*k+13.+uBoil*9.))-.5)*uPx*11./k; vec2 M=lines(vUv+w2,r*.8);
          float press=.62+.55*vn(P*.035*k+5.); float ln=max(max(L.x,L.y*.55)*press,max(M.x,M.y*.4)*.42);
          float d=far(vUv+w); float sky=smoothstep(170.,320.,d); float c0=tone(vUv+w); float dark=smoothstep(.42,.08,c0)*(1.-sky);
          float shade=stroke(P,.72,7.,k)*dark*.62+stroke(P,2.35,8.,k)*smoothstep(.55,1.,dark)*.5+stroke(P,.55,13.,k)*sky*smoothstep(.35,.9,vUv.y+.25*vn(P*.004*k))*.30;
          float tooth=.55+.75*vn(P*.8*k); float lead=clamp(ln+shade*tooth,0.,1.)*(.72+.38*tooth);
          vec4 raw=texture2D(uMap,vUv+w); float keep=clamp(1.-raw.a,0.,1.); vec3 hue=min(raw.rgb,vec3(1.3)); float lum=dot(hue,vec3(.3,.5,.2)); float pool=.82+.3*vn(P*.012*k+20.); vec3 pen;
          if(uNight<.5){
            vec3 paper=vec3(.815,.795,.79)*(.955+.07*grain)*(1.-.10*vn(P*.004*k)); vec3 graphite=vec3(.115,.10,.155);
            // Greys everywhere; paint only on what brought its own, and thin.
            vec3 page=paper*mix(.66,1.10,smoothstep(.05,.75,c0)); vec3 faded=mix(vec3(lum),hue,keep*keep*.8)*mix(.86,.98,keep)*pool+.05;
            pen=mix(page,faded,smoothstep(.12,.5,keep)*.86); pen=mix(pen,graphite,clamp(lead,0.,.94));
          } else {
            float pink=clamp((min(c.r,c.b*1.25)-c.g)*2.4-.16,0.,1.); float hit=smoothstep(.16,.62,c0);
            float chalk=stroke(P,.72,8.,k)*hit*.42+stroke(P,2.35,9.,k)*smoothstep(.5,1.,c0)*.34;
            vec3 inkc=mix(vec3(.84,.80,.97),vec3(1.,.50,.78),pink*.85); vec3 page=mix(vec3(.066,.051,.140),vec3(.150,.122,.285),hit)*(.93+.14*grain)+vec3(.30,.06,.20)*pink*hit;
            pen=mix(page,inkc,clamp(ln*1.05+chalk*tooth,0.,.96)); pen=mix(pen,raw.rgb,smoothstep(.55,.95,keep)*(1.-ln*.25));
          }
          vec2 q=(vUv-uFrom)*vec2(uAspect,1.); float reach=length(q)+(vn(q*5.)*.55+vn(q*13.)*.25-.4)*.42; float front=(1.-uDrawn)*2.5-.35; float wet=smoothstep(front+.03,front-.03,reach);
          float rim=smoothstep(.10,.0,abs(reach-front))*step(uDrawn,.999);
          o=mix(pen,paint,uDrawn>.999?0.:wet); o=mix(o,o*vec3(1.05,.62,.78),rim*.6);
        }
        gl_FragColor=vec4(o,1.);
      }`,
  });
}
