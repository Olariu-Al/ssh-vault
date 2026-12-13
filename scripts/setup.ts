// Human-run, one time: creates the `ssh-vault` agent with ONE policy (read on ssh-vault/**) and writes its key to .env.
// Needs ONECLAW_API_KEY (1ck_) and an existing ONECLAW_VAULT_ID; it never creates a vault.
import { appendFileSync } from "node:fs";
import { client, must, vaultId } from "../src/lib.ts";
import { PREFIX } from "../src/cli.ts";

const NAME = "ssh-vault";
const human = client("ONECLAW_API_KEY");
const vault = vaultId();

if (must(await human.agents.list(), "list agents").agents.some((a) => a.name === NAME)) {
  throw new Error(`agent ${NAME} already exists: delete it in the dashboard (its key is only shown once) and re-run`);
}
const created = must(await human.agents.create({
  name: NAME, description: "ssh-vault: reads SSH keys under ssh-vault/ and nothing else",
  vault_ids: [vault], token_ttl_seconds: 300, intents_api_enabled: false,
}), "create agent");
const id = created.agent.id;
appendFileSync(".env", `\nONECLAW_AGENT_API_KEY=${created.api_key}\n`); // never printed
must(await human.access.grantAgent(vault, id, ["read"], { secretPathPattern: `${PREFIX}**` }), "grant read");

// Gotcha: create also binds the agent to the `default` vault with a broad policy. Remove it and re-pin.
for (const v of must(await human.vault.list(), "list vaults").vaults) {
  if (v.id === vault) continue;
  for (const p of must(await human.access.listGrants(v.id), "list grants").policies.filter((p) => p.principal_id === id)) {
    must(await human.access.revoke(v.id, p.id), `revoke ${p.secret_path_pattern} on ${v.name}`);
    console.log(`removed stray policy ${p.secret_path_pattern} on vault ${v.name}`);
  }
}
must(await human.agents.update(id, { vault_ids: [vault] }), "pin vault");
console.log(`agent ${NAME} ready: read-only on ${PREFIX}** in one vault. Key saved to .env.`);
