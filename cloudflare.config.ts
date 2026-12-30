import { bindings, defineConfig } from "cf/config";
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
			SUPABASE_URL: bindings.text(
				mode === "test" ? "" : "https://tazgzkcramixsuviumca.supabase.co",
			),
			SUPABASE_ANON_KEY: bindings.text(
				mode === "test"
					? ""
					: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhemd6a2NyYW1peHN1dml1bWNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzNTkxOTQsImV4cCI6MjExMzkzNTE5NH0.nn5RUoyVmBeJcKxEj-fJCZLsQJgb5Uf4gOdbSDSry7A",
			),
			SUPABASE_SERVICE_ROLE_KEY: bindings.text(""),
		},
	},
}));
