import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import type { AppStateResponse } from "../shared/catalog.ts";
import {
	HANGZHOU_SUPABASE_ANON_KEY,
	HANGZHOU_SUPABASE_URL,
	normalizeCityLabel,
	parseSupabaseRpcStatePayload,
} from "../shared/catalog.ts";

describe("dooocs Programmer Doomsday Clock Worker API", () => {
	it("returns clean zero-baseline clock state, empty city lists, and empty live feed initially", async () => {
		const response = await exports.default.fetch("https://example.com/api/state", {
			headers: { "X-Demo-City": "Hangzhou" },
		});
		expect(response.status).toBe(200);
		const data = await response.json<AppStateResponse>();
		expect(data.mode).toBe("demo");
		expect(data.viewerCity).toBe("杭州");
		expect(data.clock.accelerateCount).toBe(0);
		expect(data.clock.extendCount).toBe(0);
		expect(data.clock.pullPlugCount).toBe(0);
		expect(data.clock.offsetSeconds).toBe(0);
		expect(data.anxiousTop3).toEqual([]);
		expect(data.stubbornTop3).toEqual([]);
		expect(data.feed).toEqual([]);
	});

	it("shifts countdown backward on accelerate and forward on extend while tracking city votes", async () => {
		const initialRes = await exports.default.fetch("https://example.com/api/state");
		const initial = await initialRes.json<AppStateResponse>();

		const accelRes = await exports.default.fetch("https://example.com/api/vote", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Demo-City": "Hangzhou",
			},
			body: JSON.stringify({ direction: "accelerate" }),
		});
		expect(accelRes.status).toBe(200);
		const afterAccel = await accelRes.json<AppStateResponse>();
		expect(afterAccel.clock.accelerateCount).toBe(initial.clock.accelerateCount + 1);
		expect(afterAccel.clock.offsetSeconds).toBe(initial.clock.offsetSeconds - 86_400);

		const extendRes = await exports.default.fetch("https://example.com/api/vote", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Demo-City": "Chengdu",
			},
			body: JSON.stringify({ direction: "extend" }),
		});
		expect(extendRes.status).toBe(200);
		const afterExtend = await extendRes.json<AppStateResponse>();
		expect(afterExtend.clock.extendCount).toBe(afterAccel.clock.extendCount + 1);
		expect(afterExtend.clock.offsetSeconds).toBe(initial.clock.offsetSeconds);
		expect(afterExtend.anxiousTop3[0]?.city).toBe("杭州");
		expect(afterExtend.stubbornTop3[0]?.city).toBe("成都");
	});

	it("accepts whitelisted preset taunts and rejects arbitrary free-text taunt IDs", async () => {
		const okRes = await exports.default.fetch("https://example.com/api/taunt", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Demo-City": "Shenzhen",
			},
			body: JSON.stringify({ tauntId: "hc-zero" }),
		});
		expect(okRes.status).toBe(200);
		const okData = await okRes.json<AppStateResponse>();
		expect(okData.feed[0]?.eventType).toBe("taunt");
		expect(okData.feed[0]?.city).toBe("深圳");

		const badRes = await exports.default.fetch("https://example.com/api/taunt", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ tauntId: "arbitrary-spam-injection" }),
		});
		expect(badRes.status).toBe(500);
	});

	it("records 403 pull-plug easter egg attempts", async () => {
		const plugRes = await exports.default.fetch("https://example.com/api/pull-plug", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({}),
		});
		expect(plugRes.status).toBe(200);
		const plugData = await plugRes.json<AppStateResponse>();
		expect(plugData.feed[0]?.eventType).toBe("plug");
		expect(plugData.clock.pullPlugCount).toBeGreaterThanOrEqual(1);
	});

	it("enforces the max 10 votes per person per day cap while isolating voters", async () => {
		for (let i = 1; i <= 10; i += 1) {
			const res = await exports.default.fetch("https://example.com/api/vote", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Demo-City": "Shanghai",
					"X-Test-Voter": "voter-alpha",
				},
				body: JSON.stringify({ direction: "accelerate" }),
			});
			expect(res.status).toBe(200);
			const state = await res.json<AppStateResponse>();
			expect(state.dailyVoteLimit).toBe(10);
			expect(state.dailyVotesUsed).toBe(i);
		}

		const blockedRes = await exports.default.fetch("https://example.com/api/vote", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Demo-City": "Shanghai",
				"X-Test-Voter": "voter-alpha",
			},
			body: JSON.stringify({ direction: "accelerate" }),
		});
		expect(blockedRes.status).toBe(429);

		const otherVoterRes = await exports.default.fetch("https://example.com/api/vote", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Demo-City": "Beijing",
				"X-Test-Voter": "voter-beta",
			},
			body: JSON.stringify({ direction: "extend" }),
		});
		expect(otherVoterRes.status).toBe(200);
		const otherState = await otherVoterRes.json<AppStateResponse>();
		expect(otherState.dailyVotesUsed).toBe(1);

		const resetRes = await exports.default.fetch("https://example.com/api/reset-demo", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Test-Voter": "voter-alpha",
			},
			body: JSON.stringify({}),
		});
		expect(resetRes.status).toBe(200);
		const resetState = await resetRes.json<AppStateResponse>();
		expect(resetState.dailyVotesUsed).toBe(0);
	});

	it("parses direct Hangzhou Supabase RPC payloads and normalizes domestic city labels", () => {
		expect(normalizeCityLabel("宁波")).toEqual({ zh: "宁波", en: "Ningbo" });
		expect(normalizeCityLabel("Los Angeles")).toEqual({ zh: "洛杉矶", en: "Los Angeles" });

		const parsed = parseSupabaseRpcStatePayload(
			{
				server_time: "2026-12-30T03:30:00Z",
				clock: {
					base_target_at: "2029-10-24T00:00:00Z",
					offset_seconds: -86_400,
					accelerate_count: 10,
					extend_count: 4,
					pull_plug_count: 2,
					updated_at: "2026-12-30T03:29:00Z",
				},
				daily_votes_used: 3,
				daily_vote_limit: 10,
				anxious_top3: [{ city: "杭州", accelerate_votes: 6, extend_votes: 1 }],
				stubborn_top3: [{ city: "上海", accelerate_votes: 2, extend_votes: 3 }],
				feed: [
					{
						id: 42,
						event_type: "accelerate",
						city: "深圳",
						message_zh: "测试加速",
						message_en: "Test speed up",
						delta_label: "-24h",
						created_at: "2026-12-30T03:29:00Z",
					},
				],
			},
			{ cityZh: "杭州", cityEn: "Hangzhou" },
			HANGZHOU_SUPABASE_URL,
			HANGZHOU_SUPABASE_ANON_KEY,
		);

		expect(parsed.mode).toBe("supabase");
		expect(parsed.viewerCity).toBe("杭州");
		expect(parsed.viewerCityEn).toBe("Hangzhou");
		expect(parsed.dailyVotesUsed).toBe(3);
		expect(parsed.clock.accelerateCount).toBe(10);
		expect(parsed.anxiousTop3[0]?.cityEn).toBe("Hangzhou");
		expect(parsed.stubbornTop3[0]?.cityEn).toBe("Shanghai");
		expect(parsed.feed[0]?.cityEn).toBe("Shenzhen");
	});
});
