import { CITY_NAME_MAP, normalizeCityLabel } from "../shared/catalog.ts";

export { normalizeCityLabel };

export interface ResolvedGeo {
	cityZh: string;
	cityEn: string;
	region: string;
	country: string;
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
