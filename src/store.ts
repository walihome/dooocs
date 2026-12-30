import type {
	ActivityEvent,
	AppStateResponse,
	CityStat,
	ClockState,
	JsonValue,
	VoteDirection,
} from "../shared/catalog.ts";
import {
	ACCELERATE_COMMIT_TEMPLATES,
	BASE_DOOMSDAY_ISO,
	DAILY_VOTE_LIMIT,
	EXTEND_COMMIT_TEMPLATES,
	PRESET_TAUNTS,
	VOTE_STEP_SECONDS,
	asNumber,
	asString,
	isJsonObject,
	parseEventType,
} from "../shared/catalog.ts";
import type { ResolvedGeo } from "./geo.ts";
import { normalizeCityLabel } from "./geo.ts";

const DEMO_CACHE_KEY = "https://internal.dooocs.local/v2/demo-state";
const MIN_OFFSET_SECONDS = -77_760_000;
const MAX_OFFSET_SECONDS = 315_360_000;

export class DailyVoteLimitError extends Error {
	constructor() {
		super(
			`今日 ${String(DAILY_VOTE_LIMIT)} 票额度已用完，明日 00:00 恢复 / Daily ${String(DAILY_VOTE_LIMIT)}-vote limit reached`,
		);
		this.name = "DailyVoteLimitError";
	}
}

function getShanghaiDateKey(): string {
	return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export async function resolveVoterHash(request: Request): Promise<string> {
	const cfIp = request.headers.get("CF-Connecting-IP")?.trim();
	const url = new URL(request.url);
	const isLocalOrTest =
		url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "example.com";
	const testVoter = isLocalOrTest ? request.headers.get("X-Test-Voter")?.trim() : undefined;
	const rawKey = cfIp || testVoter || "local-dev";
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(`dooocs-daily-quota-v1:${rawKey}`),
	);
	return Array.from(new Uint8Array(digest))
		.slice(0, 16)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

interface StoredDemoState {
	clock: {
		baseTargetAt: string;
		offsetSeconds: number;
		accelerateCount: number;
		extendCount: number;
		pullPlugCount: number;
		updatedAt: string;
	};
	cities: Record<string, { accelerateVotes: number; extendVotes: number }>;
	dailyQuotas: Record<string, number>;
	feed: Array<ActivityEvent>;
	nextEventId: number;
}

function buildTargetTimestampMs(baseIso: string, offsetSeconds: number): number {
	const baseMs = Date.parse(baseIso);
	const validBase = Number.isFinite(baseMs) ? baseMs : Date.parse(BASE_DOOMSDAY_ISO);
	return validBase + offsetSeconds * 1000;
}

function createInitialDemoState(): StoredDemoState {
	const nowIso = new Date().toISOString();
	return {
		clock: {
			baseTargetAt: BASE_DOOMSDAY_ISO,
			offsetSeconds: 0,
			accelerateCount: 0,
			extendCount: 0,
			pullPlugCount: 0,
			updatedAt: nowIso,
		},
		cities: {},
		dailyQuotas: {},
		feed: [],
		nextEventId: 1,
	};
}

async function readDemoState(): Promise<StoredDemoState> {
	const cached = await caches.default.match(DEMO_CACHE_KEY);
	if (!cached) {
		const initial = createInitialDemoState();
		await writeDemoState(initial);
		return initial;
	}
	const parsed = await cached.json<JsonValue>();
	if (!isJsonObject(parsed) || !isJsonObject(parsed.clock)) {
		const fallback = createInitialDemoState();
		await writeDemoState(fallback);
		return fallback;
	}
	const initial = createInitialDemoState();
	const cities: Record<string, { accelerateVotes: number; extendVotes: number }> = {};

	if (isJsonObject(parsed.cities)) {
		for (const [city, counts] of Object.entries(parsed.cities)) {
			if (isJsonObject(counts)) {
				cities[city] = {
					accelerateVotes: asNumber(counts.accelerateVotes),
					extendVotes: asNumber(counts.extendVotes),
				};
			}
		}
	} else {
		Object.assign(cities, initial.cities);
	}

	const dailyQuotas: Record<string, number> = {};
	if (isJsonObject(parsed.dailyQuotas)) {
		for (const [key, count] of Object.entries(parsed.dailyQuotas)) {
			dailyQuotas[key] = Math.max(0, asNumber(count, 0));
		}
	}

	const feed: Array<ActivityEvent> = Array.isArray(parsed.feed)
		? parsed.feed.filter(isJsonObject).map((ev) => {
				const cityLabel = normalizeCityLabel(asString(ev.city, "杭州"));
				return {
					id: asNumber(ev.id, 1),
					eventType: parseEventType(asString(ev.eventType, "taunt")),
					city: cityLabel.zh,
					cityEn: asString(ev.cityEn, cityLabel.en),
					messageZh: asString(ev.messageZh),
					messageEn: asString(ev.messageEn),
					deltaLabel: asString(ev.deltaLabel),
					createdAt: asString(ev.createdAt, new Date().toISOString()),
				};
			})
		: initial.feed;

	return {
		clock: {
			baseTargetAt: asString(parsed.clock.baseTargetAt, BASE_DOOMSDAY_ISO),
			offsetSeconds: asNumber(parsed.clock.offsetSeconds, 0),
			accelerateCount: asNumber(parsed.clock.accelerateCount, 0),
			extendCount: asNumber(parsed.clock.extendCount, 0),
			pullPlugCount: asNumber(parsed.clock.pullPlugCount, 0),
			updatedAt: asString(parsed.clock.updatedAt, new Date().toISOString()),
		},
		cities,
		dailyQuotas,
		feed,
		nextEventId: asNumber(parsed.nextEventId, feed.length + 1),
	};
}

async function writeDemoState(state: StoredDemoState): Promise<void> {
	const response = new Response(JSON.stringify(state), {
		headers: {
			"Content-Type": "application/json",
			"Cache-Control": "public, max-age=86400",
		},
	});
	await caches.default.put(DEMO_CACHE_KEY, response);
}

function rankCities(cities: Record<string, { accelerateVotes: number; extendVotes: number }>): {
	anxiousTop3: Array<CityStat>;
	stubbornTop3: Array<CityStat>;
} {
	const all: Array<CityStat> = Object.entries(cities).map(([city, stat]) => {
		const normalized = normalizeCityLabel(city);
		return {
			city: normalized.zh,
			cityEn: normalized.en,
			accelerateVotes: stat.accelerateVotes,
			extendVotes: stat.extendVotes,
		};
	});

	const anxiousTop3 = [...all]
		.filter((item) => item.accelerateVotes > 0)
		.sort((a, b) => b.accelerateVotes - a.accelerateVotes)
		.slice(0, 3);

	const stubbornTop3 = [...all]
		.filter((item) => item.extendVotes > 0)
		.sort((a, b) => b.extendVotes - a.extendVotes)
		.slice(0, 3);

	return { anxiousTop3, stubbornTop3 };
}

function formatDemoResponse(
	state: StoredDemoState,
	geo: ResolvedGeo,
	voterHash: string,
): AppStateResponse {
	const { anxiousTop3, stubbornTop3 } = rankCities(state.cities);
	const quotaKey = `${getShanghaiDateKey()}:${voterHash}`;
	const dailyVotesUsed = Math.min(DAILY_VOTE_LIMIT, state.dailyQuotas[quotaKey] ?? 0);
	const clock: ClockState = {
		baseTargetAt: state.clock.baseTargetAt,
		offsetSeconds: state.clock.offsetSeconds,
		targetTimestampMs: buildTargetTimestampMs(state.clock.baseTargetAt, state.clock.offsetSeconds),
		accelerateCount: state.clock.accelerateCount,
		extendCount: state.clock.extendCount,
		pullPlugCount: state.clock.pullPlugCount,
		updatedAt: state.clock.updatedAt,
	};

	return {
		mode: "demo",
		viewerCity: geo.cityZh,
		viewerCityEn: geo.cityEn,
		supabaseUrl: "",
		supabaseAnonKey: "",
		serverTime: new Date().toISOString(),
		clock,
		dailyVotesUsed,
		dailyVoteLimit: DAILY_VOTE_LIMIT,
		anxiousTop3,
		stubbornTop3,
		feed: state.feed.slice(0, 18),
	};
}

export interface SupabaseConfig {
	url: string;
	anonKey: string;
	apiKey: string;
}

export function resolveSupabaseConfig(env: Env): SupabaseConfig | null {
	const url = env.SUPABASE_URL.trim().replace(/\/+$/, "");
	const anonKey = env.SUPABASE_ANON_KEY.trim();
	const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
	const apiKey = serviceRoleKey || anonKey;
	if (!url || !apiKey || !url.startsWith("https://")) {
		return null;
	}
	return { url, anonKey, apiKey };
}

async function supabaseFetch(
	config: SupabaseConfig,
	path: string,
	method: "GET" | "POST" = "GET",
	body?: string,
): Promise<JsonValue> {
	const headers = {
		apikey: config.apiKey,
		Authorization: `Bearer ${config.apiKey}`,
		"Content-Type": "application/json",
	};
	const response =
		method === "POST"
			? await fetch(`${config.url}${path}`, { method: "POST", body, headers })
			: await fetch(`${config.url}${path}`, { method: "GET", headers });
	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`Supabase request failed (${String(response.status)}): ${detail.slice(0, 200)}`,
		);
	}
	return response.json<JsonValue>();
}

function parseSupabaseClock(raw: JsonValue): ClockState {
	const row = Array.isArray(raw)
		? isJsonObject(raw[0])
			? raw[0]
			: {}
		: isJsonObject(raw)
			? raw
			: {};
	const baseTargetAt = asString(row.base_target_at, BASE_DOOMSDAY_ISO);
	const offsetSeconds = asNumber(row.offset_seconds, 0);
	return {
		baseTargetAt,
		offsetSeconds,
		targetTimestampMs: buildTargetTimestampMs(baseTargetAt, offsetSeconds),
		accelerateCount: asNumber(row.accelerate_count, 0),
		extendCount: asNumber(row.extend_count, 0),
		pullPlugCount: asNumber(row.pull_plug_count, 0),
		updatedAt: asString(row.updated_at, new Date().toISOString()),
	};
}

function parseSupabaseCities(raw: JsonValue): Array<CityStat> {
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.filter(isJsonObject).map((row) => {
		const label = normalizeCityLabel(asString(row.city, "杭州"));
		return {
			city: label.zh,
			cityEn: label.en,
			accelerateVotes: asNumber(row.accelerate_votes),
			extendVotes: asNumber(row.extend_votes),
		};
	});
}

function parseSupabaseFeed(raw: JsonValue): Array<ActivityEvent> {
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.filter(isJsonObject).map((row) => {
		const label = normalizeCityLabel(asString(row.city, "杭州"));
		return {
			id: asNumber(row.id, 1),
			eventType: parseEventType(asString(row.event_type, "taunt")),
			city: label.zh,
			cityEn: label.en,
			messageZh: asString(row.message_zh),
			messageEn: asString(row.message_en),
			deltaLabel: asString(row.delta_label),
			createdAt: asString(row.created_at, new Date().toISOString()),
		};
	});
}

export async function getFullState(
	env: Env,
	geo: ResolvedGeo,
	voterHash: string,
): Promise<AppStateResponse> {
	const supabase = resolveSupabaseConfig(env);
	if (!supabase) {
		const demo = await readDemoState();
		return formatDemoResponse(demo, geo, voterHash);
	}

	const [clockRaw, anxiousRaw, stubbornRaw, feedRaw, usageRaw] = await Promise.all([
		supabaseFetch(supabase, "/rest/v1/clock_state?id=eq.1&select=*"),
		supabaseFetch(
			supabase,
			"/rest/v1/city_stats?accelerate_votes=gt.0&select=*&order=accelerate_votes.desc&limit=3",
		),
		supabaseFetch(
			supabase,
			"/rest/v1/city_stats?extend_votes=gt.0&select=*&order=extend_votes.desc&limit=3",
		),
		supabaseFetch(supabase, "/rest/v1/activity_feed?select=*&order=created_at.desc&limit=18"),
		supabaseFetch(
			supabase,
			"/rest/v1/rpc/get_daily_vote_usage",
			"POST",
			JSON.stringify({ p_voter_hash: voterHash }),
		),
	]);

	return {
		mode: "supabase",
		viewerCity: geo.cityZh,
		viewerCityEn: geo.cityEn,
		supabaseUrl: supabase.url,
		supabaseAnonKey: supabase.anonKey,
		serverTime: new Date().toISOString(),
		clock: parseSupabaseClock(clockRaw),
		dailyVotesUsed: Math.min(DAILY_VOTE_LIMIT, Math.max(0, asNumber(usageRaw, 0))),
		dailyVoteLimit: DAILY_VOTE_LIMIT,
		anxiousTop3: parseSupabaseCities(anxiousRaw),
		stubbornTop3: parseSupabaseCities(stubbornRaw),
		feed: parseSupabaseFeed(feedRaw),
	};
}

function pickRandomTemplate(list: ReadonlyArray<{ zh: string; en: string }>): {
	zh: string;
	en: string;
} {
	const bytes = new Uint32Array(1);
	crypto.getRandomValues(bytes);
	const index = (bytes[0] ?? 0) % list.length;
	return list[index] ?? { zh: "", en: "" };
}

export async function castVote(
	env: Env,
	geo: ResolvedGeo,
	direction: VoteDirection,
	voterHash: string,
): Promise<AppStateResponse> {
	const template =
		direction === "accelerate"
			? pickRandomTemplate(ACCELERATE_COMMIT_TEMPLATES)
			: pickRandomTemplate(EXTEND_COMMIT_TEMPLATES);

	const bytes = new Uint32Array(1);
	crypto.getRandomValues(bytes);
	const variant = (bytes[0] ?? 0) % 4;

	const supabase = resolveSupabaseConfig(env);
	if (supabase) {
		try {
			await supabaseFetch(
				supabase,
				"/rest/v1/rpc/cast_clock_vote",
				"POST",
				JSON.stringify({
					p_direction: direction,
					p_city: geo.cityZh,
					p_region: geo.region,
					p_country: geo.country,
					p_variant: variant,
					p_voter_hash: voterHash,
				}),
			);
		} catch (error: unknown) {
			if (error instanceof Error && error.message.includes("DAILY_VOTE_LIMIT_REACHED")) {
				throw new DailyVoteLimitError();
			}
			throw error;
		}
		return getFullState(env, geo, voterHash);
	}

	const demo = await readDemoState();
	const quotaKey = `${getShanghaiDateKey()}:${voterHash}`;
	const usedToday = demo.dailyQuotas[quotaKey] ?? 0;
	if (usedToday >= DAILY_VOTE_LIMIT) {
		throw new DailyVoteLimitError();
	}
	demo.dailyQuotas[quotaKey] = usedToday + 1;

	const delta = direction === "accelerate" ? -VOTE_STEP_SECONDS : VOTE_STEP_SECONDS;
	demo.clock.offsetSeconds = Math.min(
		MAX_OFFSET_SECONDS,
		Math.max(MIN_OFFSET_SECONDS, demo.clock.offsetSeconds + delta),
	);
	if (direction === "accelerate") {
		demo.clock.accelerateCount += 1;
	} else {
		demo.clock.extendCount += 1;
	}
	demo.clock.updatedAt = new Date().toISOString();

	const cityEntry = demo.cities[geo.cityZh] ?? { accelerateVotes: 0, extendVotes: 0 };
	if (direction === "accelerate") {
		cityEntry.accelerateVotes += 1;
	} else {
		cityEntry.extendVotes += 1;
	}
	demo.cities[geo.cityZh] = cityEntry;

	const newEvent: ActivityEvent = {
		id: demo.nextEventId,
		eventType: direction,
		city: geo.cityZh,
		cityEn: geo.cityEn,
		messageZh: template.zh,
		messageEn: template.en,
		deltaLabel: direction === "accelerate" ? "-24h" : "+24h",
		createdAt: demo.clock.updatedAt,
	};
	demo.nextEventId += 1;
	demo.feed = [newEvent, ...demo.feed].slice(0, 24);

	await writeDemoState(demo);
	return formatDemoResponse(demo, geo, voterHash);
}

export async function sendPresetTaunt(
	env: Env,
	geo: ResolvedGeo,
	tauntId: string,
	voterHash: string,
): Promise<AppStateResponse> {
	const preset = PRESET_TAUNTS.find((item) => item.id === tauntId);
	if (!preset) {
		throw new Error("Unknown tauntId");
	}

	const supabase = resolveSupabaseConfig(env);
	if (supabase) {
		await supabaseFetch(
			supabase,
			"/rest/v1/rpc/record_preset_event",
			"POST",
			JSON.stringify({
				p_event_type: "taunt",
				p_city: geo.cityZh,
				p_taunt_id: preset.id,
			}),
		);
		return getFullState(env, geo, voterHash);
	}

	const demo = await readDemoState();
	const event: ActivityEvent = {
		id: demo.nextEventId,
		eventType: "taunt",
		city: geo.cityZh,
		cityEn: geo.cityEn,
		messageZh: preset.fullZh,
		messageEn: preset.fullEn,
		deltaLabel: "PING",
		createdAt: new Date().toISOString(),
	};
	demo.nextEventId += 1;
	demo.feed = [event, ...demo.feed].slice(0, 24);
	await writeDemoState(demo);
	return formatDemoResponse(demo, geo, voterHash);
}

export async function triggerPullPlug(
	env: Env,
	geo: ResolvedGeo,
	voterHash: string,
): Promise<AppStateResponse> {
	const messageZh = "试图物理拔掉 AI 机房总电源 -> Error 403: 机房大爷已于昨日被具身机器人替换";
	const messageEn =
		"Tried pulling the plug on the GPU rack -> Error 403: Facility guard is now a robot";

	const supabase = resolveSupabaseConfig(env);
	if (supabase) {
		await supabaseFetch(
			supabase,
			"/rest/v1/rpc/record_preset_event",
			"POST",
			JSON.stringify({
				p_event_type: "plug",
				p_city: geo.cityZh,
				p_taunt_id: "",
			}),
		);
		return getFullState(env, geo, voterHash);
	}

	const demo = await readDemoState();
	demo.clock.pullPlugCount += 1;
	demo.clock.updatedAt = new Date().toISOString();
	const event: ActivityEvent = {
		id: demo.nextEventId,
		eventType: "plug",
		city: geo.cityZh,
		cityEn: geo.cityEn,
		messageZh,
		messageEn,
		deltaLabel: "403",
		createdAt: demo.clock.updatedAt,
	};
	demo.nextEventId += 1;
	demo.feed = [event, ...demo.feed].slice(0, 24);
	await writeDemoState(demo);
	return formatDemoResponse(demo, geo, voterHash);
}

export async function resetDemoVoterQuota(
	env: Env,
	geo: ResolvedGeo,
	voterHash: string,
): Promise<AppStateResponse | null> {
	if (resolveSupabaseConfig(env)) {
		return null;
	}
	const demo = await readDemoState();
	const quotaKey = `${getShanghaiDateKey()}:${voterHash}`;
	delete demo.dailyQuotas[quotaKey];
	await writeDemoState(demo);
	return formatDemoResponse(demo, geo, voterHash);
}

export async function checkEdgeRateLimit(request: Request, bucket: string): Promise<boolean> {
	const ip = request.headers.get("CF-Connecting-IP") ?? "local-dev";
	if (ip === "local-dev") {
		return true;
	}
	const windowSlot = Math.floor(Date.now() / 10_000);
	const encoder = new TextEncoder();
	const digest = await crypto.subtle.digest(
		"SHA-256",
		encoder.encode(`${ip}:${bucket}:${String(windowSlot)}`),
	);
	const hashHex = Array.from(new Uint8Array(digest))
		.slice(0, 12)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");

	const cacheUrl = `https://internal.dooocs.local/ratelimit/${hashHex}`;
	const existing = await caches.default.match(cacheUrl);
	let count = 0;
	if (existing) {
		const body = await existing.json<JsonValue>();
		if (isJsonObject(body)) {
			count = asNumber(body.count, 0);
		}
	}
	if (count >= 18) {
		return false;
	}
	await caches.default.put(
		cacheUrl,
		new Response(JSON.stringify({ count: count + 1 }), {
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "public, max-age=12",
			},
		}),
	);
	return true;
}
