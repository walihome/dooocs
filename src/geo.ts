const CITY_NAME_MAP: Readonly<Record<string, { zh: string; en: string }>> = {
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
	"hong kong": { zh: "香港", en: "Hong Kong" },
	香港: { zh: "香港", en: "Hong Kong" },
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
	seattle: { zh: "西雅图", en: "Seattle" },
	西雅图: { zh: "西雅图", en: "Seattle" },
	"new york": { zh: "纽约", en: "New York" },
	纽约: { zh: "纽约", en: "New York" },
	london: { zh: "伦敦", en: "London" },
	伦敦: { zh: "伦敦", en: "London" },
};

export interface ResolvedGeo {
	cityZh: string;
	cityEn: string;
	region: string;
	country: string;
}

export function normalizeCityLabel(rawCity: string): { zh: string; en: string } {
	const trimmed = rawCity.trim();
	if (!trimmed) {
		return { zh: "杭州", en: "Hangzhou" };
	}
	const found = CITY_NAME_MAP[trimmed.toLowerCase()];
	if (found) {
		return found;
	}
	// Sanitize unknown city names from Cloudflare edge metadata
	const safe = trimmed
		.replaceAll(/[^\p{L}\p{N}\s'-]/gu, "")
		.slice(0, 24)
		.trim();
	if (!safe) {
		return { zh: "赛博防空洞", en: "Cyber Bunker" };
	}
	return { zh: safe, en: safe };
}

export function resolveRequestGeo(request: Request): ResolvedGeo {
	const cf = request.cf;
	const cfCity = typeof cf?.city === "string" ? cf.city : "";
	const cfRegion = typeof cf?.region === "string" ? cf.region : "";
	const cfCountry = typeof cf?.country === "string" ? cf.country : "CN";

	if (cfCity) {
		const mapped = normalizeCityLabel(cfCity);
		return {
			cityZh: mapped.zh,
			cityEn: mapped.en,
			region: cfRegion,
			country: cfCountry,
		};
	}

	// Local dev fallback: allow whitelisted simulated city header on localhost/tests
	const url = new URL(request.url);
	if (
		url.hostname === "localhost" ||
		url.hostname === "127.0.0.1" ||
		url.hostname === "example.com"
	) {
		const demoHeader = request.headers.get("X-Demo-City");
		if (demoHeader) {
			const mapped = normalizeCityLabel(demoHeader);
			if (CITY_NAME_MAP[demoHeader.trim().toLowerCase()]) {
				return {
					cityZh: mapped.zh,
					cityEn: mapped.en,
					region: cfRegion,
					country: cfCountry,
				};
			}
		}
	}

	return {
		cityZh: "杭州",
		cityEn: "Hangzhou",
		region: "ZJ",
		country: "CN",
	};
}
