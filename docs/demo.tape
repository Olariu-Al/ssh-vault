# Records docs/demo.mp4 + docs/demo.gif from one live run: vhs docs/demo.tape
Output docs/demo.mp4
Output docs/demo.gif
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 20
Set TypingSpeed 25ms
Set Theme "Catppuccin Mocha"

Hide
Type "export PS1='> ' && cd /home/ola/claude-projects/1claw-contest/Alex/current/ssh-vault && set -a && . ./.env && set +a" Enter
Type `ssh-vault() { node src/cli.ts "$@"; }` Enter
Type "eval $(ssh-agent -s) >/dev/null && T=$(mktemp -d) && ssh-keygen -q -t ed25519 -N '' -C demo@ssh-vault -f $T/id_demo" Enter
Type "clear" Enter
Show

Type "# ssh-vault: your SSH private key lives in 1Claw, not in ~/.ssh" Enter
Type "# 1. store it once (type ssh_key), then delete the local file" Enter
Type "ssh-vault put demo < $T/id_demo && shred -u $T/id_demo" Enter
Wait@20s
Sleep 3s
Type "ls $T" Enter
Sleep 5s
Type "# 2. any time later: 1Claw hands the key to ssh-add over a pipe" Enter
Type "ssh-add -l" Enter
Sleep 2s
Type "ssh-vault add demo --ttl 5m" Enter
Wait@20s
Type "ssh-add -l" Enter
Sleep 5s
Type "# 3. the key is in the agent for 5 minutes. No key file anywhere:" Enter
Type "ls $T ~/.ssh" Enter
Sleep 5s

Hide
Type `node --env-file=.env -e 'import("./src/lib.ts").then(async m=>m.must(await m.client("ONECLAW_API_KEY").secrets.delete(m.vaultId(),"ssh-vault/demo"),"x"))'; kill $SSH_AGENT_PID; rm -rf $T` Enter
Sleep 5s
