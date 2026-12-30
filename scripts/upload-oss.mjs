import { createHmac } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { extname, join, posix, relative, sep } from "node:path";

const accessKeyId = (process.env.ACCESS_KEY_ID ?? "").trim();
const accessKeySecret = (process.env.ACCESS_KEY_SECRET ?? "").trim();
const bucket = (process.env.OSS_BUCKET ?? "dooocs").trim();
const endpoint = (process.env.OSS_ENDPOINT ?? "oss-cn-hangzhou.aliyuncs.com").trim();
const distDir = (process.env.DIST_DIR ?? "dist").trim();

if (!accessKeyId || !accessKeySecret) {
	console.error("Missing ACCESS_KEY_ID or ACCESS_KEY_SECRET environment variables.");
	process.exit(1);
}

const MIME_MAP = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".txt": "text/plain; charset=utf-8",
	".xml": "application/xml; charset=utf-8",
	".woff2": "font/woff2",
};

function getContentType(filePath) {
	const ext = extname(filePath).toLowerCase();
	return MIME_MAP[ext] ?? "application/octet-stream";
}

function getCacheControl(objectKey) {
	if (objectKey.endsWith(".html")) {
		return "no-cache";
	}
	if (objectKey.startsWith("assets/")) {
		return "public, max-age=31536000, immutable";
	}
	return "public, max-age=86400";
}

function signOssRequest(method, contentType, date, canonicalResource) {
	const stringToSign = `${method}\n\n${contentType}\n${date}\n${canonicalResource}`;
	const signature = createHmac("sha1", accessKeySecret)
		.update(stringToSign, "utf8")
		.digest("base64");
	return `OSS ${accessKeyId}:${signature}`;
}

async function walkFiles(dir) {
	const entries = await readdir(dir, { withFileTypes: true });
	const files = [];
	for (const entry of entries) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...(await walkFiles(fullPath)));
		} else if (entry.isFile()) {
			files.push(fullPath);
		}
	}
	return files;
}

async function configureStaticWebsite() {
	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		"<WebsiteConfiguration>",
		"  <IndexDocument><Suffix>index.html</Suffix></IndexDocument>",
		"  <ErrorDocument><Key>404.html</Key><HttpStatus>200</HttpStatus></ErrorDocument>",
		"</WebsiteConfiguration>",
	].join("\n");

	const contentType = "application/xml; charset=utf-8";
	const date = new Date().toUTCString();
	const canonicalResource = `/${bucket}/?website`;
	const authorization = signOssRequest("PUT", contentType, date, canonicalResource);

	const res = await fetch(`https://${bucket}.${endpoint}/?website`, {
		method: "PUT",
		headers: {
			Date: date,
			"Content-Type": contentType,
			Authorization: authorization,
		},
		body: xml,
	});

	if (res.ok) {
		console.log(`Configured OSS static website index.html / 404.html on bucket "${bucket}".`);
	} else {
		const text = await res.text();
		console.warn(`Skipped OSS website config (${res.status}): ${text.slice(0, 180)}`);
	}
}

async function uploadFile(fullPath) {
	const rel = relative(distDir, fullPath).split(sep).join(posix.sep);
	const body = await readFile(fullPath);
	const contentType = getContentType(rel);
	const cacheControl = getCacheControl(rel);
	const date = new Date().toUTCString();
	const canonicalResource = `/${bucket}/${rel}`;
	const authorization = signOssRequest("PUT", contentType, date, canonicalResource);
	const encodedKey = rel.split("/").map(encodeURIComponent).join("/");

	const res = await fetch(`https://${bucket}.${endpoint}/${encodedKey}`, {
		method: "PUT",
		headers: {
			Date: date,
			"Content-Type": contentType,
			"Cache-Control": cacheControl,
			Authorization: authorization,
		},
		body,
	});

	if (!res.ok) {
		const errText = await res.text();
		throw new Error(`Failed to upload ${rel} (${res.status}): ${errText}`);
	}
	console.log(`Uploaded: ${rel} (${body.byteLength} bytes, ${cacheControl})`);
}

const allFiles = await walkFiles(distDir);
if (allFiles.length === 0) {
	console.error(`No build files found in "${distDir}". Run "npm run build:oss" first.`);
	process.exit(1);
}

// Upload assets first, then HTML entrypoints last for atomic rollout
const sortedFiles = allFiles.sort((a, b) => {
	const aHtml = a.endsWith(".html") ? 1 : 0;
	const bHtml = b.endsWith(".html") ? 1 : 0;
	return aHtml - bHtml;
});

for (const file of sortedFiles) {
	await uploadFile(file);
}

await configureStaticWebsite();
console.log(`Successfully deployed ${sortedFiles.length} files to oss://${bucket} (${endpoint}).`);
