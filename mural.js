// Compositor: one plane for the painted world (print / clean plate / sky), one mesh for the people. Everything is clipped to the frame.
import * as THREE from 'three';
import { Sink, clamp, ss, lerp } from './rig.js';
import { createShow, DUR, PERIOD, EXT } from './choreo.js';

export const W = 1280, H = 1574, ASPECT = H / W;
export { DUR };
const COMMON = `
precision highp float;
uniform float uCam, uZoom, uCx, uWarm, uT, uSil; // uSil: dev view, people in solid black
uniform vec3 uLight[9]; uniform float uFeather,uOut,uOver;
// the room's light on the print, as the camera sees it (match.js); f = 0..1 across the picture
vec3 relight(vec3 c, vec2 f){ float x=2.0*f.x-1.0, y=1.0-2.0*f.y; vec3 g=uLight[0]+uLight[1]*x+uLight[2]*y+uLight[3]*x*x+uLight[4]*x*y+uLight[5]*y*y; return clamp(c*g+uLight[6]+uLight[7]*x+uLight[8]*y,0.0,1.0); }
// the picture runs uOut pixels past the print's edge, so the print cannot peep out around it, then fades over uFeather pixels
float rim(vec2 f){ if(uFeather<1e-3) return 1.0; vec2 d=min(f,1.0-f)/max(fwidth(f),vec2(1e-6)); return smoothstep(-uOut-uFeather,-uOut,min(d.x,d.y)); }
vec2 world(vec2 f){ vec2 p = vec2(f.x*1280.0, f.y*1574.0); return vec2((p.x-640.0)/uZoom+uCx, (p.y-787.0)/uZoom+787.0+uCam); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 grade(vec3 c, vec2 w){ float g=uWarm; float l=dot(c,vec3(.3,.59,.11)); vec3 k=mix(vec3(1.0),vec3(1.13,1.015,.9),g); c*=k; return c+(hash(floor(w*1.4))-.5)*.010; }
`;

export async function createMural({ base = './', maxAniso = 4 } = {}) {
  const once = (url) => new Promise((res, rej) => { const k = setTimeout(() => rej(new Error('timed out')), 20000); new THREE.TextureLoader().load(url, (t) => { clearTimeout(k); res(t); }, undefined, () => { clearTimeout(k); rej(new Error('failed')); }); });
  const load = async (n) => { // weak connections: three tries with a growing pause
    for (let i = 0; ; i++) try {
      const t = await once(base + n + (i ? '?r=' + i : '')); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = maxAniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
    } catch (e) { if (i >= 2) throw new Error('could not load ' + n); await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
  };
  const [tPrint, tPlate, tExt] = await Promise.all(['print.jpg', 'plate.jpg', 'sky.jpg'].map(load));
  const U = { uCam: { value: 0 }, uZoom: { value: 1 }, uCx: { value: 640 }, uWarm: { value: 0 }, uT: { value: 0 }, uPrint: { value: 1 }, uOp: { value: 1 }, uSun: { value: 900 }, uGlow: { value: 0 }, uSweep: { value: -1 }, uSil: { value: 0 }, uFeather: { value: 0 }, uOut: { value: 0 }, uOver: { value: 0 }, uLight: { value: [[1, 1, 1], ...Array(8).fill([0, 0, 0])].map((v) => new THREE.Vector3(...v)) },
    tPrint: { value: tPrint }, tPlate: { value: tPlate }, tExt: { value: tExt } };
  const group = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, ASPECT), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'out vec2 vE; uniform float uOver; void main(){ float k=1.0+2.0*uOver; vE=(vec2(uv.x,1.0-uv.y)-.5)*k+.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy*k,0.0,1.0); }',
    fragmentShader: COMMON + `
in vec2 vE; out vec4 o; uniform sampler2D tPrint,tPlate,tExt; uniform float uPrint,uOp,uSun,uGlow,uSweep;
const float E=${EXT.toFixed(1)}, P=${PERIOD.toFixed(1)};
vec3 tx(sampler2D s, vec2 w, float h, vec2 dx, vec2 dy){ vec2 k=vec2(1.0/1280.0,1.0/h); vec2 q=w*k; q.y=1.0-q.y; vec2 g=vec2(1.0,-1.0)*k; return textureGrad(s,q,dx*g,dy*g).rgb; }
float bar(vec2 p, vec2 c, float hw, float r){ p-=c; p.x=max(abs(p.x)-hw,0.0); return length(p)-r; }
void main(){
  vec2 vF=clamp(vE,0.0005,0.9995), w=world(vF), dx=dFdx(w), dy=dFdy(w); float aa=max(length(dy),.4); vec3 c; float edit=1.0;
  if(w.y< -E){ c=tx(tPrint,vec2(w.x,w.y+P),1574.0,dx,dy); edit=0.0; }
  else if(w.y<0.0) c=tx(tExt,vec2(w.x,w.y+E),E,dx,dy);
  else if(w.y<=1574.0){ c=tx(tPlate,w,1574.0,dx,dy); if(uPrint>0.0) c=mix(c,tx(tPrint,w,1574.0,dx,dy),uPrint); edit=1.0-uPrint; }
  else c=tx(tExt,vec2(w.x,w.y-1574.0),E,dx,dy);
  float top=397.4+w.x*.0017; // top edge of the tall block
  if(edit>0.0){
    // light drifting over the blocks, like sun through a high window
    float s=(w.x*.86+w.y*.5)/1900.0; float band=smoothstep(.0,.10,s-uSweep)*(1.0-smoothstep(.16,.30,s-uSweep)); c+=c*band*.13*edit*step(0.0,w.y);
    if(uGlow>0.0 && w.y>-640.0){ // the sky itself warms as the sun comes up
      float sky=w.y<top?1.0:(w.x>724.0&&w.y<806.9)||w.x>1193.5||w.x<23.0?1.0:0.0;
      vec3 a=mix(vec3(.89,.69,.50),vec3(.80,.585,.47),smoothstep(-320.0,330.0,w.y)); a=mix(a,vec3(.55,.53,.54),smoothstep(380.0,900.0,w.y));
      c=mix(c,a+(c-vec3(.36,.45,.47))*.10,sky*uGlow*.86*smoothstep(-640.0,-420.0,w.y));
    }
    if((w.y<top+2.0||(w.x>724.0&&w.y<806.9)||w.x<23.0) && uGlow>0.0){
      float horizon=1.0-smoothstep(top-aa,top+aa,w.y); horizon=(w.x>724.0||w.x<23.0)?1.0-smoothstep(500.0,1000.0,w.y):horizon;
      vec2 sc=vec2(388.0,uSun); float d=length(w-sc), R=268.0;
      float halo=exp(-max(d-R,0.0)/260.0)*uGlow; c=mix(c,vec3(.97,.70,.45),halo*.42*horizon*smoothstep(-1180.0,-620.0,w.y));
      vec3 disc=mix(vec3(1.0,.86,.62),vec3(.93,.50,.25),smoothstep(-R,R,w.y-sc.y)); float m=1.0-smoothstep(R-aa,R+aa,d); c=mix(c,disc,m*horizon*smoothstep(0.0,.12,uGlow));
      float t=uT*5.0; // flat drifting clouds
      float b=min(bar(w,vec2(905.0-t*1.3,-95.0),92.0,15.0),min(bar(w,vec2(985.0-t*1.3,-66.0),70.0,15.0),min(bar(w,vec2(120.0+t,-330.0),85.0,14.0),bar(w,vec2(188.0+t,-302.0),88.0,14.0))));
      b=min(b,min(bar(w,vec2(820.0-t*.7,-470.0),120.0,13.0),bar(w,vec2(900.0-t*.7,-444.0),70.0,13.0)));
      c=mix(c,vec3(.97,.86,.74),(1.0-smoothstep(-aa,aa,b))*.62*smoothstep(0.1,.7,uGlow));
    }
    c=mix(c,grade(c,w),edit);
  }
  if(uSil>0.5) c=mix(vec3(.93),c,.10);
  o=vec4(relight(c,vF),uOp*rim(vE));
}` }));
  bg.renderOrder = 10; group.add(bg);

  const S = new Sink(26000), geo = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(S.pos, 2).setUsage(THREE.DynamicDrawUsage), ca = new THREE.BufferAttribute(S.col, 4, true).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pa); geo.setAttribute('rgb', ca);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const fig = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `in vec4 rgb; out vec4 vC; out vec2 vF; out vec2 vW; uniform float uCam,uZoom,uCx; void main(){ vec2 p2=position.xy; vW=p2; vC=rgb; vec2 p=vec2((p2.x-uCx)*uZoom+640.0,(p2.y-uCam-787.0)*uZoom+787.0); vF=vec2(p.x/1280.0,p.y/1574.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(vF.x-.5,(.5-vF.y)*${ASPECT.toFixed(6)},0.0,1.0); }`,
    fragmentShader: COMMON + `in vec4 vC; in vec2 vF,vW; out vec4 o; uniform float uPrint,uOp; void main(){ if(vF.x< -uOver||vF.x>1.0+uOver||vF.y< -uOver||vF.y>1.0+uOver) discard; if(uSil>0.5){ o=vec4(0.0,0.0,0.0,vC.a); return; } vec4 q=vec4(vW.y< -${EXT.toFixed(1)}?vC.rgb:grade(vC.rgb,vW),vC.a*uOp*(vW.y< -${EXT.toFixed(1)}?1.0:1.0-uPrint)); o=vec4(relight(q.rgb,vF),q.a*rim(vF)); }` }));
  fig.renderOrder = 11; fig.frustumCulled = false; group.add(fig);

  const show = createShow();
  let t = -1;
  const api = {
    group, DUR, show, uniforms: U,
    setOpacity(o) { U.uOp.value = o; },
    setTime(nt) {
      t = ((nt % DUR) + DUR) % DUR; const f = show.frame(t); if (U.uSil.value) f.print = 0;
      U.uT.value = t; U.uCam.value = f.cam; U.uZoom.value = f.zoom; U.uCx.value = f.cx; U.uWarm.value = f.warm; U.uPrint.value = f.print; U.uSun.value = f.sun; U.uGlow.value = f.glow; U.uSweep.value = f.sweep;
      S.reset(); if (f.print < 1 || f.cam < -900) show.draw(S, t, f);
      fig.visible = S.n > 0; geo.setDrawRange(0, S.n); pa.clearUpdateRanges(); ca.clearUpdateRanges(); pa.addUpdateRange(0, S.n * 2); ca.addUpdateRange(0, S.n * 4); pa.needsUpdate = ca.needsUpdate = true;
      return f;
    },
    get time() { return t; }, print: tPrint.image,
    setLight(P) { for (let k = 0; k < 9; k++) U.uLight.value[k].set(P[0][k], P[1][k], P[2][k]); },
    // u,v: 0..1 from the top-left of the painting
    tap(u, v) { const x = (u * W - 640) / U.uZoom.value + U.uCx.value, y = (v * H - 787) / U.uZoom.value + 787 + U.uCam.value; return show.tap(x, y, t); },
    tris: () => S.n / 3,
  };
  api.setTime(0);
  return api;
}
