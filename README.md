# Obsidian inline AI

## What it does
You can communicate and instruct your agent directly from within Obsidian

## How it works
special codeblocks in your document are used to communicate between agent and user.  
An agent syncs your vault to a docker container. Changed to any document are watched. If a document contains the tag #inline-ai the document and its special codeblocks are processed by your agent.

## Requirements 
- A server to run the docker container
- Obsidian Sync

### Components
- Obsidian inline AI plugin: renders the special codeblocks nicely in Obsidian.
- Obsidan inline AI agent: A docker container that syncs vaults and processes special code blocks in your documents.  
- A skill is available for opencode to process your documents correctly

### codeblocks / plugin

The plugin needs to be installed for your vault.

```comment
This is a comment by the user. A prompt for the agent to pick up and process
```

```question
This is an open question from the agent to you. You can type the answer After the:

A:
```

```question
This is an open question from the agent to you. You can type the answer After the:

A:
```

```question
This is an multi choice question from the agent to you. You can type the answer After the:

a) Answer A
b) Answer B
c) Answer C
d) (empty means own answer)

A:
```

### agent
The agent uses `obsidian-headless` to sync vault to the container in the /vaults directory.
The files are watched for changes. If a document changes and contains the tag #inline-ai in either frontmatter or inline; the special codeblocks are processed as defined by the obsidian-inline-ai skill.

- base image: debian trixie slim.
- obsidian-headless: https://obsidian.md/help/sync/headless
- vaults can be defined via an environment variable



### skill
The skill instructs your agent on how to use and process the special codeblocks.

## Setup
1. **Plugin**: `cd plugin && npm i && npm run build`, copy `manifest.json`, `main.js`, `styles.css` to `<vault>/.obsidian/plugins/inline-ai/`.
2. **Agent**: one-time login (state persists in the `home` volume):
   `docker compose run --rm agent ob login`, then `docker compose up -d`.
   Env: `OBSIDIAN_VAULTS` (CSV or JSON, optional per-vault E2E password), `DEBOUNCE_SECONDS` (default 10), `OPENCODE_MODEL`, provider API keys; mount an `opencode.json` for custom config.
3. Tag a note `#inline-ai`. After 10s of quiet the agent processes it, removes processed blocks and the tag. Re-add the tag after answering its questions.
