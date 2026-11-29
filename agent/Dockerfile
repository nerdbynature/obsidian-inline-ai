# Debian trixie slim with Node 22 (obsidian-headless requires Node >= 22)
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g obsidian-headless opencode-ai
# uv/uvx so opencode MCP servers and tools written in Python can be run with `uvx`
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /uvx /usr/local/bin/
WORKDIR /app
COPY agent/package.json ./
RUN npm install
COPY agent/tsconfig.json ./
COPY agent/src ./src
RUN npx tsc
# The skill lives outside /root (a volume) and is copied into opencode's config dir on every start,
# so image updates always refresh it.
COPY skill/SKILL.md /opt/inline-ai/skill/SKILL.md
ENV VAULTS_DIR=/vaults
VOLUME ["/vaults", "/root"]
CMD ["node", "dist/index.js"]
