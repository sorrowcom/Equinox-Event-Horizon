// Homepage scenes, rendered with React Three Fiber and custom shaders. Lazy-loaded with the home page.
//
// Every scene shares: a starfield, a camera that drifts toward the cursor (parallax), and an adaptive
// resolution loop that lowers the render scale when frames run long and raises it again when there is
// headroom. The canvas stops rendering entirely when the home page isn't visible.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GlobeQuality, SceneBase } from "../state/store";
import { Earth } from "./Earth";
import { BlackHole, type BlackHoleParams } from "./BlackHole";

export type SceneParams = {
	scene: SceneBase;
	colorA: string;
	colorB: string;
	particles: number; // 0..1
	speed: number; // 0..2
	glow: number; // 0..1.5
	stars: number; // 0..1
	quality: GlobeQuality;
	dpr: number;
	paused: boolean;
	staticFrame: boolean; // reduced motion: draw once, never animate
	onFps?: (fps: number) => void;
	blackhole?: BlackHoleParams;
};

const QUALITY_SCALE: Record<GlobeQuality, number> = { low: 0.35, medium: 0.65, high: 1, ultra: 1.4 };

/* ---------------- Shared GLSL ---------------- */

const NOISE = /* glsl */ `
float hash3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise3(p); p*=2.03; a*=.5; } return v; }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise2(p); p*=2.02; a*=.5; } return v; }
`;

/* ---------------- Shared pieces ---------------- */

function useColors(a: string, b: string) {
	return useMemo(() => ({ a: new THREE.Color(a), b: new THREE.Color(b) }), [a, b]);
}

/** Pointer in -1..1, shared by the camera rig and scenes that react to the cursor. */
function usePointer() {
	const p = useRef({ x: 0, y: 0 });
	useEffect(() => {
		const m = (e: PointerEvent) => {
			p.current.x = (e.clientX / innerWidth) * 2 - 1;
			p.current.y = (e.clientY / innerHeight) * 2 - 1;
		};
		addEventListener("pointermove", m, { passive: true });
		return () => removeEventListener("pointermove", m);
	}, []);
	return p;
}

function CameraRig({ z = 8, fov = 40, amount = 0.35, look = [0, 0, 0] as [number, number, number] }) {
	const { camera } = useThree();
	const pointer = usePointer();
	useEffect(() => {
		const c = camera as THREE.PerspectiveCamera;
		c.fov = fov;
		c.position.set(0, 0, z);
		c.updateProjectionMatrix();
	}, [camera, z, fov]);
	useFrame((_, dt) => {
		const k = Math.min(1, dt * 1.6);
		camera.position.x += (pointer.current.x * amount - camera.position.x) * k;
		camera.position.y += (-pointer.current.y * amount * 0.6 - camera.position.y) * k;
		camera.lookAt(look[0], look[1], look[2]);
	});
	return null;
}

/** Lowers the render scale when frames run long, raises it when there's headroom; reports fps upward. */
function AdaptiveDpr({ max, min = 0.6, onFps }: { max: number; min?: number; onFps?: (fps: number) => void }) {
	const { setDpr, gl } = useThree();
	const acc = useRef({ frames: 0, t: 0, dpr: Math.min(max, devicePixelRatio || 1), reported: false });
	useFrame((_, dt) => {
		const a = acc.current;
		a.frames++;
		a.t += dt;
		if (a.t < 1.5) return;
		const fps = a.frames / a.t;
		a.frames = 0;
		a.t = 0;
		const cap = Math.min(max, devicePixelRatio || 1);
		if (fps < 48 && a.dpr > min) a.dpr = Math.max(min, a.dpr - 0.15);
		else if (fps > 58 && a.dpr < cap) a.dpr = Math.min(cap, a.dpr + 0.25);
		else return void onFps?.(fps);
		setDpr(a.dpr);
		gl.domElement.dataset.dpr = a.dpr.toFixed(2);
		onFps?.(fps);
	});
	return null;
}

const starVert = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform float uPx;
varying float vTw; varying float vSeed;
void main(){
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vTw = 0.55 + 0.45*sin(uTime*(0.6+aSeed*1.8) + aSeed*60.0);
  vSeed = aSeed;
  gl_PointSize = aSize * uPx * (60.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const starFrag = /* glsl */ `
uniform vec3 uA; uniform vec3 uB;
varying float vTw; varying float vSeed;
void main(){
  vec2 p = gl_PointCoord-0.5; float d = length(p);
  float core = smoothstep(0.5, 0.0, d);
  float a = pow(core, 2.2) * vTw;
  vec3 c = mix(vec3(1.0), mix(uA,uB,vSeed), 0.35);
  gl_FragColor = vec4(c*a, a);
}`;

function Stars({ count, colorA, colorB, speed, spread = 60 }: { count: number; colorA: THREE.Color; colorB: THREE.Color; speed: number; spread?: number }) {
	const ref = useRef<THREE.Points>(null);
	const { geo, mat } = useMemo(() => {
		const pos = new Float32Array(count * 3);
		const size = new Float32Array(count);
		const seed = new Float32Array(count);
		for (let i = 0; i < count; i++) {
			// A thick shell far behind the scene, biased toward the upper sky.
			const u = Math.random() * 2 - 1;
			const th = Math.random() * Math.PI * 2;
			const r = spread * (0.6 + Math.random() * 0.4);
			const s = Math.sqrt(1 - u * u);
			pos[i * 3] = Math.cos(th) * s * r;
			pos[i * 3 + 1] = Math.abs(u) * r * 0.7 - r * 0.15;
			pos[i * 3 + 2] = -Math.abs(Math.sin(th) * s * r) - 10;
			size[i] = Math.random() < 0.04 ? 2.6 + Math.random() * 1.6 : 0.8 + Math.random() * 1.2;
			seed[i] = Math.random();
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
		g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
		g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
		const m = new THREE.ShaderMaterial({
			vertexShader: starVert,
			fragmentShader: starFrag,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uA: { value: colorA }, uB: { value: colorB } },
		});
		return { geo: g, mat: m };
	}, [count, colorA, colorB, spread]);
	const { gl } = useThree();
	useFrame((st, dt) => {
		mat.uniforms.uTime.value = st.clock.elapsedTime;
		mat.uniforms.uPx.value = gl.getPixelRatio();
		if (ref.current) ref.current.rotation.y += dt * 0.004 * speed;
	});
	useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
	return <points ref={ref} geometry={geo} material={mat} />;
}

/* ---------------- Horizon ---------------- */

const planetVert = /* glsl */ `
varying vec3 vN; varying vec3 vWorld; varying vec3 vObj;
void main(){
  vObj = position;
  vec4 w = modelMatrix * vec4(position,1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const planetFrag = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uGlow; uniform vec3 uLight;
varying vec3 vN; varying vec3 vWorld; varying vec3 vObj;
${NOISE}
void main(){
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vN);
  float fres = 1.0 - max(dot(N,V), 0.0);
  float diff = max(dot(N, normalize(uLight)), 0.0);
  // Terrain: ridged fbm, only visible where the backlight grazes the surface.
  float t = fbm3(vObj*0.42 + vec3(uTime*0.004, 0.0, 0.0));
  float ridge = 1.0 - abs(t*2.0 - 1.0);
  ridge = pow(ridge, 3.0);
  vec3 base = vec3(0.010,0.011,0.014) + vec3(0.07,0.072,0.08) * ridge * (0.15 + diff*1.8) * pow(fres, 0.8);
  float rim = pow(fres, 6.0);
  vec3 tint = mix(uA, uB, 0.65);
  vec3 col = base + tint * rim * 2.4 * uGlow + tint * pow(fres, 2.5) * diff * 0.18;
  gl_FragColor = vec4(col, 1.0);
}`;
const haloVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const haloFrag = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform float uGlow; uniform float uR; uniform float uSize; uniform float uTime;
varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * uSize;
  float r = length(p);
  float d = max(r - uR, 0.0);
  float breathe = 0.92 + 0.08*sin(uTime*0.35);
  float g = exp(-d / (uR*0.012)) * 0.9 + exp(-d / (uR*0.06)) * 0.35 + exp(-d / (uR*0.25)) * 0.12;
  // Inside the planet only a thin band of light under the rim; the body stays dark.
  float inside = max(uR - r, 0.0);
  if (r < uR) g = exp(-inside / (uR*0.005)) * 0.9 + exp(-inside / (uR*0.03)) * 0.06;
  vec3 c = mix(uB, uA, smoothstep(0.0, uR*0.2, d)) * g * uGlow * breathe;
  gl_FragColor = vec4(c, 1.0);
}`;

function Horizon({ colors, glow, speed }: { colors: { a: THREE.Color; b: THREE.Color }; glow: number; speed: number }) {
	const R = 10;
	// Top of the planet sits about 72% down the screen (camera z=8, fov 40).
	const cy = -1.25 - R;
	const planet = useRef<THREE.Mesh>(null);
	const planetMat = useMemo(
		() => new THREE.ShaderMaterial({ vertexShader: planetVert, fragmentShader: planetFrag, uniforms: { uA: { value: colors.a }, uB: { value: colors.b }, uTime: { value: 0 }, uGlow: { value: glow }, uLight: { value: new THREE.Vector3(0.1, 0.7, -1) } } }),
		[colors, glow],
	);
	const haloMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: haloVert,
				fragmentShader: haloFrag,
				transparent: true,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
				uniforms: { uA: { value: colors.a }, uB: { value: colors.b }, uGlow: { value: glow }, uR: { value: R * 1.0 }, uSize: { value: R * 2.6 }, uTime: { value: 0 } },
			}),
		[colors, glow],
	);
	useFrame((st, dt) => {
		const t = st.clock.elapsedTime * speed;
		planetMat.uniforms.uTime.value = t;
		haloMat.uniforms.uTime.value = t;
		// The light drifts slowly along the horizon, so the rim brightens and fades over minutes.
		planetMat.uniforms.uLight.value.set(Math.sin(t * 0.03) * 0.5, 0.7, -1);
		if (planet.current) planet.current.rotation.y += dt * 0.006 * speed;
	});
	useEffect(() => () => (planetMat.dispose(), haloMat.dispose()), [planetMat, haloMat]);
	return (
		<group position={[0, cy, 0]}>
			<mesh ref={planet} material={planetMat}>
				<sphereGeometry args={[R, 192, 128]} />
			</mesh>
			{/* Halo: a camera-facing disc through the planet's centre, so the glow hugs the limb. */}
			<mesh material={haloMat} renderOrder={2}>
				<planeGeometry args={[R * 2.6, R * 2.6]} />
			</mesh>
		</group>
	);
}

/* ---------------- Host ---------------- */

function SceneContents(p: SceneParams) {
	const colors = useColors(p.colorA, p.colorB);
	const q = QUALITY_SCALE[p.quality];
	const starCount = Math.round((600 + 2600 * p.stars) * q);
	if (p.scene === "orbit")
		return (
			<>
				<CameraRig z={4.2} fov={38} amount={0} />
				<Stars count={starCount} colorA={colors.a} colorB={colors.b} speed={p.speed} spread={40} />
				<Earth quality={p.quality} particles={p.particles} accentA={p.colorA} accentB={p.colorB} />
			</>
		);
	if (p.blackhole) return <BlackHole p={p.blackhole} staticFrame={p.staticFrame} />;
	return (
		<>
			<CameraRig amount={0.3} />
			{<Stars count={starCount} colorA={colors.a} colorB={colors.b} speed={p.speed} />}
			{p.scene === "horizon" && <Horizon colors={colors} glow={p.glow} speed={p.speed} />}
		</>
	);
}

/** Draws a single frame (reduced motion) by invalidating once after mount. */
function OneFrame() {
	const { invalidate } = useThree();
	useEffect(() => {
		const t = setTimeout(() => invalidate(), 50);
		return () => clearTimeout(t);
	}, [invalidate]);
	return null;
}

export default function SceneCanvas(p: SceneParams) {
	return (
		<Canvas
			className="!absolute inset-0"
			dpr={Math.min(p.blackhole ? Math.min(p.dpr, 1) : p.dpr, devicePixelRatio || 1)}
			frameloop={p.staticFrame ? "demand" : p.paused ? "never" : "always"}
			camera={{ position: [0, 0, 8], fov: 40, near: 0.1, far: 200 }}
			gl={{ antialias: p.quality !== "low", alpha: true, powerPreference: "high-performance" }}
			aria-hidden="true"
			data-scene={p.scene}
		>
			<SceneContents {...p} />
			{p.staticFrame ? <OneFrame /> : <AdaptiveDpr max={p.blackhole ? Math.min(p.dpr, 1) : p.dpr} min={p.blackhole ? 0.45 : 0.6} onFps={p.onFps} />}
		</Canvas>
	);
}
