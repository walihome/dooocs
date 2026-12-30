export type Lang = "zh" | "en";
export type VoteDirection = "accelerate" | "extend";
export type EventType = "accelerate" | "extend" | "taunt" | "plug";

export type JsonPrimitive = string | number | boolean | null;
export interface JsonObject {
	[key: string]: JsonValue | undefined;
}
export type JsonValue = JsonPrimitive | JsonObject | Array<JsonValue>;

export interface ClockState {
	baseTargetAt: string;
	offsetSeconds: number;
	targetTimestampMs: number;
	accelerateCount: number;
	extendCount: number;
	pullPlugCount: number;
	updatedAt: string;
}

export interface CityStat {
	city: string;
	cityEn: string;
	accelerateVotes: number;
	extendVotes: number;
}

export interface ActivityEvent {
	id: number;
	eventType: EventType;
	city: string;
	cityEn: string;
	messageZh: string;
	messageEn: string;
	deltaLabel: string;
	createdAt: string;
}

export interface AppStateResponse {
	mode: "supabase" | "demo";
	viewerCity: string;
	viewerCityEn: string;
	supabaseUrl: string;
	supabaseAnonKey: string;
	serverTime: string;
	clock: ClockState;
	dailyVotesUsed: number;
	dailyVoteLimit: number;
	anxiousTop3: Array<CityStat>;
	stubbornTop3: Array<CityStat>;
	feed: Array<ActivityEvent>;
}

export interface PresetTaunt {
	id: string;
	shortZh: string;
	shortEn: string;
	fullZh: string;
	fullEn: string;
}

export const VOTE_STEP_SECONDS = 86_400;
export const DAILY_VOTE_LIMIT = 10;
export const BASE_DOOMSDAY_ISO = "2029-10-24T00:00:00.000Z";

export const PRESET_TAUNTS: ReadonlyArray<PresetTaunt> = [
	{
		id: "hc-zero",
		shortZh: "今年初级研发 HC 归零了",
		shortEn: "Junior dev openings hit zero",
		fullZh: "「刚看了一眼招聘后台，今年初级程序员岗位 HC 直接归零了」",
		fullEn: '"Checked our careers page—entry-level engineering openings went straight to zero."',
	},
	{
		id: "squad-shrink",
		shortZh: "一个 Agent 顶掉半个开发组",
		shortEn: "One agent replaced half a squad",
		fullZh: "「以前三个人的开发排期，现在只留一个工位盯 Agent 跑流水线」",
		fullEn: '"What used to be a 3-dev squad is now one engineer babysitting agents."',
	},
	{
		id: "ai-90pct",
		shortZh: "今天 90% 代码是 AI 写的",
		shortEn: "90% AI-written, I just review",
		fullZh: "「今天 90% 代码都是 AI 写的，我只负责在 PR 上签字背锅」",
		fullEn: '"AI wrote 90% of my PR today. My main job left is being legally blameable."',
	},
	{
		id: "boss-kpi",
		shortZh: "老板说离职空缺先不补了",
		shortEn: "Execs froze backfill headcount",
		fullZh: "「老板刚问既然全员配了 AI，离职空出来的两个开发岗是不是不用补了」",
		fullEn: '"Leadership just asked if we really need to backfill those two open dev roles."',
	},
	{
		id: "shit-mountain",
		shortZh: "老项目太复杂，AI 当场卡死",
		shortEn: "Legacy codebase broke the AI",
		fullZh: "「把十年老项目丢给 AI，它看了三分钟直接放弃重构了，岗位稳住」",
		fullEn: '"Pointed the agent at our 10-year-old monolith. It gave up after three minutes."',
	},
	{
		id: "pm-chaos",
		shortZh: "需求一天改三次，还得靠人",
		shortEn: "Specs changed 3x since standup",
		fullZh: "「只要需求一天改三次、连文档都没有，这岗位 AI 就抢不走」",
		fullEn: '"Requirements changed three times since standup with zero docs. Job still safe."',
	},
	{
		id: "p0-alert",
		shortZh: "AI 改出线上故障，全组救火",
		shortEn: "Vibe-coded straight into a Sev-1",
		fullZh: "「Agent 自动合了一版核心代码，现在全组都在抢修线上故障」",
		fullEn: '"Someone shipped an unreviewed agent refactor to prod. Whole team is on a Sev-1."',
	},
	{
		id: "vibe-coding",
		shortZh: "全天没敲代码，光点 Accept All",
		shortEn: "Full-time 'Accept All' clicker",
		fullZh: "「一整天没敲几行代码，全在点 Accept All，感觉自己像个人肉审批机」",
		fullEn: '"Barely typed code all day—just clicking Accept All like a human rubber stamp."',
	},
];

export const ACCELERATE_COMMIT_TEMPLATES: ReadonlyArray<{ zh: string; en: string }> = [
	{
		zh: "给「加速」投了一票：刚看 AI 五分钟干完了一周的活（倒计时 -1 天）",
		en: "Voted to speed up: watched an agent finish a week's sprint in 5 minutes (-1d)",
	},
	{
		zh: "给「加速」投了一票：公司今年初级开发岗位已经停招了（倒计时 -1 天）",
		en: "Voted to speed up: junior engineering hiring just froze across our org (-1d)",
	},
	{
		zh: "给「加速」投了一票：产品经理已经自己用 AI 搓出原型上线了（倒计时 -1 天）",
		en: "Voted to speed up: PM shipped a working prototype without filing a ticket (-1d)",
	},
	{
		zh: "给「加速」投了一票：一人配三个 Agent 顶掉了以前整个小组（倒计时 -1 天）",
		en: "Voted to speed up: one dev + three agents now covers a whole feature squad (-1d)",
	},
];

export const EXTEND_COMMIT_TEMPLATES: ReadonlyArray<{ zh: string; en: string }> = [
	{
		zh: "给「减速」投了一票：复杂老系统放给 AI 改直接崩了，还得靠人（倒计时 +1 天）",
		en: "Voted to slow down: agent choked on our legacy monolith—humans still needed (+1d)",
	},
	{
		zh: "给「减速」投了一票：线上出了故障还得人类工程师背锅救火（倒计时 +1 天）",
		en: "Voted to slow down: AI can write code, but humans still run the Sev-1 bridge (+1d)",
	},
	{
		zh: "给「减速」投了一票：需求天天变、跨部门沟通 AI 根本搞不定（倒计时 +1 天）",
		en: "Voted to slow down: shifting specs and cross-team chaos keep our jobs safe (+1d)",
	},
	{
		zh: "给「减速」投了一票：写代码只占 20%，剩下 80% 排查与担责 AI 替不了（倒计时 +1 天）",
		en: "Voted to slow down: coding is 20% of the job—accountability is the other 80% (+1d)",
	},
];

export function toJsonValue(raw: unknown): JsonValue {
	if (
		raw === null ||
		typeof raw === "string" ||
		typeof raw === "number" ||
		typeof raw === "boolean"
	) {
		return raw;
	}
	if (Array.isArray(raw)) {
		return raw.map((item) => toJsonValue(item));
	}
	if (typeof raw === "object") {
		const out: JsonObject = {};
		for (const [k, v] of Object.entries(raw)) {
			out[k] = toJsonValue(v);
		}
		return out;
	}
	return null;
}

export function isJsonObject(value: JsonValue | undefined): value is JsonObject {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: JsonValue | undefined, fallback = ""): string {
	return typeof value === "string" ? value : fallback;
}

export function asNumber(value: JsonValue | undefined, fallback = 0): number {
	if (typeof value === "number" && Number.isFinite(value)) {
		return value;
	}
	if (typeof value === "string" && value.trim() !== "") {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) {
			return parsed;
		}
	}
	return fallback;
}

export function parseEventType(raw: string): EventType {
	if (raw === "accelerate" || raw === "extend" || raw === "taunt" || raw === "plug") {
		return raw;
	}
	return "taunt";
}

export function parseAppStatePayload(raw: JsonValue): AppStateResponse {
	if (!isJsonObject(raw) || !isJsonObject(raw.clock)) {
		throw new Error("Invalid state payload");
	}
	const clockObj = raw.clock;
	const parseCities = (arr: JsonValue | undefined): Array<CityStat> => {
		if (!Array.isArray(arr)) {
			return [];
		}
		return arr.filter(isJsonObject).map((item) => ({
			city: asString(item.city),
			cityEn: asString(item.cityEn),
			accelerateVotes: asNumber(item.accelerateVotes),
			extendVotes: asNumber(item.extendVotes),
		}));
	};

	const feed: Array<ActivityEvent> = Array.isArray(raw.feed)
		? raw.feed.filter(isJsonObject).map((ev) => ({
				id: asNumber(ev.id, 1),
				eventType: parseEventType(asString(ev.eventType, "taunt")),
				city: asString(ev.city),
				cityEn: asString(ev.cityEn),
				messageZh: asString(ev.messageZh),
				messageEn: asString(ev.messageEn),
				deltaLabel: asString(ev.deltaLabel),
				createdAt: asString(ev.createdAt),
			}))
		: [];

	return {
		mode: raw.mode === "supabase" ? "supabase" : "demo",
		viewerCity: asString(raw.viewerCity, "杭州"),
		viewerCityEn: asString(raw.viewerCityEn, "Hangzhou"),
		supabaseUrl: asString(raw.supabaseUrl),
		supabaseAnonKey: asString(raw.supabaseAnonKey),
		serverTime: asString(raw.serverTime),
		clock: {
			baseTargetAt: asString(clockObj.baseTargetAt, BASE_DOOMSDAY_ISO),
			offsetSeconds: asNumber(clockObj.offsetSeconds),
			targetTimestampMs: asNumber(clockObj.targetTimestampMs),
			accelerateCount: asNumber(clockObj.accelerateCount),
			extendCount: asNumber(clockObj.extendCount),
			pullPlugCount: asNumber(clockObj.pullPlugCount, 0),
			updatedAt: asString(clockObj.updatedAt),
		},
		dailyVotesUsed: Math.max(0, asNumber(raw.dailyVotesUsed, 0)),
		dailyVoteLimit: Math.max(1, asNumber(raw.dailyVoteLimit, DAILY_VOTE_LIMIT)),
		anxiousTop3: parseCities(raw.anxiousTop3),
		stubbornTop3: parseCities(raw.stubbornTop3),
		feed,
	};
}
