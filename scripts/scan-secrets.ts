// Exact-value leak check: every secret in .env must not appear in committable files, git history, logs/ or dist/.
// Prints variable names and locations only, never values.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { parse } from "dotenv";

const SECRET_NAME = /(_PRIVATE_KEY|API_KEY|_SECRET|_TOKEN|PASSWORD|DATABASE_URL)$/;
const env = existsSync(".env") ? parse(readFileSync(".env")) : {};
// Search each value with and without 0x so a stripped key is still caught.
const needles: [string, string][] = [];
for (const [name, value] of Object.entries(env)) {
  // Local docker DB creds are public (docker-compose.yml); hosted URLs are not.
  if (!SECRET_NAME.test(name) || value.length < 16 || /@(localhost|127\.0\.0\.1)[:/]/.test(value)) continue;
  needles.push([name, value]);
  if (value.startsWith("0x")) needles.push([name, value.slice(2)]);
}
if (!needles.length) {
  console.log("scan-secrets: no secret values in .env, nothing to check");
  process.exit(0);
}

const hits: string[] = [];
const check = (where: string, text: string) => {
  for (const [name, value] of needles) if (text.includes(value)) hits.push(`${name} found in ${where}`);
};
const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 1 << 30 }).toString();

// Committable files: tracked plus untracked-not-ignored. .env itself is the source, so skip it.
for (const f of git("ls-files", "-co", "--exclude-standard", "-z").split("\0").filter(Boolean)) {
  if (f === ".env" || !existsSync(f) || statSync(f).isDirectory()) continue;
  check(f, readFileSync(f, "latin1"));
}

// Full history on all refs, including deleted files and commit messages.
check("git history (patches)", git("log", "--all", "-p", "--format=%H%n%B"));

// logs/ and every dist/ outside node_modules.
const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const outputDirs: string[] = existsSync("logs") ? ["logs"] : [];
const findDist = (dir: string) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === "node_modules" || e.name === ".git") continue;
    const p = join(dir, e.name);
    if (e.name === "dist") outputDirs.push(p);
    else findDist(p);
  }
};
findDist(".");
for (const d of outputDirs) for (const f of walk(d)) check(f, readFileSync(f, "latin1"));

if (hits.length) {
  console.error(`scan-secrets: LEAK DETECTED (${hits.length})`);
  for (const h of [...new Set(hits)]) console.error(`  ${h}`);
  process.exit(1);
}
console.log(`scan-secrets: OK (${new Set(needles.map((n) => n[0])).size} secrets checked; files, history, ${outputDirs.length} output dirs)`);
