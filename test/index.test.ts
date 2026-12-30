import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import type { AppStateResponse } from "../shared/catalog.ts";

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
});
