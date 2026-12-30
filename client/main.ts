import type {
	ActivityEvent,
	AppStateResponse,
	CityStat,
	Lang,
	VoteDirection,
} from "../shared/catalog.ts";
import {
	DAILY_VOTE_LIMIT,
	PRESET_TAUNTS,
	isJsonObject,
	parseAppStatePayload,
	toJsonValue,
} from "../shared/catalog.ts";
import type { SparkKind } from "./fx.ts";
import { initSparkSystem, isSfxMuted, toggleSfxMuted, triggerElementSparks } from "./fx.ts";

interface ApiRequestPayload {
	direction?: VoteDirection;
	tauntId?: string;
}

const I18N: Record<Lang, Record<string, string>> = {
	zh: {
		pageTitle: "dooocs // 程序员岗位消失倒计时",
		brandSub: "程序员岗位消失倒计时",
		sfxLabel: "音效",
		heroEyebrow: "THE PROGRAMMER DOOMSDAY CLOCK",
		heroTitle: "距离程序员岗位消失还剩",
		unitYears: "年",
		unitDays: "天",
		unitHours: "时",
		unitMins: "分",
		unitSecs: "秒",
		campDoom: "加速派",
		campExtend: "减速派",
		btnAccelDelta: "倒计时 -1 天",
		btnAccelMain: "🔴 给加速投一票",
		btnAccelSub: "AI 替代太快了，岗位消失会更快到来",
		btnExtendDelta: "倒计时 +1 天",
		btnExtendMain: "🟢 给减速投一票",
		btnExtendSub: "复杂业务离不开人，岗位没那么快消失",
		anxiousTag: "TOP 3 · 加速榜",
		anxiousTitle: "😱 全网最焦虑城市 Top 3",
		anxiousDesc: "给「加速」投票最多的城市",
		stubbornTag: "TOP 3 · 减速榜",
		stubbornTitle: "🛡️ 全网最淡定城市 Top 3",
		stubbornDesc: "给「减速」投票最多的城市",
		bunkerTitle: "一线工位 · 实时动态",
		bunkerNote: "点一句你的工位现状，实时同步到全网日志",
		footerTagline: "记录 AI 时代程序员岗位的真实冷暖",
		btnPullPlug: "紧急措施：物理拔掉 AI 机房电源",
		btnPlugDismiss: "含泪回到工位继续改 Bug",
	},
	en: {
		pageTitle: "dooocs // Dev Jobs Countdown Clock",
		brandSub: "dev jobs countdown",
		sfxLabel: "SFX",
		heroEyebrow: "CROWDSOURCED BY SOFTWARE ENGINEERS",
		heroTitle: "Time Until Software Engineer Jobs Disappear",
		unitYears: "YRS",
		unitDays: "DAYS",
		unitHours: "HRS",
		unitMins: "MIN",
		unitSecs: "SEC",
		campDoom: "Speed Up",
		campExtend: "Slow Down",
		btnAccelDelta: "-1 DAY · SOONER",
		btnAccelMain: "🔴 Vote to Speed Up",
		btnAccelSub: "AI is replacing devs fast — jobs will disappear sooner",
		btnExtendDelta: "+1 DAY · LATER",
		btnExtendMain: "🟢 Vote to Slow Down",
		btnExtendSub: "Real engineering needs humans — jobs aren't going anywhere yet",
		anxiousTag: "TOP 3 · SPEED UP",
		anxiousTitle: "😱 Most Worried Cities (Top 3)",
		anxiousDesc: "Cities voting 'Speed Up' the most",
		stubbornTag: "TOP 3 · SLOW DOWN",
		stubbornTitle: "🛡️ Most Confident Cities (Top 3)",
		stubbornDesc: "Cities voting 'Slow Down' the most",
		bunkerTitle: "Live From the Trenches",
		bunkerNote: "Tap a status check to post to the live log",
		footerTagline: "Tracking the real-time pulse of software engineering jobs",
		btnPullPlug: "Emergency: Pull the Plug on the GPU Cluster",
		btnPlugDismiss: "Sigh and go back to fixing Jira tickets",
	},
};

const CITY_SLOGANS_ZH: Record<string, { doom: string; life: string }> = {
	杭州: { doom: "杭州卷王连夜快进", life: "杭州人毛结棍" },
	深圳: { doom: "南山灯火通明焦虑中", life: "深圳搞钱人犀利" },
	北京: { doom: "后厂村全员瑟瑟发抖", life: "北京老炮儿倍儿稳" },
	成都: { doom: "火锅都不香了", life: "四川人雄起·巴适" },
	上海: { doom: "张江咖啡浓度超标", life: "上海人老结棍个" },
	广州: { doom: "天河靓仔默默叹气", life: "广东人稳如泰山" },
	旧金山: { doom: "湾区遍地 Agent 创业", life: "硅谷祖传 COBOL 护体" },
};

let currentLang: Lang = "zh";
let appState: AppStateResponse | null = null;
let feedLoadError = "";
let simulatedDemoCity = "";
let livePresenceCount = 1;
let seenTopEventId = 0;
let hasInitialSyncCompleted = false;
let isVoteInFlight = false;
let realtimeSocket: WebSocket | null = null;
let localTabChannel: BroadcastChannel | null = null;
let pollTimerId = 0;
const presenceKeys = new Set<string>();

function byId(id: string): HTMLElement | null {
	return document.getElementById(id);
}

function getErrorText(error: unknown, fallback: string): string {
	if (
		typeof error === "object" &&
		error !== null &&
		"message" in error &&
		typeof error.message === "string"
	) {
		return error.message;
	}
	return fallback;
}

function formatNum(n: number): string {
	return new Intl.NumberFormat(currentLang === "zh" ? "zh-CN" : "en-US").format(n);
}

async function apiRequest(path: string, body?: ApiRequestPayload): Promise<AppStateResponse> {
	const headers: Record<string, string> = {};
	if (body) {
		headers["Content-Type"] = "application/json";
	}
	if (simulatedDemoCity) {
		headers["X-Demo-City"] = simulatedDemoCity;
	}
	const response = await fetch(path, {
		method: body ? "POST" : "GET",
		headers,
		body: body ? JSON.stringify(body) : undefined,
	});
	const rawText = await response.text();
	const parsed = toJsonValue(JSON.parse(rawText));
	if (!response.ok) {
		const errMsg =
			isJsonObject(parsed) && typeof parsed.error === "string" ? parsed.error : "Request failed";
		throw new Error(errMsg);
	}
	return parseAppStatePayload(parsed);
}

function setupModernDialogFallbacks(): void {
	if (!("closedBy" in HTMLDialogElement.prototype)) {
		for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
			dialog.addEventListener("click", (event) => {
				if (event.target !== dialog) {
					return;
				}
				const rect = dialog.getBoundingClientRect();
				const isDialogContent =
					rect.top <= event.clientY &&
					event.clientY <= rect.top + rect.height &&
					rect.left <= event.clientX &&
					event.clientX <= rect.left + rect.width;
				if (!isDialogContent) {
					dialog.close();
				}
			});
		}
	}
}

function tickClock(): void {
	if (!appState) {
		return;
	}
	const remainingMs = Math.max(0, appState.clock.targetTimestampMs - Date.now());
	const totalSeconds = remainingMs / 1000;

	const years = Math.floor(totalSeconds / (365 * 86_400));
	const remAfterYears = totalSeconds - years * 365 * 86_400;
	const days = Math.floor(remAfterYears / 86_400);
	const remAfterDays = remAfterYears - days * 86_400;
	const hours = Math.floor(remAfterDays / 3600);
	const remAfterHours = remAfterDays - hours * 3600;
	const mins = Math.floor(remAfterHours / 60);
	const secs = (remAfterHours - mins * 60).toFixed(1);

	const elY = byId("cd-years");
	const elD = byId("cd-days");
	const elH = byId("cd-hours");
	const elM = byId("cd-mins");
	const elS = byId("cd-secs");

	if (elY) {
		elY.textContent = String(years).padStart(2, "0");
	}
	if (elD) {
		elD.textContent = String(days).padStart(3, "0");
	}
	if (elH) {
		elH.textContent = String(hours).padStart(2, "0");
	}
	if (elM) {
		elM.textContent = String(mins).padStart(2, "0");
	}
	if (elS) {
		elS.textContent = secs.padStart(4, "0");
	}
}

function spawnBarrage(text: string): void {
	const stage = byId("barrage-stage");
	if (!stage) {
		return;
	}
	const pill = document.createElement("span");
	pill.className = "barrage-item";
	const lane = Math.floor(Math.random() * 3);
	pill.style.insetBlockStart = `${String(10 + lane * 38)}px`;
	pill.textContent = text;
	stage.append(pill);
	setTimeout(() => {
		pill.remove();
	}, 9000);
}

function renderPresence(): void {
	const el = byId("presence-text");
	if (!el) {
		return;
	}
	el.textContent =
		currentLang === "zh"
			? `此刻有 ${String(livePresenceCount)} 位程序员正在摸鱼盯表`
			: `${String(livePresenceCount)} devs doomscrolling the clock right now`;
}

function renderI18nStatic(): void {
	document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
	const dict = I18N[currentLang];
	if (dict.pageTitle) {
		document.title = dict.pageTitle;
	}
	for (const node of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
		const key = node.dataset.i18n;
		if (key && dict[key]) {
			node.textContent = dict[key];
		}
	}
	const toggle = byId("lang-toggle");
	if (toggle) {
		toggle.textContent = currentLang === "zh" ? "EN" : "中文";
		toggle.setAttribute(
			"aria-label",
			currentLang === "zh" ? "EN — Switch to English" : "中文 — 切换为中文",
		);
	}
	renderPresence();
	renderSfxToggle();
	renderTauntButtons();
	if (appState) {
		renderDynamicState(appState, false);
	} else {
		renderQuotaStatus(0, DAILY_VOTE_LIMIT);
		renderInitialPlaceholders();
	}
}

function renderSfxToggle(): void {
	const btn = byId("sfx-toggle");
	const icon = byId("sfx-icon");
	const muted = isSfxMuted();
	if (btn) {
		btn.setAttribute("aria-pressed", muted ? "false" : "true");
	}
	if (icon) {
		icon.textContent = muted ? "🔇" : "🔊";
	}
}

function renderQuotaStatus(used: number, limit: number): void {
	const remaining = Math.max(0, limit - used);
	const exhausted = remaining === 0;

	const btnAccel = document.querySelector<HTMLButtonElement>("button#btn-accelerate");
	const btnExtend = document.querySelector<HTMLButtonElement>("button#btn-extend");
	const shouldDisable = exhausted || isVoteInFlight;
	if (btnAccel) {
		btnAccel.disabled = shouldDisable;
	}
	if (btnExtend) {
		btnExtend.disabled = shouldDisable;
	}

	const feedbackEl = byId("vote-feedback");
	if (exhausted && feedbackEl && !feedbackEl.textContent) {
		feedbackEl.textContent =
			currentLang === "zh"
				? `今日 ${String(limit)} 票额度已全部用完，明日 00:00 恢复`
				: `All ${String(limit)} daily votes used — resets tomorrow at 00:00 (UTC+8)`;
	}
}

function renderInitialPlaceholders(): void {
	const list = byId("feed-list");
	if (list) {
		list.replaceChildren();
		const li = document.createElement("li");
		li.className = "log-item log-placeholder";
		if (feedLoadError) {
			const msg = document.createElement("span");
			msg.className = "log-msg";
			msg.textContent =
				currentLang === "zh"
					? `实时动态连接失败（${feedLoadError}）`
					: `Failed to load live feed (${feedLoadError})`;
			const retryBtn = document.createElement("button");
			retryBtn.type = "button";
			retryBtn.className = "log-retry-btn";
			retryBtn.textContent = currentLang === "zh" ? "点击重试" : "Retry";
			retryBtn.addEventListener("click", () => {
				feedLoadError = "";
				renderInitialPlaceholders();
				void refreshStateFromServer(false);
			});
			li.append(msg, retryBtn);
		} else {
			li.textContent =
				currentLang === "zh"
					? "正在同步全网一线工位实时动态..."
					: "Syncing live activity from developers...";
		}
		list.append(li);
	}
}

function renderCityList(containerId: string, list: Array<CityStat>, kind: "doom" | "life"): void {
	const container = byId(containerId);
	if (!container) {
		return;
	}
	container.replaceChildren();

	if (list.length === 0) {
		const empty = document.createElement("li");
		empty.className = "rank-row rank-empty";
		empty.textContent =
			currentLang === "zh"
				? kind === "doom"
					? "暂无城市上榜，投一票「加速」占领榜首"
					: "暂无城市上榜，投一票「减速」占领榜首"
				: kind === "doom"
					? "No cities ranked yet — vote 'Speed Up' first"
					: "No cities ranked yet — vote 'Slow Down' first";
		container.append(empty);
		return;
	}

	list.forEach((item, idx) => {
		const li = document.createElement("li");
		li.className = idx === 0 ? "rank-row rank-row-top" : "rank-row";

		const left = document.createElement("div");
		left.className = "rank-left";

		const num = document.createElement("span");
		num.className = "rank-num";
		num.textContent = `#${String(idx + 1)}`;

		const city = document.createElement("span");
		city.className = "rank-city";
		city.textContent = currentLang === "zh" ? item.city : item.cityEn;

		left.append(num, city);

		if (currentLang === "zh") {
			const sloganEntry = CITY_SLOGANS_ZH[item.city];
			const sloganText = sloganEntry
				? kind === "doom"
					? sloganEntry.doom
					: sloganEntry.life
				: kind === "doom"
					? `${item.city}卷麻了`
					: `${item.city}人牛逼`;
			const slogan = document.createElement("span");
			slogan.className = "rank-slogan";
			slogan.textContent = sloganText;
			left.append(slogan);
		}

		const votes = document.createElement("span");
		votes.className = "rank-votes";
		const count = kind === "doom" ? item.accelerateVotes : item.extendVotes;
		votes.textContent =
			currentLang === "zh" ? `${formatNum(count)} 票` : `${formatNum(count)} votes`;

		li.append(left, votes);
		container.append(li);
	});
}

function renderFeed(feed: Array<ActivityEvent>): void {
	const list = byId("feed-list");
	if (!list) {
		return;
	}
	list.replaceChildren();

	if (feed.length === 0) {
		const empty = document.createElement("li");
		empty.className = "log-item log-placeholder";
		empty.textContent =
			currentLang === "zh"
				? "暂无动态，点上方任意状态打个卡吧"
				: "No recent entries yet — tap a status button above";
		list.append(empty);
		return;
	}

	for (const ev of feed) {
		const li = document.createElement("li");
		li.className = "log-item";

		const time = document.createElement("span");
		time.className = "log-time";
		const dt = new Date(ev.createdAt);
		const hh = String(dt.getHours()).padStart(2, "0");
		const mm = String(dt.getMinutes()).padStart(2, "0");
		const ss = String(dt.getSeconds()).padStart(2, "0");
		time.textContent = `[${hh}:${mm}:${ss}]`;

		const city = document.createElement("span");
		city.className = "log-city";
		city.textContent = `[${currentLang === "zh" ? ev.city : ev.cityEn}]`;

		const badge = document.createElement("span");
		badge.className = `log-badge log-badge-${ev.eventType}`;
		badge.textContent = ev.deltaLabel || ev.eventType.toUpperCase();

		const msg = document.createElement("span");
		msg.className = "log-msg";
		msg.textContent = currentLang === "zh" ? ev.messageZh : ev.messageEn;

		li.append(time, city, badge, msg);
		list.append(li);
	}
}

function renderDynamicState(state: AppStateResponse, announceNewTopEvent = true): void {
	appState = state;

	const badge = byId("engine-badge");
	if (badge) {
		badge.textContent = state.mode === "supabase" ? "LIVE" : "LOCAL";
	}

	const cityLabel = byId("viewer-city-label");
	if (cityLabel) {
		cityLabel.textContent = currentLang === "zh" ? state.viewerCity : state.viewerCityEn;
	}

	const demoSelect = document.querySelector<HTMLSelectElement>("select#demo-city-select");
	if (demoSelect) {
		const isLocalhost =
			window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
		demoSelect.hidden = !isLocalhost;
	}

	const offsetDays = Math.round(state.clock.offsetSeconds / 86_400);
	const summary = byId("offset-summary");
	if (summary) {
		if (currentLang === "zh") {
			if (offsetDays === 0) {
				summary.textContent = "全网投票尚未偏移初始倒计时（当前累计 0 天）";
			} else if (offsetDays < 0) {
				summary.textContent = `全网投票累计已将倒计时加速 ${String(Math.abs(offsetDays))} 天（岗位消失提前）`;
			} else {
				summary.textContent = `全网投票累计已将倒计时减速 +${String(offsetDays)} 天（岗位消失延后）`;
			}
		} else if (offsetDays === 0) {
			summary.textContent = "Crowdsourced votes have not shifted the baseline clock yet (0 days)";
		} else if (offsetDays < 0) {
			summary.textContent = `Crowdsourced votes sped up the clock by ${String(Math.abs(offsetDays))} days`;
		} else {
			summary.textContent = `Crowdsourced votes slowed down the clock by +${String(offsetDays)} days`;
		}
	}

	const accelCount = state.clock.accelerateCount;
	const extendCount = state.clock.extendCount;
	const rawTotal = accelCount + extendCount;
	const doomPct = rawTotal === 0 ? "50.0" : ((accelCount / rawTotal) * 100).toFixed(1);
	const lifePct = rawTotal === 0 ? "50.0" : (100 - Number(doomPct)).toFixed(1);

	const elAccel = byId("accel-count");
	const elExtend = byId("extend-count");
	const elRatio = byId("tug-ratio");
	const elFill = byId("tug-fill-doom");

	if (elAccel) {
		elAccel.textContent = formatNum(accelCount);
	}
	if (elExtend) {
		elExtend.textContent = formatNum(extendCount);
	}
	if (elRatio) {
		elRatio.textContent = rawTotal === 0 ? "0% vs 0%" : `${doomPct}% vs ${lifePct}%`;
	}
	if (elFill) {
		elFill.style.inlineSize = `${doomPct}%`;
	}

	const plugCounter = byId("plug-counter-text");
	if (plugCounter) {
		plugCounter.textContent =
			currentLang === "zh"
				? `全球已有 ${formatNum(state.clock.pullPlugCount)} 人次试图物理拔电`
				: `${formatNum(state.clock.pullPlugCount)} devs have tried pulling the plug`;
	}

	renderQuotaStatus(state.dailyVotesUsed, state.dailyVoteLimit);
	renderCityList("anxious-list", state.anxiousTop3, "doom");
	renderCityList("stubborn-list", state.stubbornTop3, "life");
	renderFeed(state.feed);
	tickClock();

	const newest = state.feed[0];
	if (newest && newest.id > seenTopEventId) {
		if (hasInitialSyncCompleted && announceNewTopEvent) {
			const cityTag = currentLang === "zh" ? newest.city : newest.cityEn;
			const text = currentLang === "zh" ? newest.messageZh : newest.messageEn;
			spawnBarrage(`[${cityTag}] ${text}`);
		}
		seenTopEventId = newest.id;
	}
	hasInitialSyncCompleted = true;
}

function renderTauntButtons(): void {
	const wrap = byId("taunt-buttons");
	if (!wrap) {
		return;
	}
	wrap.replaceChildren();

	for (const item of PRESET_TAUNTS) {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "taunt-pill";
		btn.textContent = currentLang === "zh" ? item.shortZh : item.shortEn;
		btn.addEventListener("click", () => {
			void handlePresetTaunt(item.id);
		});
		wrap.append(btn);
	}
}

function showVoteFeedback(text: string): void {
	const el = byId("vote-feedback");
	if (el) {
		el.textContent = text;
	}
}

function broadcastLocalTabSync(): void {
	localTabChannel?.postMessage({ type: "refresh" });
}

async function handleVote(direction: VoteDirection): Promise<void> {
	if (isVoteInFlight) {
		return;
	}
	isVoteInFlight = true;
	if (appState) {
		renderQuotaStatus(appState.dailyVotesUsed, appState.dailyVoteLimit);
	}
	try {
		const next = await apiRequest("/api/vote", { direction });
		isVoteInFlight = false;
		renderDynamicState(next, true);
		broadcastLocalTabSync();

		const city = currentLang === "zh" ? next.viewerCity : next.viewerCityEn;
		const left = Math.max(0, next.dailyVoteLimit - next.dailyVotesUsed);
		const suffixZh =
			left === 0 ? ` · 今日 ${String(next.dailyVoteLimit)} 票已用完，明日 00:00 恢复` : "";
		const suffixEn = left === 0 ? ` · all ${String(next.dailyVoteLimit)} daily votes used` : "";
		if (direction === "accelerate") {
			showVoteFeedback(
				currentLang === "zh"
					? `⚡ [${city}] 已给「加速」投出一票（倒计时 -1 天${suffixZh}）`
					: `⚡ [${city}] Voted to speed up (-1 day${suffixEn}).`,
			);
		} else {
			showVoteFeedback(
				currentLang === "zh"
					? `🛡️ [${city}] 已给「减速」投出一票（倒计时 +1 天${suffixZh}）`
					: `🛡️ [${city}] Voted to slow down (+1 day${suffixEn}).`,
			);
		}
	} catch (error: unknown) {
		isVoteInFlight = false;
		const msg = getErrorText(error, "Vote failed");
		if (appState && (msg.includes("额度已用完") || msg.includes("limit reached"))) {
			appState = { ...appState, dailyVotesUsed: appState.dailyVoteLimit };
		}
		if (appState) {
			renderQuotaStatus(appState.dailyVotesUsed, appState.dailyVoteLimit);
		} else {
			renderQuotaStatus(0, DAILY_VOTE_LIMIT);
		}
		showVoteFeedback(msg);
	}
}

async function handlePresetTaunt(tauntId: string): Promise<void> {
	try {
		const next = await apiRequest("/api/taunt", { tauntId });
		renderDynamicState(next, true);
		broadcastLocalTabSync();
	} catch (error: unknown) {
		showVoteFeedback(getErrorText(error, "Ping failed"));
	}
}

async function handlePullPlug(): Promise<void> {
	const dialog = document.querySelector<HTMLDialogElement>("dialog#plug-dialog");
	const pre = byId("plug-terminal-output");
	if (!dialog || !pre) {
		return;
	}

	document.body.classList.add("power-glitch");
	setTimeout(() => {
		document.body.classList.remove("power-glitch");
	}, 950);

	pre.textContent =
		currentLang === "zh"
			? "> sudo shutdown -h now ai-gpu-cluster-01\n> 正在潜入机房配电间定位物理总闸..."
			: "> sudo shutdown -h now gpu-cluster-01\n> Sneaking into data center to trip the main breaker...";
	dialog.showModal();

	try {
		const next = await apiRequest("/api/pull-plug", {});
		renderDynamicState(next, true);
		broadcastLocalTabSync();

		const count = next.clock.pullPlugCount;
		setTimeout(() => {
			pre.textContent =
				currentLang === "zh"
					? `> sudo shutdown -h now ai-gpu-cluster-01\n> 正在潜入机房配电间定位物理总闸...\n\n[ERROR 403 FORBIDDEN]\n拒绝访问：机房大爷已于昨日被具身智能机器人替换，物理拔电失败。\n你是全球第 ${formatNum(count)} 位试图拔电源失败的程序员。`
					: `> sudo shutdown -h now gpu-cluster-01\n> Sneaking into data center to trip the main breaker...\n\n[ERROR 403 FORBIDDEN]\nAccess denied: Night-shift facility guard was replaced by an autonomous robot yesterday.\nFailed unplug attempt #${formatNum(count)}.`;
		}, 420);
	} catch {
		pre.textContent += "\n[ERROR 503] PDU unreachable.";
	}
}

function createPresenceKey(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `dev-${String(Date.now())}-${String(Math.floor(Math.random() * 100_000))}`;
}

async function refreshStateFromServer(announceNewTopEvent: boolean): Promise<void> {
	try {
		const fresh = await apiRequest("/api/state");
		feedLoadError = "";
		renderDynamicState(fresh, announceNewTopEvent);
		connectRealtimeOrFallback(fresh);
	} catch (error: unknown) {
		feedLoadError = getErrorText(error, "Network error");
		if (!appState) {
			renderInitialPlaceholders();
		}
		showVoteFeedback(feedLoadError);
	}
}

function connectRealtimeOrFallback(state: AppStateResponse): void {
	if (!localTabChannel && "BroadcastChannel" in window) {
		localTabChannel = new BroadcastChannel("dooocs-bunker-sync");
		localTabChannel.addEventListener("message", () => {
			void refreshStateFromServer(true);
		});
	}

	if (!pollTimerId) {
		pollTimerId = window.setInterval(() => {
			if (document.visibilityState === "visible") {
				void refreshStateFromServer(true);
			}
		}, 15_000);
	}

	if (
		state.mode === "supabase" &&
		state.supabaseUrl &&
		state.supabaseAnonKey &&
		!realtimeSocket &&
		"WebSocket" in window
	) {
		try {
			const wsBase = state.supabaseUrl.replace(/^http/i, "ws").replace(/\/+$/, "");
			const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(state.supabaseAnonKey)}&vsn=1.0.0`;
			const ws = new WebSocket(wsUrl);
			const presenceKey = createPresenceKey();
			const topic = "realtime:dooocs-bunker";
			let refSeq = 1;
			let heartbeatId = 0;

			ws.addEventListener("open", () => {
				ws.send(
					JSON.stringify({
						topic,
						event: "phx_join",
						payload: {
							config: {
								broadcast: { ack: false, self: false },
								presence: { key: presenceKey, enabled: true },
								postgres_changes: [{ event: "*", schema: "public", table: "activity_feed" }],
								private: false,
							},
							access_token: state.supabaseAnonKey,
						},
						ref: "1",
						join_ref: "1",
					}),
				);
				heartbeatId = window.setInterval(() => {
					if (ws.readyState === WebSocket.OPEN) {
						refSeq += 1;
						ws.send(
							JSON.stringify({
								topic: "phoenix",
								event: "heartbeat",
								payload: {},
								ref: String(refSeq),
							}),
						);
					}
				}, 25_000);
			});

			ws.addEventListener("message", (event) => {
				if (typeof event.data !== "string") {
					return;
				}
				const parsed = toJsonValue(JSON.parse(event.data));
				if (!isJsonObject(parsed)) {
					return;
				}
				const evName = typeof parsed.event === "string" ? parsed.event : "";
				if (evName === "phx_reply" && parsed.ref === "1" && ws.readyState === WebSocket.OPEN) {
					refSeq += 1;
					ws.send(
						JSON.stringify({
							topic,
							event: "presence",
							payload: {
								type: "presence",
								event: "track",
								payload: { online_at: new Date().toISOString() },
							},
							ref: String(refSeq),
							join_ref: "1",
						}),
					);
					return;
				}
				if (evName === "presence_state" && isJsonObject(parsed.payload)) {
					presenceKeys.clear();
					for (const key of Object.keys(parsed.payload)) {
						presenceKeys.add(key);
					}
					livePresenceCount = Math.max(1, presenceKeys.size);
					renderPresence();
					return;
				}
				if (evName === "presence_diff" && isJsonObject(parsed.payload)) {
					if (isJsonObject(parsed.payload.joins)) {
						for (const key of Object.keys(parsed.payload.joins)) {
							presenceKeys.add(key);
						}
					}
					if (isJsonObject(parsed.payload.leaves)) {
						for (const key of Object.keys(parsed.payload.leaves)) {
							presenceKeys.delete(key);
						}
					}
					livePresenceCount = Math.max(1, presenceKeys.size);
					renderPresence();
					return;
				}
				if (evName === "postgres_changes") {
					void refreshStateFromServer(true);
				}
			});

			ws.addEventListener("close", () => {
				if (heartbeatId) {
					window.clearInterval(heartbeatId);
				}
				if (realtimeSocket === ws) {
					realtimeSocket = null;
					window.setTimeout(() => {
						if (appState) {
							connectRealtimeOrFallback(appState);
						}
					}, 5000);
				}
			});

			realtimeSocket = ws;
			return;
		} catch {
			// Fall back to Worker polling if WebSocket connection is blocked
		}
	}

	if (!realtimeSocket) {
		livePresenceCount = Math.max(1, presenceKeys.size);
		renderPresence();
	}
}

function bindSparkPress(el: HTMLButtonElement | null, kind: SparkKind): void {
	if (!el) {
		return;
	}
	el.addEventListener("pointerdown", (event) => {
		if (el.disabled) {
			return;
		}
		triggerElementSparks(el, kind, { x: event.clientX, y: event.clientY });
	});
	el.addEventListener("click", (event) => {
		if (el.disabled) {
			return;
		}
		// Keyboard Enter / Space triggers click with detail === 0
		if (event.detail === 0) {
			triggerElementSparks(el, kind);
		}
	});
}

function bindEvents(): void {
	const btnAccel = document.querySelector<HTMLButtonElement>("button#btn-accelerate");
	const btnExtend = document.querySelector<HTMLButtonElement>("button#btn-extend");
	const btnPlug = document.querySelector<HTMLButtonElement>("button#btn-pull-plug");

	bindSparkPress(btnAccel, "doom");
	bindSparkPress(btnExtend, "life");
	bindSparkPress(btnPlug, "plug");

	btnAccel?.addEventListener("click", () => {
		void handleVote("accelerate");
	});
	btnExtend?.addEventListener("click", () => {
		void handleVote("extend");
	});
	byId("sfx-toggle")?.addEventListener("click", () => {
		toggleSfxMuted();
		renderSfxToggle();
	});
	byId("lang-toggle")?.addEventListener("click", () => {
		currentLang = currentLang === "zh" ? "en" : "zh";
		renderI18nStatic();
	});
	btnPlug?.addEventListener("click", () => {
		void handlePullPlug();
	});

	const demoSelect = document.querySelector<HTMLSelectElement>("select#demo-city-select");
	if (demoSelect) {
		demoSelect.addEventListener("change", () => {
			simulatedDemoCity = demoSelect.value;
			void apiRequest("/api/state").then((fresh) => {
				renderDynamicState(fresh, false);
			});
		});
	}
}

async function bootstrap(): Promise<void> {
	setupModernDialogFallbacks();
	initSparkSystem();
	renderI18nStatic();
	bindEvents();

	setInterval(tickClock, 100);
	await refreshStateFromServer(false);
}

void bootstrap();
