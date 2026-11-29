# Obsidian inline AI

Talk to an AI agent from inside your notes. You write a `comment` block, tag the note `#inline-ai`, and a few seconds later the agent has done the work in your vault. If it needs something from you, it leaves a `question` block that you answer with a click.

```comment
Turn the list above into a table with columns: task, owner, due date.
```

## How it works

1. A Docker container on your server syncs your vault using [`obsidian-headless`](https://obsidian.md/help/sync/headless) (Obsidian Sync).
2. The container watches the synced files. When a note contains the tag `#inline-ai` and has been quiet for 10 seconds, it runs [opencode](https://opencode.ai) on that note with the `obsidian-inline-ai` skill.
3. The agent processes your `comment` blocks and answered `question` blocks, edits the note (or other notes), removes the processed blocks and removes the `#inline-ai` tag.
4. Obsidian Sync carries the result back to your devices.

The tag is your "ready" switch. While you are still writing comments or answering questions, leave it off. Add it when you want the agent to start.

### Components

| Part | Folder | What it does |
|------|--------|--------------|
| Obsidian plugin | `plugin/` | Renders the special codeblocks nicely, lets you answer questions with a click, adds commands to insert blocks. |
| Agent container | `agent/` | Syncs the vault, watches for changes, runs opencode. |
| Skill | `skill/` | Instructions for opencode on how to process the codeblocks. It is baked into the container image. |

## Requirements

- A server (or any machine) that can run Docker with Docker Compose.
- An active **Obsidian Sync** subscription (headless sync is part of it).
- An API key for an LLM provider supported by opencode (Anthropic, OpenAI, ...), or an opencode login.
- Obsidian 1.5 or newer on your devices.

> **Do not run headless sync and the desktop Obsidian app on the same device.** Run the container on a separate server, or you will get sync conflicts. Back up your vault first.

## Installation

### Step 1: Install the Obsidian plugin

Download the latest release from the [Releases page](https://github.com/nerdbynature/obsidian-inline-ai/releases/latest). Either:

- **Zip:** download `inline-ai-vX.Y.Z.zip` and unzip it into `<your-vault>/.obsidian/plugins/` so you get `.obsidian/plugins/inline-ai/`, or
- **Individual files:** download `main.js`, `manifest.json` and `styles.css` into `<your-vault>/.obsidian/plugins/inline-ai/` (create the folder).

```
<your-vault>/.obsidian/plugins/inline-ai/
├── manifest.json
├── main.js
└── styles.css
```

The `.obsidian` folder is hidden in most file managers. On macOS press `Cmd+Shift+.` in Finder.

Then in Obsidian:

1. Open **Settings → Community plugins**.
2. If "Restricted mode" is on, turn it off.
3. Click the reload icon, find **Inline AI** and switch it on.

Prefer [BRAT](https://github.com/TfTHacker/obsidian42-brat)? Add the beta plugin `nerdbynature/obsidian-inline-ai` and it installs and updates the plugin for you.

To use the plugin on other devices (including mobile), see the [FAQ](#faq).

### Step 2: Get the agent files

You only need `docker-compose.yml`. Download it, or clone the repository:

```bash
mkdir inline-ai && cd inline-ai
curl -O https://raw.githubusercontent.com/nerdbynature/obsidian-inline-ai/main/docker-compose.yml
```

The agent image is published at `ghcr.io/nerdbynature/obsidian-inline-ai-agent` (linux/amd64 and linux/arm64) and is pulled automatically. Images are built for releases only. Tags: `latest` (the newest release), `X.Y.Z` and `X.Y`.

### Step 3: Configure the agent

Next to `docker-compose.yml`, create a file called `.env` next to `docker-compose.yml` with your provider key:

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

Open `docker-compose.yml` and set `OBSIDIAN_VAULTS` to the **exact names of your remote vaults**:

```yaml
environment:
  OBSIDIAN_VAULTS: "My Vault"                # one vault
  # OBSIDIAN_VAULTS: "Work,Personal"          # several vaults
```

You can look up the names in step 4 with `ob sync-list-remote`. See [Configuration](#configuration) for every option.

### Step 4: Log in to Obsidian Sync (one time)

The login is stored in a Docker volume, so you only do this once.

```bash
docker compose pull
docker compose run --rm agent ob login
```

Follow the prompts (account email, password, 2FA code if enabled). To list the vault names available to you:

```bash
docker compose run --rm agent ob sync-list-remote
```

If your LLM provider uses a login instead of an API key (see [Setting up opencode](#setting-up-opencode)), also run:

```bash
docker compose run --rm agent opencode auth login
```

### Step 5: Start the agent

```bash
docker compose up -d
docker compose logs -f agent
```

On first start the agent runs `ob sync-setup` for each vault and starts syncing into `/vaults/<vault name>` inside the container. The first sync of a large vault can take a while. You should see `watching /vaults/<name>` in the logs.

If a vault is end-to-end encrypted, set `VAULT_PASSWORD_<NAME>` (see [Configuration](#configuration)).

### Step 6: Try it

1. In Obsidian, create a note with some content.
2. Run the command **Inline AI: Insert comment block** (command palette) and write a request.
3. Add the tag `#inline-ai` (command: **Inline AI: Insert #inline-ai tag**).
4. Wait for the debounce time (10 seconds by default) plus sync time. The note updates, the comment block disappears and the tag is removed.

If the agent has a question, it appears as a `question` block. Click an option (or type an answer), then add `#inline-ai` again to hand the note back.

## Using the codeblocks

### `comment`: you to the agent

````
```comment
Summarize the section above in three bullets.
```
````

### `question`: the agent to you

Open question. Type your answer after `A:` (or use the answer field in the rendered block):

````
```question
What deadline should I use?

A:
```
````

Multiple choice. Click an option to write its letter after `A:`. An option with empty text (here `d)`) becomes an "own answer" field. Without an empty option, the user must pick one of the listed choices:

````
```question
Which format?

a) Table
b) Bullet list
c) Prose
d)

A:
```
````

A question with an empty `A:` is treated as unanswered and is left alone.

### The `#inline-ai` tag

Either form works:

```
#inline-ai                (inline, anywhere in the note outside code blocks)
```

```yaml
---
tags: [inline-ai]
---
```

The agent removes the tag when it is done with the note.

## Configuration

All options are environment variables of the `agent` service in `docker-compose.yml`.

| Variable | Default | Description |
|----------|---------|-------------|
| `OBSIDIAN_VAULTS` | *(required)* | Which remote Obsidian Sync vaults to sync and watch: exact vault names, comma separated. One vault: `My Vault`. Several: `Work,Personal`. List your remote vault names with `ob sync-list-remote`. Each vault is synced to `/vaults/<name>`. |
| `VAULT_PASSWORD_<NAME>` | none | End-to-end encryption password for one vault. `<NAME>` is the vault name in upper case with every non-alphanumeric character replaced by `_`: `My Vault` becomes `VAULT_PASSWORD_MY_VAULT`, `nerdbynature.nl` becomes `VAULT_PASSWORD_NERDBYNATURE_NL`. Add it under `environment:` as `VAULT_PASSWORD_MY_VAULT: ${VAULT_PASSWORD_MY_VAULT:-}` and put the value in `.env`. Only needed for end-to-end encrypted vaults. |
| `DEBOUNCE_SECONDS` | `10` | How long a note must be unchanged before the agent processes it. Increase this if you type slowly. A change made while the agent is working is always processed afterwards. |
| `OPENCODE_MODEL` | opencode default | Model in `provider/model` form, e.g. `anthropic/claude-sonnet-4-5`. |
| `OPENCODE_AGENT` | opencode default (`build`) | Name of the opencode agent that processes notes. The built-in `build` agent can use every tool, including shell commands. Set this to a custom agent to restrict it, see [Restricting the agent](#restricting-the-agent). |
| `OPENCODE_CMD` | `opencode` | The command used to run the agent. Change it only for a custom wrapper. |
| `DEVICE_NAME` | `inline-ai-agent` | Name shown in Obsidian's sync version history for changes made by the agent. |
| `VAULTS_DIR` | `/vaults` | Where vaults live inside the container. Normally leave as is. |
| Provider keys | none | Standard keys such as `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, passed to opencode. Put them in `.env`, not in `docker-compose.yml`. |

### Volumes

| Volume | Purpose |
|--------|---------|
| `vaults` → `/vaults` | The synced copy of your vaults. |
| `home` → `/root` | Your `ob login` session, opencode login and state. Delete it and you must log in again. |

### Setting up opencode

opencode is the agent that does the actual work. It needs two things: **credentials** for an LLM provider and, optionally, **configuration** (model, rules, MCP servers).

**1. Credentials.** Pick one:

- **API key (simplest):** put e.g. `ANTHROPIC_API_KEY=...` or `OPENAI_API_KEY=...` in `.env`. Compose passes it to the container.
- **Login:** run `docker compose run --rm agent opencode auth login` and follow the prompts. The credentials are stored in the `home` volume, so you do this once.

**2. Model.** Set `OPENCODE_MODEL` in `docker-compose.yml`, for example `anthropic/claude-sonnet-4-5`. Run `docker compose run --rm agent opencode models` to list the available `provider/model` names. Without it, opencode uses its own default.

**3. Custom configuration (optional).** Create a folder next to `docker-compose.yml` and mount it as opencode's global config directory:

```yaml
volumes:
  - ./opencode:/root/.config/opencode
```

Put your files in it:

```
opencode/
├── opencode.json    # model, providers, permissions, MCP servers
├── AGENTS.md        # global rules, e.g. "Always answer in Dutch", "Use ISO dates"
├── agents/          # custom agents
└── command/         # custom commands
```

A small `opencode.json` that adds an MCP server run with `uvx`, and limits what the agent may do:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "model": "anthropic/claude-sonnet-4-5",
  "permission": { "bash": "deny" },
  "mcp": {
    "fetch": { "type": "local", "command": ["uvx", "mcp-server-fetch"] }
  }
}
```

`uvx` and `npx` are available in the image. See the [opencode docs](https://opencode.ai/docs/config/) for all options.

#### Restricting the agent

By default opencode runs its `build` agent, which can use every tool (read, edit, write, search, shell commands, web access). For note processing you want less. Create a custom agent in your mounted config folder, `opencode/agents/inline-ai.md`:

```markdown
---
description: Processes inline-ai blocks in Obsidian notes
mode: primary
permission:
  read: allow
  edit: allow          # covers edit, write and patch
  glob: allow
  grep: allow
  list: allow
  skill: allow         # needed to load the obsidian-inline-ai skill
  bash: deny
  webfetch: deny
  external_directory: deny
---
You edit Markdown notes in an Obsidian vault. Follow the obsidian-inline-ai skill.
Only read and change files inside the current vault. Keep edits minimal.
```

Then select it in `docker-compose.yml`:

```yaml
OPENCODE_AGENT: inline-ai
```

**What must be allowed.** The skill only needs to read, search and edit files in the vault, and to load itself. It needs **no shell access**, so `bash: deny` is fine and nothing has to be whitelisted there. Runs are non-interactive, so a permission set to `ask` is rejected automatically (you see "permission requested … auto-rejecting" in the logs). Set every tool you care about explicitly to `allow` or `deny`. If you see that log line, the permission named in it is the one to allow.

If you later want to allow only a few specific commands, use a pattern list instead of a single value, for example `bash: { "*": "deny", "git diff *": "allow" }`.

**Concurrent edits.** The skill tells the agent to read the note once and change it with targeted edits instead of rewriting the whole file. An edit fails when the text changed in the meantime, so changes you make while the agent is working are not overwritten, and the note is processed again after the run.

Check the [opencode agent docs](https://opencode.ai/docs/agents/) for the exact option names in your opencode version. The startup log shows which agent is used (`running agent on … (agent: inline-ai)`).

**Where the skill goes.** The `obsidian-inline-ai` skill is built into the image and copied into `~/.config/opencode/skills/obsidian-inline-ai/` every time the container starts. This means it also works when you mount your own config folder, and image updates always refresh it. Do not edit that copy; it is overwritten on start.

**Why not `/vaults/.opencode`?** The agent runs inside each vault folder (`/vaults/<name>`), so project-level config would have to live in `/vaults/<name>/opencode.json` or `/vaults/<name>/.opencode/`, not in `/vaults/.opencode`. The global config mount above is easier: it is one place for all vaults, it survives re-syncs, and it can be edited on the host. If you want different settings per vault, put an `opencode.json` in that vault's folder inside the `vaults` volume.

### Sync behaviour

Sync uses the `ob sync-setup` defaults (bidirectional). To see or change the sync mode, conflict strategy, excluded folders and file types:

```bash
docker compose exec agent ob sync-config --path "/vaults/My Vault"
```

## Updating

**Agent:**

```bash
docker compose pull
docker compose up -d
```

To pin a version, change the image tag in `docker-compose.yml`, e.g. `...-agent:0.2.0`.

**Plugin:** download the new release files over the old ones and restart Obsidian (or toggle the plugin off and on). With BRAT, use "Check for updates".

## Troubleshooting

- **Nothing happens.** Check `docker compose logs -f agent`. Is the note tagged `#inline-ai` (not inside a code block)? Has the debounce time passed? Has Obsidian Sync delivered the note to the server yet?
- **"OBSIDIAN_VAULTS is empty".** Set the variable in `docker-compose.yml`.
- **Sync setup fails or asks for a password.** Run `ob login` again (step 4). For encrypted vaults set the vault password.
- **Agent runs but fails.** Check that your provider key is in `.env` and valid, or run `opencode auth login` in the container.
- **Blocks render as plain code.** The plugin is not enabled, or `main.js` is missing from the plugin folder.
- **Answer buttons do nothing.** Use Reading view or Live Preview, not Source mode.

## FAQ

### Is the plugin synced to my other devices automatically?

Only if Obsidian Sync is told to sync plugins. Go to **Settings → Sync → Vault configuration sync** and turn on the options for community plugins (the list of active plugins and the installed plugins, the exact wording may differ per Obsidian version). Plugin files in `.obsidian/plugins/` are then synced like other settings. Without it, you have to install the plugin on every device yourself.

Even when the files sync, a device may still need you to switch the plugin on once under **Settings → Community plugins**, and "Restricted mode" must be off on that device.

### How do I add the plugin on mobile (iOS / Android)?

The plugin works on mobile. The easiest way is via Obsidian Sync:

1. Install the plugin on desktop (step 1) and turn on community plugin syncing as described above.
2. Wait for the sync to finish on your phone.
3. On the phone open **Settings → Community plugins**, turn off Restricted mode, and enable **Inline AI**. If it is not in the list, restart Obsidian.

Alternatives: install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from the mobile community plugin browser and add `nerdbynature/obsidian-inline-ai`, or on Android copy the files into `.obsidian/plugins/inline-ai/` with a file manager. On iOS the `.obsidian` folder is not reachable by hand, so use Sync or BRAT.

### Do I need the plugin at all?

No. The agent only reads plain text in your notes, so the blocks work without the plugin. Without it you see them as ordinary code blocks and have to type your answers after `A:` by hand. The plugin adds nicer rendering, clickable answers and insert commands.

### Does the agent run on my own computer?

No. It runs in a container on a server and syncs through Obsidian Sync, so your notes are processed even when your devices are off. Your notes and prompts are sent to the LLM provider you configured.

### Which LLM does it use?

Whatever opencode is configured with: set `OPENCODE_MODEL` and the matching API key, or mount an opencode config folder (see [Setting up opencode](#setting-up-opencode)). Local models work if opencode can reach them.

### Why did the agent not pick up my note?

The note must contain `#inline-ai` (outside code blocks), have been unchanged for the debounce time, and have synced to the server. Check `docker compose logs -f agent`.

### Can I use it on several vaults?

Yes. List them in `OBSIDIAN_VAULTS`, e.g. `Work,Personal`. Each is synced to its own folder and watched separately.

### What happens if I edit a note while the agent is working on it?

The agent re-reads the note before writing, and your change is detected and processed after the current run finishes. Obsidian Sync merges conflicts, and version history lets you roll back.

### Can the agent break or delete my notes?

It can edit and create notes in the listed vaults, and the skill tells it to make minimal edits. Back up your vault, keep file recovery on, and use Sync version history. You can restrict what opencode may do with `permission` rules in `opencode.json` (see [Setting up opencode](#setting-up-opencode)).

### What happens if the container was down, or missed changes?

Nothing is lost. When the container starts, it scans every note in the vault and processes each one that still has `#inline-ai`. Changes that Obsidian Sync delivers after the restart are picked up as they arrive. A note is only ever handed over through its tag, so a note that was tagged while the agent was offline is simply processed on the next start.

One caveat: if opencode itself fails on a note (bad API key, provider outage), the tag stays on the note and it is not retried until the note changes or the container restarts. Check `docker compose logs agent`.

### The agent asked a question and nothing happens after I answered.

Answering does not hand the note back. Add `#inline-ai` again. This lets you answer several questions before the agent continues.

### Does it work with Obsidian Sync end-to-end encryption?

Yes. Provide the vault password with `VAULT_PASSWORD_<NAME>`. It is stored only in the container's environment and volume.

### Can I process only some blocks and not others?

Leave the `#inline-ai` tag off a note until you are ready; everything in a tagged note is processed. Unanswered `question` blocks are always skipped.

## Safety

The agent edits files in your vault and can create or change other notes. Keep Obsidian's file recovery enabled and use Sync version history to roll back. Only vaults listed in `OBSIDIAN_VAULTS` are accessible to it.

## Development

A `Makefile` wraps the common tasks (run `make help`):

| Command | What it does |
|---------|--------------|
| `make install` | Install dependencies for agent and plugin. |
| `make test` | Run all tests. |
| `make plugin` / `make agent` / `make build` | Build the plugin bundle, the agent, or both. |
| `make docker` | Build the agent image locally. |
| `make docker-run` | Build and run the agent with docker compose. |
| `make plugin-install VAULT=/path/to/vault` | Build the plugin and copy it into a vault. |
| `make bump VERSION=0.2.0` | Set the plugin version in `manifest.json` and `package.json`. |
| `make release VERSION=0.2.0` | Bump, test, commit, tag and push, which triggers the CI release. |
| `make clean` | Remove build output. |

### Releases and CI

GitHub Actions workflows in `.github/workflows/`:

| Workflow | Trigger | Result |
|----------|---------|--------|
| `ci.yml` | pull requests, pushes to `main` | Runs tests and builds the plugin. |
| `agent-image.yml` | tags `v*` (or manual run) | Builds a multi-arch image and pushes it to `ghcr.io/nerdbynature/obsidian-inline-ai-agent` as `latest`, `X.Y.Z` and `X.Y`. |
| `release.yml` | tags `v*` | Builds the plugin and creates a GitHub release with `main.js`, `manifest.json`, `styles.css` and a zip. |

To release, run `make release VERSION=0.2.0` from a clean `main` branch. It bumps the version, runs the tests, commits, tags `v0.2.0` and pushes. The release workflow fails if the tag does not match `manifest.json`. After the first image push, make the GHCR package public under the repository's **Packages** settings so others can pull it without logging in.
