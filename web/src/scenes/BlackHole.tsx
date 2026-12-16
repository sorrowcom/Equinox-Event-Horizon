// EVENT HORIZON: a ray-traced Schwarzschild black hole.
//
// Every pixel's light ray is integrated backwards through the hole's gravity (the photon equation
// a = -1.5 h² r / |r|⁵, in units where the Schwarzschild radius is 1). Rays that fall below r = 1 are
// captured (the shadow); rays that cross the disk plane pick up the accretion disk, which rotates at
// Keplerian speed with differential turbulence, relativistic Doppler beaming and gravitational
// redshift; rays that escape sample a procedural starfield in their bent direction, which is what
// lenses the stars. Rays that pass far from the hole skip the integration and use the weak-field
// deflection instead, which keeps most of the screen cheap.
//
// Infalling dust is drawn as points with the same camera, so it lines up with the traced image.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { introClock } from "./introClock";

export type BlackHoleParams = {
	diskA: string; // inner, hottest
	diskB: string; // outer
	rotation: number; // 0..3
	tilt: number; // camera elevation above the disk, degrees
	distance: number; // 0.6..1.6, multiplies the base camera distance
	lensing: number; // 0..1.5
	bloom: number; // 0..2
	particles: number; // 0..1
	stars: number; // 0..1.5
	starTint: string;
	exposure: number; // 0.4..2
	doppler: number; // 0..1.2
	diskSize: number; // 0.5..1.5, outer radius
	turbulence: number; // 0..1.5
	disk: number; // 0..1.5, how much light the disk gives off
	steps: number; // integration budget
	speed: number; // animation speed
	/** Where the hole's centre sits on screen, as a fraction of the viewport (0..1 from top-left). */
	focus: [number, number];
};

const vert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const frag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime, uDiskTime;
uniform mat4 uCamWorld, uProjInv;
uniform vec3 uCamPos;
uniform vec3 uDiskA, uDiskB, uStarTint;
uniform float uDiskGain, uLens, uBloom, uStars, uExposure, uDoppler, uIn, uOut, uTurb, uForm, uStarFade;
uniform int uSteps;

float hash3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise3(p); p=p*2.07+vec3(1.7,9.2,3.1); a*=.5; } return v; }

// Starfield in direction space: three layers of hashed cells, plus a faint dust band.
vec3 starLayer(vec3 d, float scale, float keep){
  vec3 c = d*scale; vec3 id = floor(c); vec3 f = fract(c)-0.5;
  float h = hash3(id);
  if (h < keep) return vec3(0.0);
  vec3 off = (vec3(hash3(id+11.1), hash3(id+23.7), hash3(id+37.3))-0.5)*0.7;
  float dist = length(f-off);
  float b = pow((h-keep)/(1.0-keep), 2.0);
  float tw = 0.75 + 0.25*sin(uTime*(1.0+h*3.0) + h*90.0);
  float core = exp(-dist*dist*520.0/ (0.6+b*3.0));
  vec3 tint = mix(vec3(1.0), mix(vec3(1.0,0.82,0.62), vec3(0.72,0.84,1.0), hash3(id+5.0)), 0.55);
  return tint * core * (0.7 + 4.0*b) * tw;
}
vec3 sky(vec3 d){
  vec3 s = starLayer(d, 90.0, 1.0-0.02*uStars) + starLayer(d, 190.0, 1.0-0.014*uStars)*0.7 + starLayer(d, 36.0, 1.0-0.006*uStars)*1.6;
  float band = exp(-pow((d.y*0.9 + d.x*0.35)*3.2, 2.0));
  float neb = fbm(d*3.2 + 4.0) * band;
  s += uStarTint * neb * neb * 0.3 * uStars;
  return s * uStarFade;
}

// Accretion disk at point q (on the y = 0 plane) seen along ray direction v.
vec4 disk(vec3 q, vec3 v){
  float r = length(q.xz);
  float ang = atan(q.z, q.x);
  float x = uIn / r;
  float edgeIn = smoothstep(uIn*0.96, uIn*1.18, r);
  float edgeOut = 1.0 - smoothstep(uOut*0.55, uOut, r);
  float form = smoothstep(0.0, 1.0, uForm*1.6 - (r-uIn)/(uOut-uIn)*0.6);
  // Keplerian shear, without winding forever: two phases half a period apart, crossfaded.
  float om = 1.8 * pow(r, -1.5);
  const float P = 24.0;
  float t1 = mod(uDiskTime, P), t2 = mod(uDiskTime + P*0.5, P);
  float w = abs(t1/P*2.0 - 1.0);
  float a1 = ang + om*t1, a2 = ang + om*t2;
  vec3 c1 = vec3(cos(a1)*r, sin(a1)*r, r*0.0);
  vec3 c2 = vec3(cos(a2)*r, sin(a2)*r, r*0.0);
  // Stretched along the orbit: slow variation in angle, fast in radius.
  float n1 = fbm(vec3(c1.xy*0.55, r*2.3));
  float n2 = fbm(vec3(c2.xy*0.55 + 17.0, r*2.3));
  float n = mix(n1, n2, w);
  float streak = 0.55 + 0.9*(n - 0.45)*uTurb;
  float rings = 0.94 + 0.06*sin(r*9.0 + n*5.0);
  float bright = pow(x, 2.3) * edgeIn * edgeOut * max(streak, 0.05) * rings * form;
  // Doppler beaming: the disk orbits anticlockwise seen from above.
  vec3 vt = normalize(vec3(-q.z, 0.0, q.x));
  float beta = clamp(sqrt(0.5 / max(r - 0.5, 0.6)), 0.0, 0.75);
  float cosT = dot(vt, -normalize(v));
  float g = sqrt(1.0 - beta*beta) / (1.0 - beta*cosT);
  float grav = sqrt(max(1.0 - 1.0/r, 0.05));
  float boost = pow(mix(1.0, g, uDoppler), 3.0) * grav;
  vec3 col = mix(uDiskB, uDiskA, smoothstep(0.15, 0.95, x));
  col = mix(col, vec3(1.0, 0.97, 0.92), smoothstep(0.75, 1.0, x)*0.45);
  // Approaching side shifts toward white-blue, receding toward deep red.
  col *= mix(vec3(1.0), g > 1.0 ? vec3(0.92, 0.97, 1.12) : vec3(1.12, 0.78, 0.6), clamp(abs(g-1.0)*1.6*uDoppler, 0.0, 1.0));
  float alpha = clamp(bright * 2.6, 0.0, 0.97);
  return vec4(col * bright * boost * 6.0 * uDiskGain, alpha * min(uDiskGain, 1.0));
}

void main(){
  vec2 ndc = vUv*2.0 - 1.0;
  vec4 view = uProjInv * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize((uCamWorld * vec4(view.xyz / view.w, 0.0)).xyz);
  vec3 p = uCamPos;
  vec3 v = dir;
  vec3 L = cross(p, v);
  float h2 = dot(L, L);
  float b = sqrt(h2);
  vec3 col = vec3(0.0);
  float T = 1.0;
  float glow = 0.0, haze = 0.0;

  if (b > uOut * 1.25 + 6.0 || uLens < 0.01) {
    // Weak field: one analytic crossing of the disk plane, and the bent sky direction.
    if (abs(v.y) > 1e-4) {
      float t = -p.y / v.y;
      if (t > 0.0) {
        vec3 q = p + v*t;
        float rq = length(q.xz);
        if (rq > uIn && rq < uOut) { vec4 d = disk(q, v); col += d.rgb*d.a; T *= 1.0 - d.a; }
      }
    }
    vec3 toHole = normalize(-p - v*dot(-p, v));
    vec3 bent = normalize(v + toHole * (2.0/b) * uLens);
    col += T * sky(bent);
  } else {
    bool escaped = false;
    for (int i = 0; i < 400; i++) {
      if (i >= uSteps) break;
      float r = length(p);
      float dt = clamp(0.09*(r - 0.8), 0.02, 1.6);
      vec3 acc = -1.5 * h2 * p / pow(r, 5.0) * uLens;
      vec3 vn = v + acc*dt;
      vec3 pn = p + vn*dt;
      glow += exp(-pow((r - 1.5)*3.2, 2.0)) * dt;
      float rr = length(p.xz);
      haze += exp(-abs(p.y)*3.0) * smoothstep(uOut, uIn, rr) * smoothstep(uIn*0.8, uIn*1.6, rr) * dt;
      if (p.y * pn.y < 0.0) {
        float f = p.y / (p.y - pn.y);
        vec3 q = mix(p, pn, f);
        float rq = length(q.xz);
        if (rq > uIn && rq < uOut) { vec4 d = disk(q, vn); col += T*d.rgb*d.a; T *= 1.0 - d.a; }
      }
      p = pn; v = vn;
      if (length(p) < 1.0) { T = 0.0; break; }
      if (length(p) > 70.0 && dot(p, v) > 0.0) { escaped = true; break; }
      if (T < 0.015) break;
    }
    // Only rays that get away carry the photon-ring glow: the ones that fall in stay black.
    if (escaped) col += T * (sky(normalize(v)) + vec3(1.0, 0.95, 0.88) * pow(glow, 1.25) * 0.42 * uBloom * uForm);
    col += mix(uDiskB, uDiskA, 0.45) * haze * 0.03 * uBloom * uForm * (escaped ? 1.0 : 0.35);
  }
  col = 1.0 - exp(-col * uExposure);
  col = pow(col, vec3(0.9));
  // Fine grain hides banding in the dark gradients.
  col += (hash3(vec3(gl_FragCoord.xy, uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const dustVert = /* glsl */ `
attribute vec4 aOrbit; // r0, angle0, inflow speed, seed
uniform float uTime, uIn, uOut, uPx, uForm;
uniform vec3 uCamPos;
varying float vA; varying float vHeat;
void main(){
  float span = uOut - uIn;
  float life = span / aOrbit.z;
  float tau = mod(uTime + aOrbit.w*life, life);
  float R0 = uOut * (0.75 + 0.35*fract(aOrbit.w*7.3));
  float r = max(R0 - aOrbit.z*tau, 0.9);
  float u = aOrbit.z;
  // Angle swept so far: the integral of a Keplerian angular speed along a linear infall.
  float k = 1.8;
  float swept = (2.0*k/u) * (pow(r, -0.5) - pow(R0, -0.5));
  float ang = aOrbit.y + swept;
  float y = (fract(aOrbit.w*13.7) - 0.5) * 0.25 * (r / uOut) * 3.0;
  vec3 pos = vec3(cos(ang)*r, y, sin(ang)*r);
  // Hidden when the hole is between the camera and the particle.
  vec3 c = uCamPos; vec3 d = pos - c; float t = clamp(-dot(c, d)/dot(d, d), 0.0, 1.0);
  float miss = length(c + d*t);
  float occl = (t > 0.02 && t < 0.98) ? smoothstep(2.4, 3.0, miss) : 1.0;
  vA = smoothstep(0.0, 0.12, tau/life) * smoothstep(0.9, 2.2, r) * occl * uForm;
  vHeat = clamp(uIn / r, 0.0, 1.0);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = uPx * (0.6 + 1.6*fract(aOrbit.w*31.1)) * (14.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const dustFrag = /* glsl */ `
uniform vec3 uA, uB;
varying float vA; varying float vHeat;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d); a *= a * vA;
  gl_FragColor = vec4(mix(uB, uA, vHeat) * a, a);
}`;

const BASE_DISTANCE = 26;

export function BlackHole({ p, staticFrame }: { p: BlackHoleParams; staticFrame?: boolean }) {
	const { camera, size, viewport, invalidate } = useThree();
	const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
	const time = useRef({ t: 0, disk: 0 });

	useEffect(() => {
		const m = (e: PointerEvent) => {
			pointer.current.x = (e.clientX / innerWidth) * 2 - 1;
			pointer.current.y = (e.clientY / innerHeight) * 2 - 1;
		};
		addEventListener("pointermove", m, { passive: true });
		return () => removeEventListener("pointermove", m);
	}, []);

	const inner = 3;
	const outer = 3 + 11 * p.diskSize;

	const quad = useMemo(() => {
		const mat = new THREE.ShaderMaterial({
			vertexShader: vert,
			fragmentShader: frag,
			depthTest: false,
			depthWrite: false,
			uniforms: {
				uRes: { value: new THREE.Vector2() },
				uTime: { value: 0 },
				uDiskTime: { value: 0 },
				uCamWorld: { value: new THREE.Matrix4() },
				uProjInv: { value: new THREE.Matrix4() },
				uCamPos: { value: new THREE.Vector3() },
				uDiskA: { value: new THREE.Color() },
				uDiskB: { value: new THREE.Color() },
				uStarTint: { value: new THREE.Color() },
				uDiskGain: { value: 1 },
				uLens: { value: 1 },
				uBloom: { value: 1 },
				uStars: { value: 1 },
				uExposure: { value: 1 },
				uDoppler: { value: 0.6 },
				uIn: { value: inner },
				uOut: { value: outer },
				uTurb: { value: 1 },
				uForm: { value: 1 },
				uStarFade: { value: 1 },
				uSteps: { value: 120 },
			},
		});
		const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
		mesh.frustumCulled = false;
		mesh.renderOrder = -1;
		return mesh;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const count = Math.round(2600 * p.particles);
	const dust = useMemo(() => {
		const orbit = new Float32Array(count * 4);
		for (let i = 0; i < count; i++) {
			orbit[i * 4] = 0;
			orbit[i * 4 + 1] = Math.random() * Math.PI * 2;
			orbit[i * 4 + 2] = 0.25 + Math.random() * 0.55;
			orbit[i * 4 + 3] = Math.random();
		}
		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
		geo.setAttribute("aOrbit", new THREE.BufferAttribute(orbit, 4));
		const mat = new THREE.ShaderMaterial({
			vertexShader: dustVert,
			fragmentShader: dustFrag,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			uniforms: {
				uTime: { value: 0 },
				uIn: { value: inner },
				uOut: { value: outer },
				uPx: { value: 1 },
				uForm: { value: 1 },
				uCamPos: { value: new THREE.Vector3() },
				uA: { value: new THREE.Color() },
				uB: { value: new THREE.Color() },
			},
		});
		const pts = new THREE.Points(geo, mat);
		pts.frustumCulled = false;
		pts.renderOrder = 1;
		return pts;
	}, [count]);

	useEffect(() => () => {
		quad.geometry.dispose();
		(quad.material as THREE.Material).dispose();
	}, [quad]);
	useEffect(() => () => {
		dust.geometry.dispose();
		(dust.material as THREE.Material).dispose();
	}, [dust]);

	// Static (reduced motion) mode draws one frame whenever the inputs change.
	useEffect(() => {
		if (staticFrame) invalidate();
	}, [p, staticFrame, invalidate, size.width, size.height]);

	useFrame((_, rawDt) => {
		const dt = staticFrame ? 0 : Math.min(rawDt, 0.05);
		const ic = introClock.p;
		time.current.t += dt * p.speed;
		time.current.disk += dt * p.speed * p.rotation;

		// Camera: a slow cinematic drift around the hole plus cursor parallax.
		const ptr = pointer.current;
		ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 1.5);
		ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 1.5);
		const ease = 1 - Math.pow(1 - ic, 3);
		const dist = BASE_DISTANCE * p.distance * (1 + (1 - ease) * 5.5);
		const yaw = Math.sin(time.current.t * 0.035) * 0.12 + ptr.sx * 0.09 - (1 - ease) * 0.6;
		const pitch = THREE.MathUtils.degToRad(p.tilt) + ptr.sy * 0.035 + (1 - ease) * 0.12;
		const cam = camera as THREE.PerspectiveCamera;
		cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
		cam.up.set(Math.sin(time.current.t * 0.02) * 0.03, 1, 0);
		cam.lookAt(0, 0, 0);
		// Narrow screens pull the camera back so the shadow and disk still fit.
		const aspect = size.width / size.height;
		cam.fov = aspect < 0.8 ? 58 : 38;
		// Shift the projection so the hole sits at p.focus on screen, not the centre.
		const fullW = size.width, fullH = size.height;
		cam.setViewOffset(fullW, fullH, (0.5 - p.focus[0]) * fullW, (0.5 - p.focus[1]) * fullH, fullW, fullH);
		cam.updateProjectionMatrix();
		cam.updateMatrixWorld();

		const u = (quad.material as THREE.ShaderMaterial).uniforms;
		u.uRes.value.set(size.width * viewport.dpr, size.height * viewport.dpr);
		u.uTime.value = time.current.t;
		u.uDiskTime.value = time.current.disk;
		u.uCamWorld.value.copy(cam.matrixWorld);
		u.uProjInv.value.copy(cam.projectionMatrixInverse);
		u.uCamPos.value.copy(cam.position);
		u.uDiskA.value.set(p.diskA);
		u.uDiskB.value.set(p.diskB);
		u.uStarTint.value.set(p.starTint);
		u.uDiskGain.value = p.disk;
		u.uLens.value = p.lensing;
		u.uBloom.value = p.bloom;
		u.uStars.value = p.stars;
		u.uExposure.value = p.exposure;
		u.uDoppler.value = p.doppler;
		u.uIn.value = inner;
		u.uOut.value = outer;
		u.uTurb.value = p.turbulence;
		u.uForm.value = THREE.MathUtils.smoothstep(ic, 0.18, 0.8);
		u.uStarFade.value = THREE.MathUtils.smoothstep(ic, 0, 0.3);
		u.uSteps.value = p.steps;

		const d = (dust.material as THREE.ShaderMaterial).uniforms;
		d.uTime.value = time.current.disk * 6;
		d.uIn.value = inner;
		d.uOut.value = outer;
		d.uPx.value = viewport.dpr * Math.min(size.height, size.width) / 800;
		d.uForm.value = THREE.MathUtils.smoothstep(ic, 0.3, 0.9);
		d.uCamPos.value.copy(cam.position);
		d.uA.value.set(p.diskA);
		d.uB.value.set(p.diskB);
	});

	return (
		<>
			<primitive object={quad} />
			{count > 0 && <primitive object={dust} />}
		</>
	);
}
