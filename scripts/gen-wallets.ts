// Generates fresh Base Sepolia testnet wallets. Private keys go only to .env; stdout shows addresses only.
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const ROLES = ["BUYER", "SELLER_DATA", "SELLER_INFERENCE", "SELLER_SCRAPING", "SELLER_ADVERSARIAL", "FACILITATOR"];
const ENV = ".env";

const existing = existsSync(ENV) ? readFileSync(ENV, "utf8") : "";
const lines = existing ? existing.replace(/\n?$/, "\n").split("\n").slice(0, -1) : [];
const has = (k: string) => lines.some((l) => l.startsWith(`${k}=`) && l.length > k.length + 1);

for (const role of ROLES) {
  const keyName = `${role}_PRIVATE_KEY`;
  if (has(keyName)) {
    // Never overwrite: a funded key would be lost.
    const line = lines.find((l) => l.startsWith(`${keyName}=`))!;
    const addr = privateKeyToAccount(line.slice(keyName.length + 1) as `0x${string}`).address;
    console.log(`${role.padEnd(20)} ${addr} (kept existing)`);
    continue;
  }
  const pk = generatePrivateKey();
  const addr = privateKeyToAccount(pk).address;
  for (const [k, v] of [[keyName, pk], [`${role}_ADDRESS`, addr]]) {
    const i = lines.findIndex((l) => l.startsWith(`${k}=`));
    if (i >= 0) lines[i] = `${k}=${v}`;
    else lines.push(`${k}=${v}`);
  }
  console.log(`${role.padEnd(20)} ${addr} (new)`);
}

writeFileSync(ENV, lines.join("\n") + "\n", { mode: 0o600 });
chmodSync(ENV, 0o600);
console.log(`\nKeys written to ${ENV} (mode 600). Never commit or print it.`);
