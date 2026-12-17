// The Shirasaya globe. Land is a field of dots lit by a sun on the equator, so the terminator runs
// pole to pole as it does at the equinox. Lazy-loaded; pauses when hidden.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { feature } from "topojson-client";
import land110 from "world-atlas/land-110m.json";
import type { Topology } from "topojson-specification";

import type { GlobeQuality } from "../state/store";
export type { GlobeQuality };
type Props = { quality: GlobeQuality; particles: number; dpr: number; accentA: string; accentB: string; paused: boolean; onFps?: (fps: number) => void };

const SUN = new THREE.Vector3(0.8, 0.22, 0.9).normalize();

function latLonToVec(lat: number, lon: number, r = 1) {
	const phi = ((90 - lat) * Math.PI) / 180;
	const theta = ((lon + 180) * Math.PI) / 180;
	return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

type Ring = [number, number][];
function landRings(): Ring[] {
	const geo = feature(land110 as unknown as Topology, (land110 as unknown as Topology).objects.land) as unknown as GeoJSON.FeatureCollection;
	const rings: Ring[] = [];
	for (const f of geo.features) {
		const g = f.geometry;
		const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
		for (const p of polys) for (const r of p) rings.push(r as Ring);
	}
	return rings;
}

function landMask(rings: Ring[]) {
	const W = 1024;
	const H = 512;
	const c = document.createElement("canvas");
	c.width = W;
	c.height = H;
	const ctx = c.getContext("2d", { willReadFrequently: true })!;
	ctx.fillStyle = "#fff";
	ctx.beginPath();
	for (const r of rings) {
		r.forEach(([lon, lat], i) => {
			const x = ((lon + 180) / 360) * W;
			const y = ((90 - lat) / 180) * H;
			if (i) ctx.lineTo(x, y);
			else ctx.moveTo(x, y);
		});
		ctx.closePath();
	}
	ctx.fill("evenodd");
	const data = ctx.getImageData(0, 0, W, H).data;
	return (lat: number, lon: number) => {
		const x = Math.min(W - 1, Math.floor(((lon + 180) / 360) * W));
		const y = Math.min(H - 1, Math.floor(((90 - lat) / 180) * H));
		return data[(y * W + x) * 4] > 128;
	};
}

const dotVert = /* glsl */ `
uniform vec3 uSun; uniform float uSize; uniform float uTime;
attribute float aSeed;
varying float vLight; varying float vSeed; varying float vFacing;
void main(){
  vec3 n = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vec3 worldN = normalize(mat3(modelMatrix) * n);
  vLight = dot(worldN, uSun);
  vFacing = dot(normalize(normalMatrix * n), vec3(0.0,0.0,1.0));
  vSeed = aSeed;
  gl_PointSize = uSize * (1.0 + 0.35 * sin(uTime*1.3 + aSeed*40.0) * step(0.985, aSeed)) * (300.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const dotFrag = /* glsl */ `
uniform vec3 uDay; uniform vec3 uNight; uniform vec3 uDawn;
varying float vLight; varying float vSeed; varying float vFacing;
void main(){
  vec2 p = gl_PointCoord - 0.5; float d = length(p);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.15, d);
  float day = smoothstep(-0.08, 0.25, vLight);
  float term = exp(-pow(vLight*7.0, 2.0)); // bright band along the terminator
  vec3 col = mix(uNight, uDay, day) + uDawn * term * 0.9;
  float lights = step(0.93, vSeed) * (1.0 - day) * 0.9; // city lights on the night side
  col += uDawn * lights;
  float alpha = a * mix(0.5, 1.0, max(day, lights)) * smoothstep(-0.15, 0.25, vFacing);
  gl_FragColor = vec4(col, alpha);
}`;

const atmoVert = /* glsl */ `
varying vec3 vN; varying vec3 vWN;
void main(){ vN = normalize(normalMatrix*normal); vWN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const atmoFrag = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform vec3 uSun;
varying vec3 vN; varying vec3 vWN;
void main(){
  float rim = pow(1.0 - abs(dot(vN, vec3(0,0,1))), 3.2);
  float lit = smoothstep(-0.4, 0.6, dot(vWN, uSun));
  vec3 col = mix(uA*0.55, uB, lit);
  gl_FragColor = vec4(col, rim * (0.35 + 0.65*lit));
}`;

const arcVert = /* glsl */ `
attribute float aT; varying float vT;
void main(){ vT = aT; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const arcFrag = /* glsl */ `
uniform float uTime; uniform float uOffset; uniform vec3 uColor;
varying float vT;
void main(){
  float head = fract(uTime*0.22 + uOffset);
  float d = head - vT;
  float tail = smoothstep(0.0, 0.02, d) * (1.0 - smoothstep(0.0, 0.32, d));
  float base = 0.07;
  gl_FragColor = vec4(uColor, max(base, tail));
}`;

const CITIES: [number, number][] = [
	[40.7, -74], [51.5, -0.1], [35.7, 139.7], [-33.9, 151.2], [1.35, 103.8], [19.4, -99.1], [-23.5, -46.6], [55.7, 37.6],
	[28.6, 77.2], [30.0, 31.2], [-1.3, 36.8], [37.8, -122.4], [48.9, 2.35], [64.1, -21.9], [-34.6, -58.4], [25.2, 55.3], [6.5, 3.4], [43.7, -79.4],
];

function greatArc(a: THREE.Vector3, b: THREE.Vector3, segs = 64) {
	const pts: number[] = [];
	const ts: number[] = [];
	const angle = a.angleTo(b);
	const lift = 0.08 + angle * 0.18;
	for (let i = 0; i <= segs; i++) {
		const t = i / segs;
		const v = new THREE.Vector3().copy(a).lerp(b, t).normalize();
		// slerp-like: re-normalize the lerp, then lift off the surface.
		v.multiplyScalar(1.005 + Math.sin(Math.PI * t) * lift);
		pts.push(v.x, v.y, v.z);
		ts.push(t);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
	g.setAttribute("aT", new THREE.Float32BufferAttribute(ts, 1));
	return g;
}

export function Earth({ quality, particles, accentA, accentB, onFps }: Omit<Props, "dpr" | "paused">) {
	const group = useRef<THREE.Group>(null);
	const spin = useRef<THREE.Group>(null);
	const orbit = useRef<THREE.Points>(null);
	const pointer = useRef({ x: 0, y: 0 });
	const { size } = useThree();
	const colA = useMemo(() => new THREE.Color(accentA), [accentA]);
	const colB = useMemo(() => new THREE.Color(accentB), [accentB]);

	const { dots, coast } = useMemo(() => {
		const rings = landRings();
		const isLand = landMask(rings);
		const N = quality === "ultra" ? 64000 : quality === "high" ? 42000 : quality === "medium" ? 26000 : 13000;
		const pos: number[] = [];
		const seed: number[] = [];
		const golden = Math.PI * (3 - Math.sqrt(5));
		for (let i = 0; i < N; i++) {
			const y = 1 - (i / (N - 1)) * 2;
			const r = Math.sqrt(1 - y * y);
			const th = golden * i;
			const x = Math.cos(th) * r;
			const z = Math.sin(th) * r;
			const lat = (Math.asin(y) * 180) / Math.PI;
			const lon = (Math.atan2(z, -x) * 180) / Math.PI - 180;
			const lonN = ((lon + 540) % 360) - 180;
			if (isLand(lat, lonN)) {
				pos.push(x, y, z);
				seed.push(Math.random());
			}
		}
		const dg = new THREE.BufferGeometry();
		dg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
		dg.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
		// Coastlines as line segments just above the surface.
		const seg: number[] = [];
		const step = quality === "low" ? 2 : 1;
		for (const r of rings) {
			for (let i = 0; i < r.length - step; i += step) {
				const a = latLonToVec(r[i][1], r[i][0], 1.002);
				const b = latLonToVec(r[i + step][1], r[i + step][0], 1.002);
				seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
			}
		}
		const cg = new THREE.BufferGeometry();
		cg.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
		return { dots: dg, coast: cg };
	}, [quality]);

	const dotMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: dotVert,
				fragmentShader: dotFrag,
				transparent: true,
				depthWrite: false,
				uniforms: { uSun: { value: SUN }, uSize: { value: quality === "ultra" ? 0.015 : quality === "high" ? 0.018 : quality === "medium" ? 0.022 : 0.03 }, uTime: { value: 0 }, uDay: { value: new THREE.Color("#e9e7e2") }, uNight: { value: colA.clone().multiplyScalar(0.55) }, uDawn: { value: colB } },
			}),
		[quality, colA, colB],
	);

	const arcs = useMemo(() => {
		const count = quality === "low" ? 6 : quality === "medium" ? 10 : 16;
		const out: { geo: THREE.BufferGeometry; mat: THREE.ShaderMaterial }[] = [];
		for (let i = 0; i < count; i++) {
			const a = CITIES[(i * 7) % CITIES.length];
			const b = CITIES[(i * 11 + 5) % CITIES.length];
			if (a === b) continue;
			out.push({
				geo: greatArc(latLonToVec(a[0], a[1]), latLonToVec(b[0], b[1])),
				mat: new THREE.ShaderMaterial({ vertexShader: arcVert, fragmentShader: arcFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOffset: { value: i / count }, uColor: { value: i % 2 ? colB : colA } } }),
			});
		}
		return out;
	}, [quality, colA, colB]);

	const orbitGeo = useMemo(() => {
		const n = Math.round(200 + particles * 1600);
		const p: number[] = [];
		for (let i = 0; i < n; i++) {
			const a = Math.random() * Math.PI * 2;
			const r = 1.35 + Math.pow(Math.random(), 2) * 0.9;
			p.push(Math.cos(a) * r, (Math.random() - 0.5) * 0.04 * r, Math.sin(a) * r);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
		return g;
	}, [particles]);

	const cities = useMemo(() => {
		const g = new THREE.BufferGeometry();
		const p: number[] = [];
		CITIES.forEach(([la, lo]) => {
			const v = latLonToVec(la, lo, 1.006);
			p.push(v.x, v.y, v.z);
		});
		g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
		return g;
	}, []);

	useEffect(() => {
		const m = (e: PointerEvent) => {
			pointer.current.x = (e.clientX / innerWidth) * 2 - 1;
			pointer.current.y = (e.clientY / innerHeight) * 2 - 1;
		};
		addEventListener("pointermove", m, { passive: true });
		return () => removeEventListener("pointermove", m);
	}, []);

	const fps = useRef({ frames: 0, t: 0 });
	useFrame((state, dt) => {
		const t = state.clock.elapsedTime;
		if (spin.current) spin.current.rotation.y += dt * 0.045;
		if (group.current) {
			// Cursor parallax with critically-damped easing.
			const tx = pointer.current.y * 0.08 + 0.32;
			const ty = pointer.current.x * 0.14;
			group.current.rotation.x += (tx - group.current.rotation.x) * Math.min(1, dt * 2.5);
			group.current.rotation.z += (-ty * 0.3 - group.current.rotation.z) * Math.min(1, dt * 2.5);
			group.current.position.x += (pointer.current.x * 0.06 - group.current.position.x) * Math.min(1, dt * 2);
		}
		if (orbit.current) orbit.current.rotation.y -= dt * 0.02;
		dotMat.uniforms.uTime.value = t;
		for (const a of arcs) a.mat.uniforms.uTime.value = t;
		if (onFps) {
			fps.current.frames++;
			if (t - fps.current.t > 2) {
				onFps(fps.current.frames / (t - fps.current.t));
				fps.current = { frames: 0, t };
			}
		}
	});

	const scale = size.width < 640 ? 1.05 : 1.55;
	return (
		<group ref={group} position={[0, -1.5 * scale, 0]} scale={scale}>
			<mesh>
				<sphereGeometry args={[0.992, 64, 64]} />
				<meshBasicMaterial color="#050507" />
			</mesh>
			<group ref={spin}>
				<points geometry={dots} material={dotMat} />
				<lineSegments geometry={coast}>
					<lineBasicMaterial color={accentA} transparent opacity={0.3} depthWrite={false} />
				</lineSegments>
				{arcs.map((a, i) => (
					<line key={i}>
						<primitive object={a.geo} attach="geometry" />
						<primitive object={a.mat} attach="material" />
					</line>
				))}
				<points geometry={cities}>
					<pointsMaterial color={accentB} size={0.028} sizeAttenuation transparent opacity={0.9} depthWrite={false} />
				</points>
			</group>
			<mesh scale={1.16}>
				<sphereGeometry args={[1, 64, 64]} />
				<shaderMaterial vertexShader={atmoVert} fragmentShader={atmoFrag} transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending} uniforms={{ uA: { value: colA }, uB: { value: colB }, uSun: { value: SUN } }} />
			</mesh>
			<group rotation={[0.42, 0, -0.18]}>
				<points ref={orbit} geometry={orbitGeo}>
					<pointsMaterial color={accentA} size={0.012} sizeAttenuation transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
				</points>
				<mesh rotation={[Math.PI / 2, 0, 0]}>
					<ringGeometry args={[1.62, 1.624, 256]} />
					<meshBasicMaterial color={accentB} transparent opacity={0.12} side={THREE.DoubleSide} />
				</mesh>
			</group>
		</group>
	);
}
