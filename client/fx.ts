export type SparkKind = "doom" | "life" | "plug";

interface SparkParticle {
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	age: number;
	life: number;
	size: number;
	color: string;
	coreColor: string;
	cracklePhase: number;
	canSplit: boolean;
}

interface ElectricArc {
	points: Array<{ x: number; y: number }>;
	age: number;
	life: number;
	color: string;
}

interface ContactFlash {
	x: number;
	y: number;
	age: number;
	life: number;
	radius: number;
	color: string;
}

const SFX_STORAGE_KEY = "dooocs-sfx-muted";

const PALETTES: Record<SparkKind, { colors: ReadonlyArray<string>; core: string; arc: string }> = {
	doom: {
		colors: ["#ff4757", "#ff6b35", "#ff9f1a", "#ffd32a", "#ff793f"],
		core: "#fff6d6",
		arc: "#ffb142",
	},
	life: {
		colors: ["#00e676", "#2ed5ff", "#7bed9f", "#a3ffda", "#18dcff"],
		core: "#eafff5",
		arc: "#69f5ae",
	},
	plug: {
		colors: ["#ffd32a", "#ff4757", "#2ed5ff", "#ff9f1a", "#ffffff"],
		core: "#ffffff",
		arc: "#2ed5ff",
	},
};

let canvasEl: HTMLCanvasElement | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;
let dpr = 1;
let rafId = 0;
let lastFrameTime = 0;
let sfxMuted = false;
let audioCtx: AudioContext | null = null;

const particles: Array<SparkParticle> = [];
const arcs: Array<ElectricArc> = [];
const flashes: Array<ContactFlash> = [];

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function resizeCanvas(): void {
	if (!canvasEl) {
		return;
	}
	dpr = Math.min(window.devicePixelRatio || 1, 2);
	const w = window.innerWidth;
	const h = window.innerHeight;
	canvasEl.width = Math.floor(w * dpr);
	canvasEl.height = Math.floor(h * dpr);
}

export function isSfxMuted(): boolean {
	return sfxMuted;
}

export function toggleSfxMuted(): boolean {
	sfxMuted = !sfxMuted;
	try {
		window.localStorage.setItem(SFX_STORAGE_KEY, sfxMuted ? "1" : "0");
	} catch {
		// Ignore storage quota or privacy-mode errors
	}
	if (!sfxMuted) {
		playSparkSizzle("life", 0.55);
	}
	return sfxMuted;
}

export function initSparkSystem(): void {
	try {
		sfxMuted = window.localStorage.getItem(SFX_STORAGE_KEY) === "1";
	} catch {
		sfxMuted = false;
	}

	const found = document.querySelector<HTMLCanvasElement>("canvas#spark-canvas");
	if (!found) {
		return;
	}
	canvasEl = found;
	ctx2d = found.getContext("2d");
	resizeCanvas();
	window.addEventListener("resize", resizeCanvas, { passive: true });
}

function getAudioContext(): AudioContext | null {
	if (audioCtx) {
		return audioCtx;
	}
	if (typeof window === "undefined" || !("AudioContext" in window)) {
		return null;
	}
	try {
		audioCtx = new window.AudioContext();
		return audioCtx;
	} catch {
		return null;
	}
}

function playSparkSizzle(kind: SparkKind, volumeScale = 1): void {
	if (sfxMuted) {
		return;
	}
	const ctx = getAudioContext();
	if (!ctx) {
		return;
	}
	if (ctx.state === "suspended") {
		void ctx.resume();
	}

	const now = ctx.currentTime;
	const duration = kind === "plug" ? 0.32 : 0.17;
	const masterGain = ctx.createGain();
	const peakGain = (kind === "plug" ? 0.17 : 0.12) * volumeScale;
	masterGain.gain.setValueAtTime(peakGain, now);
	masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
	masterGain.connect(ctx.destination);

	// Layer 1: High-voltage sizzling crackle impulses ("滋滋滋")
	const sampleCount = Math.floor(ctx.sampleRate * duration);
	const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
	const channel = noiseBuffer.getChannelData(0);
	let hold = 0;
	for (let i = 0; i < sampleCount; i += 1) {
		const progress = i / sampleCount;
		const envelope = (1 - progress) * (1 - progress);
		// Sparse high-crest welding crackle spikes + subtle plasma hiss
		if (Math.random() < 0.085) {
			hold = (Math.random() * 2 - 1) * (0.65 + Math.random() * 0.35);
		} else {
			hold *= 0.62;
		}
		const hiss = (Math.random() * 2 - 1) * 0.12;
		channel[i] = (hold + hiss) * envelope;
	}

	const noiseSource = ctx.createBufferSource();
	noiseSource.buffer = noiseBuffer;

	const bandpass = ctx.createBiquadFilter();
	bandpass.type = "bandpass";
	bandpass.frequency.setValueAtTime(kind === "life" ? 4100 : 3300, now);
	bandpass.frequency.exponentialRampToValueAtTime(1900, now + duration);
	bandpass.Q.setValueAtTime(1.6, now);

	const highpass = ctx.createBiquadFilter();
	highpass.type = "highpass";
	highpass.frequency.setValueAtTime(1100, now);

	noiseSource.connect(bandpass);
	bandpass.connect(highpass);
	highpass.connect(masterGain);
	noiseSource.start(now);
	noiseSource.stop(now + duration);

	// Layer 2: Crisp initial electric arc snap ("啪")
	const osc = ctx.createOscillator();
	const oscGain = ctx.createGain();
	osc.type = kind === "doom" ? "sawtooth" : "triangle";
	const startFreq = kind === "life" ? 720 : kind === "plug" ? 360 : 510;
	const endFreq = kind === "life" ? 190 : kind === "plug" ? 58 : 95;
	const zapDur = kind === "plug" ? 0.11 : 0.055;

	osc.frequency.setValueAtTime(startFreq, now);
	osc.frequency.exponentialRampToValueAtTime(endFreq, now + zapDur);

	oscGain.gain.setValueAtTime(0.065 * volumeScale, now);
	oscGain.gain.exponentialRampToValueAtTime(0.0008, now + zapDur);

	osc.connect(oscGain);
	oscGain.connect(ctx.destination);
	osc.start(now);
	osc.stop(now + zapDur);
}

function buildArc(originX: number, originY: number, kind: SparkKind): ElectricArc {
	const segments = kind === "plug" ? 5 : 4;
	const baseAngle = -Math.PI * (0.1 + Math.random() * 0.8);
	const stepLen = (kind === "plug" ? 13 : 9) + Math.random() * 7;
	const pts: Array<{ x: number; y: number }> = [{ x: originX, y: originY }];
	let cx = originX;
	let cy = originY;

	for (let i = 0; i < segments; i += 1) {
		const jitterAngle = baseAngle + (Math.random() - 0.5) * 1.45;
		cx += Math.cos(jitterAngle) * stepLen;
		cy += Math.sin(jitterAngle) * stepLen;
		pts.push({ x: cx, y: cy });
	}

	return {
		points: pts,
		age: 0,
		life: 0.075 + Math.random() * 0.045,
		color: PALETTES[kind].arc,
	};
}

function spawnParticles(originX: number, originY: number, kind: SparkKind): void {
	const palette = PALETTES[kind];
	const count = kind === "plug" ? 46 : 26;

	flashes.push({
		x: originX,
		y: originY,
		age: 0,
		life: kind === "plug" ? 0.14 : 0.095,
		radius: kind === "plug" ? 44 : 28,
		color: palette.arc,
	});

	const arcCount = kind === "plug" ? 5 : 3;
	for (let i = 0; i < arcCount; i += 1) {
		arcs.push(buildArc(originX, originY, kind));
	}

	for (let i = 0; i < count; i += 1) {
		// Upward-fountain welding burst with occasional wide lateral sparks
		const upwardBias = Math.random() < 0.82;
		const angle = upwardBias
			? -Math.PI * (0.08 + Math.random() * 0.84)
			: Math.random() * Math.PI * 2;
		const speed = (kind === "plug" ? 210 : 155) + Math.random() * (kind === "plug" ? 470 : 365);
		const color = palette.colors[Math.floor(Math.random() * palette.colors.length)] ?? palette.arc;
		const jx = originX + (Math.random() - 0.5) * 6;
		const jy = originY + (Math.random() - 0.5) * 6;

		particles.push({
			x: jx,
			y: jy,
			prevX: jx,
			prevY: jy,
			vx: Math.cos(angle) * speed,
			vy: Math.sin(angle) * speed,
			age: 0,
			life: 0.28 + Math.random() * (kind === "plug" ? 0.42 : 0.3),
			size: 1.3 + Math.random() * 1.9,
			color,
			coreColor: palette.core,
			cracklePhase: Math.random() * Math.PI * 2,
			canSplit: Math.random() < 0.24,
		});
	}
}

function stepFrame(timestamp: number): void {
	if (!ctx2d || !canvasEl) {
		rafId = 0;
		return;
	}

	const dt = lastFrameTime > 0 ? Math.min(0.034, (timestamp - lastFrameTime) / 1000) : 0.016;
	lastFrameTime = timestamp;

	ctx2d.save();
	ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx2d.clearRect(0, 0, canvasEl.width / dpr, canvasEl.height / dpr);
	ctx2d.globalCompositeOperation = "lighter";

	// 1. Contact plasma flashes
	for (let i = flashes.length - 1; i >= 0; i -= 1) {
		const f = flashes[i];
		if (!f) {
			continue;
		}
		f.age += dt;
		if (f.age >= f.life) {
			flashes.splice(i, 1);
			continue;
		}
		const t = 1 - f.age / f.life;
		const grad = ctx2d.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
		grad.addColorStop(0, `rgba(255, 255, 255, ${String((0.75 * t).toFixed(3))})`);
		grad.addColorStop(0.35, `${f.color}88`);
		grad.addColorStop(1, "rgba(0, 0, 0, 0)");
		ctx2d.fillStyle = grad;
		ctx2d.beginPath();
		ctx2d.arc(f.x, f.y, f.radius * (1.15 - t * 0.25), 0, Math.PI * 2);
		ctx2d.fill();
	}

	// 2. Micro electric arcs
	for (let i = arcs.length - 1; i >= 0; i -= 1) {
		const arc = arcs[i];
		if (!arc) {
			continue;
		}
		arc.age += dt;
		if (arc.age >= arc.life) {
			arcs.splice(i, 1);
			continue;
		}
		const alpha = 1 - arc.age / arc.life;
		ctx2d.strokeStyle = arc.color;
		ctx2d.globalAlpha = alpha * 0.9;
		ctx2d.lineWidth = 1.6;
		ctx2d.beginPath();
		arc.points.forEach((pt, idx) => {
			const jx = idx === 0 ? pt.x : pt.x + (Math.random() - 0.5) * 2.4;
			const jy = idx === 0 ? pt.y : pt.y + (Math.random() - 0.5) * 2.4;
			if (idx === 0) {
				ctx2d?.moveTo(jx, jy);
			} else {
				ctx2d?.lineTo(jx, jy);
			}
		});
		ctx2d.stroke();
	}

	// 3. Welding spark streaks
	const gravity = 1040;
	const drag = Math.pow(0.08, dt); // smooth frame-rate-independent air resistance
	const floorY = window.innerHeight - 4;

	for (let i = particles.length - 1; i >= 0; i -= 1) {
		const p = particles[i];
		if (!p) {
			continue;
		}
		p.age += dt;
		if (p.age >= p.life) {
			particles.splice(i, 1);
			continue;
		}

		p.prevX = p.x;
		p.prevY = p.y;

		p.vx *= 1 - (1 - drag) * 0.32;
		p.vy = p.vy * (1 - (1 - drag) * 0.18) + gravity * dt;
		p.x += p.vx * dt;
		p.y += p.vy * dt;

		if (p.y >= floorY && p.vy > 0) {
			p.y = floorY;
			p.vy *= -0.42;
			p.vx *= 0.75;
		}

		// Mid-air micro-ember split ("滋滋" secondary pop)
		if (p.canSplit && p.age > p.life * 0.38) {
			p.canSplit = false;
			particles.push({
				x: p.x,
				y: p.y,
				prevX: p.x,
				prevY: p.y,
				vx: p.vx * 0.45 + (Math.random() - 0.5) * 190,
				vy: p.vy * 0.35 - 70 - Math.random() * 90,
				age: 0,
				life: 0.13 + Math.random() * 0.1,
				size: p.size * 0.65,
				color: p.color,
				coreColor: p.coreColor,
				cracklePhase: Math.random() * 6,
				canSplit: false,
			});
		}

		const lifeRatio = 1 - p.age / p.life;
		const flicker = 0.72 + 0.28 * Math.sin(p.age * 68 + p.cracklePhase);
		const alpha = Math.max(0, lifeRatio * flicker);

		// Outer colored ember streak
		const dx = p.x - p.prevX;
		const dy = p.y - p.prevY;
		const tailX = p.x - dx * 1.55;
		const tailY = p.y - dy * 1.55;

		ctx2d.globalAlpha = alpha;
		ctx2d.lineCap = "round";
		ctx2d.strokeStyle = p.color;
		ctx2d.lineWidth = p.size * (0.65 + lifeRatio * 0.75);
		ctx2d.beginPath();
		ctx2d.moveTo(tailX, tailY);
		ctx2d.lineTo(p.x, p.y);
		ctx2d.stroke();

		// Hot white-gold core tip
		ctx2d.strokeStyle = p.coreColor;
		ctx2d.lineWidth = Math.max(0.8, p.size * 0.48 * lifeRatio);
		ctx2d.beginPath();
		ctx2d.moveTo(p.prevX, p.prevY);
		ctx2d.lineTo(p.x, p.y);
		ctx2d.stroke();
	}

	ctx2d.restore();

	if (particles.length > 0 || arcs.length > 0 || flashes.length > 0) {
		rafId = window.requestAnimationFrame(stepFrame);
	} else {
		rafId = 0;
		lastFrameTime = 0;
	}
}

export function triggerElementSparks(
	el: HTMLElement,
	kind: SparkKind,
	coords?: { x: number; y: number },
): void {
	playSparkSizzle(kind);

	el.classList.remove("spark-surge");
	// Force reflow so rapid consecutive clicks re-trigger the CSS surge
	void el.offsetWidth;
	el.classList.add("spark-surge");
	window.setTimeout(() => {
		el.classList.remove("spark-surge");
	}, 360);

	if (prefersReducedMotion()) {
		return;
	}

	const rect = el.getBoundingClientRect();
	const originX = coords ? coords.x : rect.left + rect.width * 0.5;
	const originY = coords ? coords.y : rect.top + rect.height * 0.42;

	spawnParticles(originX, originY, kind);
	if (!rafId) {
		lastFrameTime = 0;
		rafId = window.requestAnimationFrame(stepFrame);
	}
}
