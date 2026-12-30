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

export interface ViewerGeo {
	cityZh: string;
	cityEn: string;
	region: string;
	country: string;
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

export const HANGZHOU_SUPABASE_URL = "https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net";
export const HANGZHOU_SUPABASE_ANON_KEY =
	"eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiIsInJlZiI6InNwYi1icDFpOWMwdjJoMGQ4YTgyIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3OTU5MzcyNTMsImV4cCI6MjExMTUxMzI1M30.qviOLz7oj6_yWTFyAVV1_1ALBDk0Qrh1g_1LrKqfBMU";
export const REALTIME_FEED_TABLE = "dooocs_activity_feed";

export const CITY_NAME_MAP: Readonly<Record<string, { zh: string; en: string }>> = {
	hangzhou: { zh: "杭州", en: "Hangzhou" },
	杭州: { zh: "杭州", en: "Hangzhou" },
	beijing: { zh: "北京", en: "Beijing" },
	北京: { zh: "北京", en: "Beijing" },
	shanghai: { zh: "上海", en: "Shanghai" },
	上海: { zh: "上海", en: "Shanghai" },
	shenzhen: { zh: "深圳", en: "Shenzhen" },
	深圳: { zh: "深圳", en: "Shenzhen" },
	chengdu: { zh: "成都", en: "Chengdu" },
	成都: { zh: "成都", en: "Chengdu" },
	guangzhou: { zh: "广州", en: "Guangzhou" },
	广州: { zh: "广州", en: "Guangzhou" },
	wuhan: { zh: "武汉", en: "Wuhan" },
	武汉: { zh: "武汉", en: "Wuhan" },
	nanjing: { zh: "南京", en: "Nanjing" },
	南京: { zh: "南京", en: "Nanjing" },
	suzhou: { zh: "苏州", en: "Suzhou" },
	苏州: { zh: "苏州", en: "Suzhou" },
	chongqing: { zh: "重庆", en: "Chongqing" },
	重庆: { zh: "重庆", en: "Chongqing" },
	xian: { zh: "西安", en: "Xi'an" },
	"xi'an": { zh: "西安", en: "Xi'an" },
	西安: { zh: "西安", en: "Xi'an" },
	changsha: { zh: "长沙", en: "Changsha" },
	长沙: { zh: "长沙", en: "Changsha" },
	xiamen: { zh: "厦门", en: "Xiamen" },
	厦门: { zh: "厦门", en: "Xiamen" },
	hefei: { zh: "合肥", en: "Hefei" },
	合肥: { zh: "合肥", en: "Hefei" },
	tianjin: { zh: "天津", en: "Tianjin" },
	天津: { zh: "天津", en: "Tianjin" },
	qingdao: { zh: "青岛", en: "Qingdao" },
	青岛: { zh: "青岛", en: "Qingdao" },
	zhengzhou: { zh: "郑州", en: "Zhengzhou" },
	郑州: { zh: "郑州", en: "Zhengzhou" },
	ningbo: { zh: "宁波", en: "Ningbo" },
	宁波: { zh: "宁波", en: "Ningbo" },
	wuxi: { zh: "无锡", en: "Wuxi" },
	无锡: { zh: "无锡", en: "Wuxi" },
	dongguan: { zh: "东莞", en: "Dongguan" },
	东莞: { zh: "东莞", en: "Dongguan" },
	foshan: { zh: "佛山", en: "Foshan" },
	佛山: { zh: "佛山", en: "Foshan" },
	zhuhai: { zh: "珠海", en: "Zhuhai" },
	珠海: { zh: "珠海", en: "Zhuhai" },
	fuzhou: { zh: "福州", en: "Fuzhou" },
	福州: { zh: "福州", en: "Fuzhou" },
	jinan: { zh: "济南", en: "Jinan" },
	济南: { zh: "济南", en: "Jinan" },
	dalian: { zh: "大连", en: "Dalian" },
	大连: { zh: "大连", en: "Dalian" },
	shenyang: { zh: "沈阳", en: "Shenyang" },
	沈阳: { zh: "沈阳", en: "Shenyang" },
	harbin: { zh: "哈尔滨", en: "Harbin" },
	哈尔滨: { zh: "哈尔滨", en: "Harbin" },
	changchun: { zh: "长春", en: "Changchun" },
	长春: { zh: "长春", en: "Changchun" },
	shijiazhuang: { zh: "石家庄", en: "Shijiazhuang" },
	石家庄: { zh: "石家庄", en: "Shijiazhuang" },
	taiyuan: { zh: "太原", en: "Taiyuan" },
	太原: { zh: "太原", en: "Taiyuan" },
	nanchang: { zh: "南昌", en: "Nanchang" },
	南昌: { zh: "南昌", en: "Nanchang" },
	kunming: { zh: "昆明", en: "Kunming" },
	昆明: { zh: "昆明", en: "Kunming" },
	guiyang: { zh: "贵阳", en: "Guiyang" },
	贵阳: { zh: "贵阳", en: "Guiyang" },
	nanning: { zh: "南宁", en: "Nanning" },
	南宁: { zh: "南宁", en: "Nanning" },
	haikou: { zh: "海口", en: "Haikou" },
	海口: { zh: "海口", en: "Haikou" },
	urumqi: { zh: "乌鲁木齐", en: "Urumqi" },
	乌鲁木齐: { zh: "乌鲁木齐", en: "Urumqi" },
	"hong kong": { zh: "香港", en: "Hong Kong" },
	香港: { zh: "香港", en: "Hong Kong" },
	macau: { zh: "澳门", en: "Macau" },
	澳门: { zh: "澳门", en: "Macau" },
	taipei: { zh: "台北", en: "Taipei" },
	台北: { zh: "台北", en: "Taipei" },
	tokyo: { zh: "东京", en: "Tokyo" },
	东京: { zh: "东京", en: "Tokyo" },
	singapore: { zh: "新加坡", en: "Singapore" },
	新加坡: { zh: "新加坡", en: "Singapore" },
	"san francisco": { zh: "旧金山", en: "San Francisco" },
	"san jose": { zh: "硅谷", en: "Silicon Valley" },
	旧金山: { zh: "旧金山", en: "San Francisco" },
	硅谷: { zh: "硅谷", en: "Silicon Valley" },
	"los angeles": { zh: "洛杉矶", en: "Los Angeles" },
	洛杉矶: { zh: "洛杉矶", en: "Los Angeles" },
	seattle: { zh: "西雅图", en: "Seattle" },
	西雅图: { zh: "西雅图", en: "Seattle" },
	"new york": { zh: "纽约", en: "New York" },
	纽约: { zh: "纽约", en: "New York" },
	london: { zh: "伦敦", en: "London" },
	伦敦: { zh: "伦敦", en: "London" },
};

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

export function normalizeCityLabel(rawCity: string): { zh: string; en: string } {
	const trimmed = rawCity.trim();
	if (!trimmed) {
		return { zh: "杭州", en: "Hangzhou" };
	}
	const found = CITY_NAME_MAP[trimmed.toLowerCase()];
	if (found) {
		return found;
	}
	const safe = trimmed
		.replaceAll(/[^\p{L}\p{N}\s'-]/gu, "")
		.slice(0, 24)
		.trim();
	if (!safe) {
		return { zh: "赛博防空洞", en: "Cyber Bunker" };
	}
	return { zh: safe, en: safe };
}

export function buildTargetTimestampMs(baseIso: string, offsetSeconds: number): number {
	const baseMs = Date.parse(baseIso);
	const validBase = Number.isFinite(baseMs) ? baseMs : Date.parse(BASE_DOOMSDAY_ISO);
	return validBase + offsetSeconds * 1000;
}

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

export function parseSupabaseRpcStatePayload(
	raw: JsonValue,
	geo: { cityZh: string; cityEn: string },
	supabaseUrl: string,
	supabaseAnonKey: string,
): AppStateResponse {
	if (!isJsonObject(raw)) {
		throw new Error("Invalid Supabase RPC payload");
	}
	const clockRow = isJsonObject(raw.clock) ? raw.clock : {};
	const baseTargetAt = asString(clockRow.base_target_at, BASE_DOOMSDAY_ISO);
	const offsetSeconds = asNumber(clockRow.offset_seconds, 0);

	const parseSnakeCities = (arr: JsonValue | undefined): Array<CityStat> => {
		if (!Array.isArray(arr)) {
			return [];
		}
		return arr.filter(isJsonObject).map((row) => {
			const label = normalizeCityLabel(asString(row.city, "杭州"));
			return {
				city: label.zh,
				cityEn: label.en,
				accelerateVotes: asNumber(row.accelerate_votes),
				extendVotes: asNumber(row.extend_votes),
			};
		});
	};

	const feed: Array<ActivityEvent> = Array.isArray(raw.feed)
		? raw.feed.filter(isJsonObject).map((row) => {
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
			})
		: [];

	const dailyLimit = Math.max(1, asNumber(raw.daily_vote_limit, DAILY_VOTE_LIMIT));
	const dailyUsed = Math.min(dailyLimit, Math.max(0, asNumber(raw.daily_votes_used, 0)));

	return {
		mode: "supabase",
		viewerCity: geo.cityZh,
		viewerCityEn: geo.cityEn,
		supabaseUrl,
		supabaseAnonKey,
		serverTime: asString(raw.server_time, new Date().toISOString()),
		clock: {
			baseTargetAt,
			offsetSeconds,
			targetTimestampMs: buildTargetTimestampMs(baseTargetAt, offsetSeconds),
			accelerateCount: asNumber(clockRow.accelerate_count, 0),
			extendCount: asNumber(clockRow.extend_count, 0),
			pullPlugCount: asNumber(clockRow.pull_plug_count, 0),
			updatedAt: asString(clockRow.updated_at, new Date().toISOString()),
		},
		dailyVotesUsed: dailyUsed,
		dailyVoteLimit: dailyLimit,
		anxiousTop3: parseSnakeCities(raw.anxious_top3),
		stubbornTop3: parseSnakeCities(raw.stubborn_top3),
		feed,
	};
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
