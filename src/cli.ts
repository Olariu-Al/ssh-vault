#!/usr/bin/env node
// ssh-vault add <name> [--ttl 1h]   read the key from 1Claw, pipe it into `ssh-add -` (no file)
// ssh-vault put <name> < keyfile     store a private key (human key), then delete your copy
// ssh-vault list                     names only, nothing is decrypted
import { spawn } from "node:child_process";
import { client, main, must, vaultId } from "./lib.ts";

export const PREFIX = "ssh-vault/";
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/; // goes into a URL path: no slashes, no ..
const TTL = /^\d+[smhdw]?$/; // ssh-add -t syntax, so the key expires in the agent too
const USAGE = "usage: ssh-vault add <name> [--ttl 1h] | put <name> (key on stdin) | list";

export type Loader = (key: string, ttl?: string) => Promise<number>;

/** Feeds the key to `ssh-add -` over a pipe. The key is never written to disk or argv. */
export const sshAdd: Loader = (key, ttl) =>
  new Promise((resolve, reject) => {
    const p = spawn("ssh-add", [...(ttl ? ["-t", ttl] : []), "-"], { stdio: ["pipe", "inherit", "inherit"] });
    p.on("error", reject);
    p.on("close", (code) => resolve(code ?? 1));
    p.stdin.on("error", () => {}); // ssh-add may exit before reading everything
    p.stdin.end(key.endsWith("\n") ? key : key + "\n");
  });

async function stdin(): Promise<string> {
  let s = "";
  for await (const c of process.stdin) s += c;
  return s;
}

function pathOf(name: string | undefined): string {
  if (!name || !NAME.test(name)) throw new Error(`bad key name. ${USAGE}`);
  return PREFIX + name;
}

export async function run(
  args: string[],
  log: (s: string) => void = console.log,
  io: { load?: Loader; read?: () => Promise<string> } = {},
): Promise<number> {
  const [cmd, name, ...rest] = args;
  if (cmd === "list") {
    const rows = must(await client("ONECLAW_AGENT_API_KEY").secrets.list(vaultId(), PREFIX), "list").secrets;
    rows.forEach((s) => log(`${s.path.slice(PREFIX.length)}  ${s.type}  v${s.version}`));
    if (!rows.length) log("no keys stored yet: ssh-vault put <name> < keyfile");
    return 0;
  }
  if (cmd === "add") {
    const path = pathOf(name);
    const ttl = rest[0] === "--ttl" ? rest[1] : undefined;
    if (rest.length && (!ttl || rest.length > 2 || !TTL.test(ttl))) throw new Error(USAGE);
    const { value } = must(await client("ONECLAW_AGENT_API_KEY").secrets.get(vaultId(), path), `read ${path}`);
    const code = await (io.load ?? sshAdd)(value, ttl);
    if (code === 0) log(`loaded ${name} into ssh-agent (from 1Claw, no file written)`);
    return code;
  }
  if (cmd === "put") {
    const path = pathOf(name);
    const key = await (io.read ?? stdin)();
    // trust boundary: refuse to store anything that is not a private key
    if (!/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(key)) throw new Error("stdin is not a private key");
    must(await client("ONECLAW_API_KEY").secrets.set(vaultId(), path, key, { type: "ssh_key" }), `store ${path}`);
    log(`stored ${path} (ssh_key). Now delete your local copy.`);
    return 0;
  }
  throw new Error(USAGE);
}

main(import.meta.url, (a) => run(a));
