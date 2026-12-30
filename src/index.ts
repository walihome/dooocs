import { env } from "cloudflare:workers";
import type { JsonObject, JsonValue, VoteDirection } from "../shared/catalog.ts";
import { isJsonObject } from "../shared/catalog.ts";
import { resolveRequestGeo } from "./geo.ts";
import {
	DailyVoteLimitError,
	castVote,
	checkEdgeRateLimit,
	getFullState,
	resetDemoVoterQuota,
	resolveVoterHash,
	sendPresetTaunt,
	triggerPullPlug,
} from "./store.ts";

function jsonResponse(payload: unknown, status = 200): Response {
	return Response.json(payload, {
		status,
		headers: {
			"Cache-Control": "no-store",
		},
	});
}

async function parseJsonBody(request: Request): Promise<JsonObject> {
	const contentLength = Number(request.headers.get("Content-Length") ?? "0");
	if (contentLength > 16_384) {
		throw new Error("Payload too large");
	}
	const parsed = await request.json<JsonValue>();
	if (!isJsonObject(parsed)) {
		throw new Error("Invalid JSON object");
	}
	return parsed;
}

function getErrorMessage(error: unknown): string {
	if (
		typeof error === "object" &&
		error !== null &&
		"message" in error &&
		typeof error.message === "string"
	) {
		return error.message;
	}
	return "Unknown error";
}

async function handleApiRequest(request: Request): Promise<Response> {
	const url = new URL(request.url);
	const geo = resolveRequestGeo(request);
	const voterHash = await resolveVoterHash(request);

	if (request.method === "GET" && url.pathname === "/api/state") {
		const state = await getFullState(env, geo, voterHash);
		return jsonResponse(state);
	}

	if (request.method !== "POST") {
		return jsonResponse({ error: "Method not allowed" }, 405);
	}

	const allowed = await checkEdgeRateLimit(request, url.pathname);
	if (!allowed) {
		return jsonResponse({ error: "手速快过 AI 推理速率，请歇 10 秒再点 / Slow down for 10s" }, 429);
	}

	if (url.pathname === "/api/vote") {
		const body = await parseJsonBody(request);
		const rawDirection = body.direction;
		if (rawDirection !== "accelerate" && rawDirection !== "extend") {
			return jsonResponse({ error: "Invalid direction" }, 400);
		}
		const direction: VoteDirection = rawDirection;
		const nextState = await castVote(env, geo, direction, voterHash);
		console.log(
			JSON.stringify({
				message: "clock_vote",
				direction,
				city: geo.cityZh,
				dailyVotesUsed: nextState.dailyVotesUsed,
				mode: nextState.mode,
			}),
		);
		return jsonResponse(nextState);
	}

	if (url.pathname === "/api/taunt") {
		const body = await parseJsonBody(request);
		const tauntId = typeof body.tauntId === "string" ? body.tauntId : "";
		if (!tauntId) {
			return jsonResponse({ error: "Missing tauntId" }, 400);
		}
		const nextState = await sendPresetTaunt(env, geo, tauntId, voterHash);
		console.log(
			JSON.stringify({
				message: "preset_taunt",
				tauntId,
				city: geo.cityZh,
			}),
		);
		return jsonResponse(nextState);
	}

	if (url.pathname === "/api/pull-plug") {
		const nextState = await triggerPullPlug(env, geo, voterHash);
		console.log(
			JSON.stringify({
				message: "pull_plug_attempt",
				city: geo.cityZh,
				pullPlugCount: nextState.clock.pullPlugCount,
			}),
		);
		return jsonResponse(nextState);
	}

	if (url.pathname === "/api/reset-demo") {
		const nextState = await resetDemoVoterQuota(env, geo, voterHash);
		if (!nextState) {
			return jsonResponse({ error: "Only available in preview sandbox" }, 403);
		}
		return jsonResponse(nextState);
	}

	return jsonResponse({ error: "API route not found" }, 404);
}

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		try {
			if (url.pathname.startsWith("/api/")) {
				return await handleApiRequest(request);
			}
			return await env.ASSETS.fetch(request);
		} catch (error: unknown) {
			if (error instanceof DailyVoteLimitError) {
				return jsonResponse({ error: error.message }, 429);
			}
			const message = getErrorMessage(error);
			console.error(
				JSON.stringify({
					message: "worker_request_failed",
					path: url.pathname,
					method: request.method,
					error: message,
				}),
			);
			return jsonResponse({ error: message }, 500);
		}
	},
} satisfies ExportedHandler<Env>;
