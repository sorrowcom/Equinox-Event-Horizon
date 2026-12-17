// EVENT HORIZON: a ray-traced Schwarzschild black hole.
//
// Light in Schwarzschild spacetime moves in a plane, so each pixel's ray is solved exactly as a 2D
// orbit: the Binet equation u'' = -u + 1.5u² (u = 1/r, Schwarzschild radius 1), integrated with RK4.
// Rays that reach r = 1 are captured (the shadow, whose edge is the critical impact parameter
// 3√3/2); rays that cross the disk plane pick up the accretion disk (thin-disk flux profile, Keplerian
// shear, Doppler beaming, gravitational redshift); rays that escape sample a starfield in their bent
// direction. Rays far from the hole use the weak-field deflection, which keeps most of the screen cheap.
// Colour uniforms are linear; the output is ACES tone mapped and gamma encoded.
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
  s += uStarTint * neb * neb * 0.035 * uStars;
  return s * uStarFade;
}

// Thin-disk flux (Novikov-Thorne shape): zero at the inner edge, peaking just outside it. Normalised to 1.
float flux(float r){
  float x = uIn / max(r, 1e-3);
  float f = x*x*x * max(1.0 - sqrt(x), 0.0) / 0.0568;
  return f * smoothstep(uIn*0.98, uIn*1.06, r) * (1.0 - smoothstep(uOut*0.4, uOut, r));
}

// Accretion disk at point q (on the y = 0 plane) seen along ray direction v.
vec4 disk(vec3 q, vec3 v){
  float r = length(q.xz);
  float ang = atan(q.z, q.x);
  float form = smoothstep(0.0, 1.0, uForm*1.6 - (r-uIn)/(uOut-uIn)*0.6);
  // Keplerian shear, without winding forever: two phases half a period apart, crossfaded.
  float om = 1.8 * pow(r, -1.5);
  const float P = 24.0;
  float t1 = mod(uDiskTime, P), t2 = mod(uDiskTime + P*0.5, P);
  float w = abs(t1/P*2.0 - 1.0);
  float a1 = ang + om*t1, a2 = ang + om*t2 + 1.7;
  // Fine arcs: fast variation across radius, slow along the orbit; plus large clumps.
  float n = mix(fbm(vec3(r*4.2, cos(a1)*1.3, sin(a1)*1.3)), fbm(vec3(r*4.2, cos(a2)*1.3, sin(a2)*1.3) + 9.0), w);
  float clump = mix(fbm(vec3(cos(a1)*r*0.35, sin(a1)*r*0.35, 3.0)), fbm(vec3(cos(a2)*r*0.35, sin(a2)*r*0.35, 7.0)), w);
  float detail = max(0.04, 1.0 + uTurb*((n - 0.5)*1.9 + (clump - 0.5)*0.9));
  float F = flux(r);
  float I = F * detail * form;
  // Doppler beaming: the disk orbits anticlockwise seen from above.
  vec3 vt = normalize(vec3(-q.z, 0.0, q.x));
  float beta = clamp(sqrt(0.5 / max(r - 0.5, 0.6)), 0.0, 0.75);
  float g = sqrt(1.0 - beta*beta) / (1.0 - beta*dot(vt, -normalize(v)));
  float gd = mix(1.0, g, uDoppler);
  float grav = sqrt(max(1.0 - 1.0/r, 0.05));
  // Colour follows temperature (T ~ F^1/4), shifted by the same Doppler factor.
  float temp = pow(F, 0.25) * mix(1.0, gd, 0.6) * mix(0.8, 1.0, detail);
  vec3 col = mix(uDiskB*0.35, uDiskB, smoothstep(0.35, 0.7, temp));
  col = mix(col, uDiskA, smoothstep(0.62, 0.98, temp));
  col = mix(col, vec3(1.0, 0.97, 0.93), smoothstep(1.0, 1.25, temp)*0.6);
  float alpha = clamp(I * 2.2, 0.0, 0.985);
  return vec4(col * I * gd*gd*gd * mix(1.0, grav, 0.7) * 1.7 * uDiskGain, alpha * min(uDiskGain, 1.0));
}

#define PI 3.14159265
// Binet equation for light in Schwarzschild spacetime (r_s = 1): u'' = -u + 1.5 u^2, u = 1/r.
vec2 binet(vec2 s, float k){ return vec2(s.y, -s.x + 1.5*k*s.x*s.x); }

void main(){
  vec2 ndc = vUv*2.0 - 1.0;
  vec4 view = uProjInv * vec4(ndc, 1.0, 1.0);
  vec3 v = normalize((uCamWorld * vec4(view.xyz / view.w, 0.0)).xyz);
  vec3 p = uCamPos;
  // Every ray stays in the plane through the hole that holds p and v, so it is a 2D problem:
  // e1 points from the hole to the camera, e2 along the ray's sideways motion.
  float r0 = length(p);
  vec3 e1 = p / r0;
  float ca = dot(v, e1);
  vec3 vt = v - ca*e1;
  float bt = max(length(vt), 1e-6);
  vec3 e2 = vt / bt;
  float b = r0 * bt; // impact parameter
  float k = uLens;
  float bc = max(2.598 * k, 1.0); // rays with b below this fall in: the shadow's exact edge
  float fw = max(fwidth(b), 1e-4);
  vec3 warm = mix(uDiskB, uDiskA, 0.4);
  vec3 col = vec3(0.0);
  float T = 1.0;

  if (b > uOut * 1.3 + 5.0 || k < 0.01) {
    // Weak field: rays this far out miss the disk; bend the sky direction analytically.
    vec3 toHole = normalize(-p - v*dot(-p, v));
    col += sky(normalize(v + toHole * (2.0/b) * k));
  } else {
    vec2 st = vec2(1.0/r0, -ca / (r0*bt)); // (u, du/dphi)
    float phi = 0.0;
    float s = e1.y; // sign of the height above the disk plane
    float base = 1.25 * PI / float(uSteps);
    float glow = 0.0;
    bool escaped = false;
    for (int i = 0; i < 900; i++) {
      if (i >= uSteps*3) break;
      float h = st.x < 0.08 ? base*2.0 : base;
      vec2 k1 = binet(st, k), k2 = binet(st + 0.5*h*k1, k), k3 = binet(st + 0.5*h*k2, k), k4 = binet(st + h*k3, k);
      vec2 sn = st + h/6.0*(k1 + 2.0*k2 + 2.0*k3 + k4);
      float pn = phi + h;
      vec3 er = cos(pn)*e1 + sin(pn)*e2;
      float ss = er.y;
      float rr = 1.0 / max(sn.x, 1e-4);
      // Light scattered by gas around the disk: the soft glow lensed with everything else.
      glow += exp(-abs(ss*rr)*1.6) * flux(rr*length(er.xz)) * h * rr;
      if (s * ss < 0.0) {
        float f = s / (s - ss);
        vec2 sc = mix(st, sn, f);
        float pc = phi + f*h;
        vec3 erc = cos(pc)*e1 + sin(pc)*e2;
        float rq = 1.0 / sc.x;
        if (rq > uIn*0.97 && rq < uOut) {
          vec3 vd = normalize(-sc.y/sc.x*erc + (-sin(pc)*e1 + cos(pc)*e2));
          vec4 d = disk(erc*rq, vd);
          col += T*d.rgb*d.a; T *= 1.0 - d.a;
        }
      }
      st = sn; phi = pn; s = ss;
      if (st.x > 1.0) { T = 0.0; break; }
      if (st.x < 1.0/90.0 && st.y < 0.0) { escaped = true; break; }
      if (T < 0.01) break;
    }
    if (escaped) {
      vec3 er = cos(phi)*e1 + sin(phi)*e2;
      vec3 vo = normalize(-st.y/st.x*er + (-sin(phi)*e1 + cos(phi)*e2));
      col += T * sky(vo) * smoothstep(bc - fw, bc + 2.0*fw, b);
    }
    col += warm * glow * 0.004 * uBloom * uForm * uDiskGain;
  }
  // Photon ring: light that circled the hole, a thin bright line hugging the shadow.
  float ring = exp(-max(b - bc, 0.0) / (0.035 + 1.5*fw)) * smoothstep(bc - 1.5*fw, bc + 0.5*fw, b);
  col += mix(uDiskA, vec3(1.0), 0.35) * ring * 2.2 * uBloom * uForm * min(uDiskGain + 0.25, 1.0);
  // Halo: the wide, faint bloom a camera lens adds around anything this bright.
  col += warm * exp(-max(b - bc, 0.0) / 3.0) * 0.03 * uBloom * uForm * uDiskGain * step(bc, b);
  col *= uExposure;
  col = clamp((col*(2.51*col + 0.03)) / (col*(2.43*col + 0.59) + 0.14), 0.0, 1.0); // ACES filmic
  col = pow(col, vec3(1.0/2.2));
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
		const narrow = size.width / size.height < 0.8;
		const dist = BASE_DISTANCE * p.distance * (narrow ? 1.3 : 1) * (1 + (1 - ease) * 5.5);
		const yaw = Math.sin(time.current.t * 0.035) * 0.12 + ptr.sx * 0.09 - (1 - ease) * 0.6;
		const pitch = THREE.MathUtils.degToRad(p.tilt) + ptr.sy * 0.035 + (1 - ease) * 0.12;
		const cam = camera as THREE.PerspectiveCamera;
		cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
		cam.up.set(Math.sin(time.current.t * 0.02) * 0.03, 1, 0);
		cam.lookAt(0, 0, 0);
		// Narrow screens pull the camera back so the shadow and disk still fit.
		cam.fov = narrow ? 58 : 38;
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
