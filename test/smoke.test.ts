// The one live test (ONECLAW_SMOKE=1, real keys in .env). About 6 API calls, no signatures.
// Stores a throwaway ed25519 key, loads it into a private ssh-agent, then deletes it again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../src/cli.ts";
import { client, must, vaultId } from "../src/lib.ts";

test("live: put -> add into ssh-agent -> list", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "sv-"));
  const sock = join(dir, "agent.sock");
  const agent = spawn("ssh-agent", ["-D", "-a", sock], { stdio: "ignore" });
  try {
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "ssh-vault-smoke", "-f", join(dir, "k")]);
    const pub = readFileSync(join(dir, "k.pub"), "utf8");
    await run(["put", "smoke"], () => {}, { read: async () => readFileSync(join(dir, "k"), "utf8") });
    rmSync(join(dir, "k")); // the key now lives only in 1Claw
    process.env.SSH_AUTH_SOCK = sock;
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await run(["add", "smoke", "--ttl", "5m"], () => {}), 0);
    assert.ok(execFileSync("ssh-add", ["-L"], { env: process.env }).toString().includes(pub.split(" ")[1]));
    const out: string[] = [];
    await run(["list"], (s) => out.push(s));
    assert.ok(out.some((l) => l.startsWith("smoke  ssh_key")));
  } finally {
    agent.kill();
    rmSync(dir, { recursive: true, force: true });
    must(await client("ONECLAW_API_KEY").secrets.delete(vaultId(), "ssh-vault/smoke"), "cleanup");
  }
});
