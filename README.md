# ssh-vault

Keep your SSH private keys in [1Claw](https://1claw.co) and load them into `ssh-agent` on demand. The key is piped straight into `ssh-add -`: it never touches disk, argv or your shell history.

![demo](docs/demo.gif)

## How 1Claw is used

| Feature | File | Endpoint / SDK call |
|---|---|---|
| Keys stored as the `ssh_key` secret type under `ssh-vault/` | `src/cli.ts` (`put`) | `PUT /v1/vaults/:id/secrets/ssh-vault/<name>` (`secrets.set`) |
| Just-in-time read, straight into `ssh-add -` | `src/cli.ts` (`add`) | `GET /v1/vaults/:id/secrets/ssh-vault/<name>` (`secrets.get`) |
| Listing names without decrypting | `src/cli.ts` (`list`) | `GET /v1/vaults/:id/secrets?prefix=ssh-vault/` (`secrets.list`) |
| Scoped agent: read only on `ssh-vault/**`, pinned to one vault, 300 s tokens | `scripts/setup.ts` | `POST /v1/agents`, `access.grantAgent`, `agents.update` |
| Agent key kept apart from the human key (only the human can store keys) | `src/lib.ts` | `ocv_` agent key vs `1ck_` human key |

## Use

Needs Node 22.18+ and an `ssh-agent` running (`SSH_AUTH_SOCK` set).

```bash
npm install
cp .env.example .env            # fill ONECLAW_API_KEY (1ck_) and ONECLAW_VAULT_ID (a vault you own)
npm run setup                   # creates the read-only `ssh-vault` agent, writes its key to .env
npm run cli -- put github < ~/.ssh/id_ed25519   # store once, then delete the file
npm run cli -- add github --ttl 1h              # load it; it leaves the agent after 1 hour
npm run cli -- list
ssh -T git@github.com
```

`setup` never creates a vault, and removes the extra policy 1Claw adds on the `default` vault when an agent is created.

## Test

```bash
npm test          # mocked HTTP, no network
npm run smoke     # one live run against 1Claw (ONECLAW_SMOKE=1): stores, loads into a private ssh-agent, cleans up
```

Limits: a key must be stored as plain OpenSSH/PEM text (a passphrase-protected key would still ask for its passphrase). `put` leaves your own copy of the key; delete it yourself.

MIT licensed.
