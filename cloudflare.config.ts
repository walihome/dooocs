import { bindings, defineConfig } from "cf/config";
import { HANGZHOU_SUPABASE_ANON_KEY, HANGZHOU_SUPABASE_URL } from "./shared/catalog.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
	worker: {
		name: "dooocs-doomsday",
		compatibilityDate: "2026-12-27",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		workersDev: true,
		domains: ["dooocs.com", "www.dooocs.com"],
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"],
		},
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			ASSETS: bindings.assets(),
			SUPABASE_URL: bindings.text(mode === "test" ? "" : HANGZHOU_SUPABASE_URL),
			SUPABASE_ANON_KEY: bindings.text(mode === "test" ? "" : HANGZHOU_SUPABASE_ANON_KEY),
			SUPABASE_SERVICE_ROLE_KEY: bindings.text(""),
		},
	},
}));
