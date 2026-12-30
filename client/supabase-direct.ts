import type { AppStateResponse, JsonObject, ViewerGeo, VoteDirection } from "../shared/catalog.ts";
import {
	DAILY_VOTE_LIMIT,
	HANGZHOU_SUPABASE_ANON_KEY,
	HANGZHOU_SUPABASE_URL,
	PRESET_TAUNTS,
	asString,
	isJsonObject,
	normalizeCityLabel,
	parseSupabaseRpcStatePayload,
	toJsonValue,
} from "../shared/catalog.ts";

const VOTER_TOKEN_STORAGE_KEY = "dooocs_voter_token_v1";
const GEO_SESSION_STORAGE_KEY = "dooocs_viewer_geo_v1";

let memoryVoterToken = "";
let cachedGeo: ViewerGeo | null = null;
let geoInflightPromise: Promise<ViewerGeo> | null = null;

function generateRandomId(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `v-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}`;
}

export function getOrCreateVoterToken(): string {
	if (memoryVoterToken) {
		return memoryVoterToken;
	}
	try {
		const existing = window.localStorage.getItem(VOTER_TOKEN_STORAGE_KEY)?.trim();
		if (existing) {
			memoryVoterToken = existing;
			return existing;
		}
		const fresh = generateRandomId();
		window.localStorage.setItem(VOTER_TOKEN_STORAGE_KEY, fresh);
		memoryVoterToken = fresh;
		return fresh;
	} catch {
		memoryVoterToken = generateRandomId();
		return memoryVoterToken;
	}
}

function readCachedSessionGeo(): ViewerGeo | null {
	if (cachedGeo) {
		return cachedGeo;
	}
	try {
		const raw = window.sessionStorage.getItem(GEO_SESSION_STORAGE_KEY);
		if (!raw) {
			return null;
		}
		const parsed = toJsonValue(JSON.parse(raw));
		if (!isJsonObject(parsed)) {
			return null;
		}
		const cityZh = asString(parsed.cityZh).trim();
		if (!cityZh) {
			return null;
		}
		const mapped = normalizeCityLabel(cityZh);
		const geo: ViewerGeo = {
			cityZh: mapped.zh,
			cityEn: asString(parsed.cityEn, mapped.en) || mapped.en,
			region: asString(parsed.region),
			country: asString(parsed.country, "CN") || "CN",
		};
		cachedGeo = geo;
		return geo;
	} catch {
		return null;
	}
}

function writeCachedSessionGeo(geo: ViewerGeo): void {
	cachedGeo = geo;
	try {
		window.sessionStorage.setItem(GEO_SESSION_STORAGE_KEY, JSON.stringify(geo));
	} catch {
		// Ignore private browsing storage restrictions
	}
}

export async function resolveViewerGeo(simulatedCity = ""): Promise<ViewerGeo> {
	if (simulatedCity.trim()) {
		const mapped = normalizeCityLabel(simulatedCity);
		return {
			cityZh: mapped.zh,
			cityEn: mapped.en,
			region: "",
			country: "CN",
		};
	}

	const sessionHit = readCachedSessionGeo();
	if (sessionHit) {
		return sessionHit;
	}

	if (geoInflightPromise) {
		return geoInflightPromise;
	}

	geoInflightPromise = (async (): Promise<ViewerGeo> => {
		const fallback: ViewerGeo = {
			cityZh: "杭州",
			cityEn: "Hangzhou",
			region: "ZJ",
			country: "CN",
		};
		try {
			const controller = new AbortController();
			const timerId = window.setTimeout(() => {
				controller.abort();
			}, 2500);
			const response = await fetch(`${HANGZHOU_SUPABASE_URL}/functions/v1/dooocs-geo`, {
				method: "GET",
				signal: controller.signal,
			});
			window.clearTimeout(timerId);
			if (!response.ok) {
				return fallback;
			}
			const parsed = toJsonValue(await response.json());
			if (!isJsonObject(parsed)) {
				return fallback;
			}
			const rawCity = asString(parsed.cityZh).trim() || asString(parsed.cityEn).trim();
			if (!rawCity) {
				return fallback;
			}
			const mapped = normalizeCityLabel(rawCity);
			const resolved: ViewerGeo = {
				cityZh: mapped.zh,
				cityEn: asString(parsed.cityEn, mapped.en) || mapped.en,
				region: asString(parsed.region),
				country: asString(parsed.country, "CN") || "CN",
			};
			writeCachedSessionGeo(resolved);
			return resolved;
		} catch {
			return fallback;
		} finally {
			geoInflightPromise = null;
		}
	})();

	return geoInflightPromise;
}

function translateRpcError(rawMessage: string): string {
	if (rawMessage.includes("DAILY_VOTE_LIMIT_REACHED")) {
		return `今日 ${String(DAILY_VOTE_LIMIT)} 票额度已用完，明日 00:00 恢复 / Daily ${String(DAILY_VOTE_LIMIT)}-vote limit reached`;
	}
	if (rawMessage.includes("RATE_LIMIT_EXCEEDED")) {
		return "手速快过 AI 推理速率，请歇 10 秒再点 / Slow down for 10s";
	}
	return rawMessage || "Request failed";
}

async function callHangzhouRpc(
	rpcName: string,
	payload: JsonObject,
	geo: ViewerGeo,
): Promise<AppStateResponse> {
	const response = await fetch(`${HANGZHOU_SUPABASE_URL}/rest/v1/rpc/${rpcName}`, {
		method: "POST",
		headers: {
			apikey: HANGZHOU_SUPABASE_ANON_KEY,
			Authorization: `Bearer ${HANGZHOU_SUPABASE_ANON_KEY}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(payload),
	});

	const rawText = await response.text();
	const parsed = rawText ? toJsonValue(JSON.parse(rawText)) : null;

	if (!response.ok) {
		const errMsg =
			isJsonObject(parsed) && typeof parsed.message === "string"
				? parsed.message
				: isJsonObject(parsed) && typeof parsed.error === "string"
					? parsed.error
					: `HTTP ${String(response.status)}`;
		throw new Error(translateRpcError(errMsg));
	}

	return parseSupabaseRpcStatePayload(
		parsed,
		{ cityZh: geo.cityZh, cityEn: geo.cityEn },
		HANGZHOU_SUPABASE_URL,
		HANGZHOU_SUPABASE_ANON_KEY,
	);
}

export async function fetchDirectState(
	simulatedCity = "",
	onLateGeoResolved?: (geo: ViewerGeo) => void,
): Promise<AppStateResponse> {
	const voterToken = getOrCreateVoterToken();
	const geoPromise = resolveViewerGeo(simulatedCity);

	// Race geo lookup against a short soft budget so clock state never waits on Geo-IP
	const immediateGeo =
		simulatedCity.trim() || readCachedSessionGeo()
			? await geoPromise
			: await Promise.race([
					geoPromise,
					new Promise<ViewerGeo | null>((resolve) => {
						window.setTimeout(() => {
							resolve(null);
						}, 350);
					}),
				]);

	const effectiveGeo: ViewerGeo = immediateGeo ?? {
		cityZh: "杭州",
		cityEn: "Hangzhou",
		region: "ZJ",
		country: "CN",
	};

	if (!immediateGeo && onLateGeoResolved) {
		void geoPromise.then((resolved) => {
			onLateGeoResolved(resolved);
		});
	}

	return callHangzhouRpc("dooocs_get_state", { p_voter_token: voterToken }, effectiveGeo);
}

export async function castDirectVote(
	direction: VoteDirection,
	simulatedCity = "",
): Promise<AppStateResponse> {
	const geo = await resolveViewerGeo(simulatedCity);
	const bytes = new Uint32Array(1);
	crypto.getRandomValues(bytes);
	const variant = (bytes[0] ?? 0) % 4;

	return callHangzhouRpc(
		"dooocs_cast_vote",
		{
			p_direction: direction,
			p_city: geo.cityZh,
			p_region: geo.region,
			p_country: geo.country,
			p_variant: variant,
			p_voter_token: getOrCreateVoterToken(),
		},
		geo,
	);
}

export async function sendDirectTaunt(
	tauntId: string,
	simulatedCity = "",
): Promise<AppStateResponse> {
	const exists = PRESET_TAUNTS.some((item) => item.id === tauntId);
	if (!exists) {
		throw new Error("Unknown tauntId");
	}
	const geo = await resolveViewerGeo(simulatedCity);
	return callHangzhouRpc(
		"dooocs_record_event",
		{
			p_event_type: "taunt",
			p_city: geo.cityZh,
			p_taunt_id: tauntId,
			p_voter_token: getOrCreateVoterToken(),
		},
		geo,
	);
}

export async function triggerDirectPullPlug(simulatedCity = ""): Promise<AppStateResponse> {
	const geo = await resolveViewerGeo(simulatedCity);
	return callHangzhouRpc(
		"dooocs_record_event",
		{
			p_event_type: "plug",
			p_city: geo.cityZh,
			p_taunt_id: "",
			p_voter_token: getOrCreateVoterToken(),
		},
		geo,
	);
}
