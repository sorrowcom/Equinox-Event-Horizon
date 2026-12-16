// Black hole environments: named starting points for Singularity Studio. Plain data, so the main
// bundle can use it without loading three.js.

export type BlackHoleSettings = {
	diskA: string;
	diskB: string;
	rotation: number;
	tilt: number;
	distance: number;
	lensing: number;
	bloom: number;
	particles: number;
	stars: number;
	starTint: string;
	exposure: number;
	doppler: number;
	diskSize: number;
	turbulence: number;
	disk: number;
	speed: number;
};

export type HoleEnvironment = "eventhorizon" | "singularity" | "void" | "accretion";

export const ENVIRONMENTS: Record<HoleEnvironment, { name: string; blurb: string; s: BlackHoleSettings }> = {
	eventhorizon: {
		name: "Event Horizon",
		blurb: "A wide, warm disk seen just above its plane, with the far side lensed over the shadow.",
		s: { diskA: "#ffe9c7", diskB: "#ff7a24", rotation: 1, tilt: 9, distance: 1, lensing: 1, bloom: 1.1, particles: 0.6, stars: 1, starTint: "#9aa7c7", exposure: 1.2, doppler: 0.35, diskSize: 1, turbulence: 1, disk: 1, speed: 1 },
	},
	singularity: {
		name: "Singularity",
		blurb: "Platinum and silver, nearly edge-on, so the lensing does most of the work.",
		s: { diskA: "#ffffff", diskB: "#8d929e", rotation: 0.8, tilt: 3.5, distance: 1.05, lensing: 1.15, bloom: 0.9, particles: 0.45, stars: 0.9, starTint: "#b9bdc7", exposure: 1, doppler: 0.5, diskSize: 1.1, turbulence: 0.8, disk: 0.9, speed: 1 },
	},
	void: {
		name: "Void",
		blurb: "Almost no disk: the shadow, its photon ring and the starlight it bends.",
		s: { diskA: "#d8dbe2", diskB: "#3a3d45", rotation: 0.5, tilt: 14, distance: 0.95, lensing: 1.2, bloom: 0.7, particles: 0.1, stars: 1.4, starTint: "#7e8aa8", exposure: 0.8, doppler: 0.3, diskSize: 0.55, turbulence: 0.5, disk: 0.32, speed: 0.7 },
	},
	accretion: {
		name: "Accretion",
		blurb: "Close in and steep, a bright turbulent disk with dust spiralling inward.",
		s: { diskA: "#fff6e8", diskB: "#ff7a30", rotation: 1.5, tilt: 22, distance: 0.78, lensing: 1, bloom: 1.25, particles: 1, stars: 0.7, starTint: "#a7a2b8", exposure: 1.15, doppler: 0.9, diskSize: 1.3, turbulence: 1.4, disk: 1.15, speed: 1.15 },
	},
};

export const HOLE_ENVS = Object.keys(ENVIRONMENTS) as HoleEnvironment[];
export const isHoleEnv = (s: string): s is HoleEnvironment => s in ENVIRONMENTS;

/** Integration steps per pixel for each graphics quality. */
export const HOLE_STEPS = { low: 70, medium: 110, high: 160, ultra: 240 } as const;
