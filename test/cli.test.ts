import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mockApi, capture, VAULT } from "./mock.ts";
import { run, sshAdd } from "../src/cli.ts";

const KEY = "-----BEGIN OPENSSH PRIVATE KEY-----\nfake-material\n-----END OPENSSH PRIVATE KEY-----";
const SECRET = `GET /v1/vaults/${VAULT}/secrets/ssh-vault/github`;

test("add: reads the key from 1Claw and hands it to the loader, prints no key", async () => {
  mockApi({ [SECRET]: () => [200, { value: KEY }] });
  let got = "";
  const out = capture();
  assert.equal(await run(["add", "github"], out.log, { load: async (k) => ((got = k), 0) }), 0);
  assert.equal(got, KEY);
  assert.match(out.text(), /loaded github/);
  assert.ok(!out.text().includes("fake-material"));
});

test("add: no policy -> 403 error, loader never called", async () => {
  mockApi({ [SECRET]: () => [403, { detail: "no policy" }] });
  await assert.rejects(run(["add", "github"], () => {}, { load: async () => assert.fail("loaded") }), /HTTP 403/);
});

test("add: 402 stops with a clear message", async () => {
  mockApi({ [SECRET]: () => [402, { detail: "quota" }] });
  await assert.rejects(run(["add", "github"], () => {}), /402 quota or payment/);
});

test("names and ttl are validated before any request", async () => {
  const calls = mockApi({});
  for (const bad of [["add", "../x"], ["add", "a/b"], ["add"], ["add", "ok", "--ttl", "1;rm"], ["add", "ok", "--ttl"], ["nope"]]) {
    await assert.rejects(run(bad, () => {}, { load: async () => 0 }));
  }
  assert.equal(calls.filter((c) => c.key.includes("secrets")).length, 0);
});

test("put: stores an ssh_key with the human key; refuses non-keys", async () => {
  const calls = mockApi({ [`PUT /v1/vaults/${VAULT}/secrets/ssh-vault/github`]: () => [200, { version: 1 }] });
  assert.equal(await run(["put", "github"], () => {}, { read: async () => KEY }), 0);
  assert.equal(calls[calls.length - 1].body.type, "ssh_key");
  await assert.rejects(run(["put", "github"], () => {}, { read: async () => "hello" }), /not a private key/);
});

test("list: shows names only", async () => {
  mockApi({ [`GET /v1/vaults/${VAULT}/secrets`]: () => [200, { secrets: [{ path: "ssh-vault/github", type: "ssh_key", version: 2 }] }] });
  const out = capture();
  await run(["list"], out.log);
  assert.equal(out.text(), "github  ssh_key  v2");
});

test("sshAdd pipes the key over stdin with `-` (a stub ssh-add records both)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "stub-"));
  writeFileSync(join(dir, "ssh-add"), `#!/bin/sh\necho "$@" > "${dir}/args"\ncat > "${dir}/stdin"\n`);
  chmodSync(join(dir, "ssh-add"), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${dir}:${path}`;
  try {
    assert.equal(await sshAdd(KEY, "1h"), 0);
  } finally {
    process.env.PATH = path;
  }
  assert.equal(readFileSync(join(dir, "args"), "utf8").trim(), "-t 1h -");
  assert.equal(readFileSync(join(dir, "stdin"), "utf8"), KEY + "\n");
});
