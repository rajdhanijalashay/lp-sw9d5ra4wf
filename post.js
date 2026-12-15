// Last step before the screen: the overlay is drawn off-screen, then given the same softness and grain as the camera picture.
import * as THREE from 'three';
export function createPost(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const U = { t: { value: rt.texture }, px: { value: new THREE.Vector2() }, s: { value: 0 }, n: { value: 0 }, cell: { value: 2 }, seed: { value: 0 } }, size = new THREE.Vector2();
  const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float s,n,cell,seed;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+seed); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec4 c=texture(t,v);
  if(s>.2){ vec4 a=c; float w=1.0; for(int i=0;i<16;i++){ float f=float(i)+.5, r=sqrt(f/16.0)*2.1, g=exp(-.5*r*r), q=f*2.39996; a+=texture(t,v+vec2(cos(q),sin(q))*r*s*px)*g; w+=g; } c=a/w; }
  vec2 g=gl_FragCoord.xy/cell, i=floor(g), f=fract(g); float z=mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y)-.5;
  c.rgb=clamp(c.rgb+z*n*2.5*c.a,0.0,c.a); o=c; }` })); quad.frustumCulled = false; scene.add(quad);
  return {
    // sigma: blur in css pixels; grain: standard deviation 0..1; pixel: size of one camera pixel in css pixels
    render(world, camera, sigma, grain, pixel) {
      renderer.getDrawingBufferSize(size); if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      const d = renderer.getPixelRatio(); U.px.value.set(1 / size.x, 1 / size.y); U.s.value = sigma * d; U.n.value = grain; U.cell.value = Math.max(1, pixel * d); U.seed.value = Math.random();
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(world, camera); renderer.setRenderTarget(null); renderer.render(scene, cam);
    },
  };
}
