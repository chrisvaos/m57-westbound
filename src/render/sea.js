// Open water at sea level: a disc that follows the camera, over the surveyed shoreline. Shallow water shows the aerial photo of the bottom through it.
import * as THREE from 'three';
import { NOISE } from './terrain.js';
export class Sea {
  constructor(scene, sky, reg) {
    const g = new THREE.BufferGeometry(), P = [0, 0, 0], I = [], S = 72, R = [40, 160, 600, 2000, 7000, 24000, 90000]; for (const r of R) for (let k = 0; k < S; k++) P.push(Math.cos(k / S * 6.28319) * r, 0, Math.sin(k / S * 6.28319) * r);
    for (let k = 0; k < S; k++) I.push(0, 1 + (k + 1) % S, 1 + k); for (let q = 0; q < R.length - 1; q++) for (let k = 0; k < S; k++) { const a = 1 + q * S + k, b = 1 + q * S + (k + 1) % S; I.push(a, b, a + S, b, b + S, a + S); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const warm = reg === 'keys'; this.u = { top: sky.top, hor: sky.hor, sun: sky.sun, sc: sky.sc, t: sky.t, org: { value: new THREE.Vector2() }, lum: { value: 1 }, fog: { value: 1e-5 }, deep: { value: new THREE.Color(...(warm ? [.012, .150, .185] : [.008, .050, .085])) }, shal: { value: new THREE.Color(...(warm ? [.075, .42, .39] : [.02, .12, .16])) }, body: { value: warm ? .62 : .9 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 w;uniform vec3 top,hor,sun,sc,deep,shal;uniform vec2 org;uniform float t,lum,fog,body;${NOISE}
float wv(vec2 p){return vn(p*.055+vec2(t*.10,t*.05))*2.2+vn(p*.21-vec2(t*.22,-t*.12))*.62+vn(p*.83+vec2(-t*.5,t*.4))*.15;}
void main(){\n#include <logdepthbuf_fragment>\nvec2 p=w.xz+org;vec3 v=w-cameraPosition;float d=length(v);v/=d;float e=max(.25,d*.004),k=1.-smoothstep(150.,2600.,d);float h=wv(p);vec3 n=normalize(vec3((h-wv(p+vec2(e,0.)))/e*.16*(k+.12),1.,(h-wv(p+vec2(0.,e)))/e*.16*(k+.12)));
vec3 r=reflect(v,n);r.y=abs(r.y);float f=.02+.98*pow(1.-clamp(dot(-v,n),0.,1.),5.);f=min(f,mix(.75,.55,smoothstep(300.,6000.,d)));vec3 sk=mix(hor,top,1.-exp(-r.y*4.2));float mu=max(dot(r,sun),0.);
vec3 b=mix(deep,shal,smoothstep(.35,.75,fbm(p*.0011)))*lum;vec3 c=mix(b,sk,f)+sc*(pow(mu,420.)*5.+pow(mu,60.)*.22)*(.25+.75*k);float a=mix(body,1.,f);a=mix(a,1.,smoothstep(1500.,9000.,d));
float q=d*fog;c=mix(c,hor,1.-exp(-q*q));gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.m.frustumCulled = false; this.m.renderOrder = -2; scene.add(this.m);
  }
  update(cam, org, L, fog) { this.m.position.set(cam.x, 0, cam.z); this.u.org.value.set(((org.x % 4096) + 4096) % 4096, ((org.z % 4096) + 4096) % 4096); this.u.lum.value = L.night ? .05 : L.amb * .55; this.u.fog.value = fog; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); }
}
