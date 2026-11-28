# Debian trixie slim with Node 22 (obsidian-headless requires Node >= 22)
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g obsidian-headless opencode-ai
WORKDIR /app
COPY agent/package.json ./
RUN npm install
COPY agent/tsconfig.json ./
COPY agent/src ./src
RUN npx tsc
# opencode skill
COPY skill/SKILL.md /root/.config/opencode/skills/obsidian-inline-ai/SKILL.md
ENV VAULTS_DIR=/vaults
VOLUME ["/vaults", "/root"]
CMD ["node", "dist/index.js"]
