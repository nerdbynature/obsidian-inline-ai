.DEFAULT_GOAL := help
SHELL := /bin/bash

.PHONY: help install test build plugin agent docker docker-run plugin-install bump tag release clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

install: ## Install npm dependencies (agent + plugin)
	cd agent && npm ci
	cd plugin && npm ci

test: ## Run all tests
	cd agent && npm test
	cd plugin && npm test

build: plugin agent ## Build plugin bundle and agent

plugin: ## Build plugin (plugin/main.js)
	cd plugin && npm run build

agent: ## Compile the agent
	cd agent && npm run build

docker: ## Build the agent image locally (inline-ai-agent)
	docker build -f agent/Dockerfile -t inline-ai-agent .

docker-run: ## Build and run the agent with docker compose (needs .env)
	docker compose up --build

plugin-install: plugin ## Copy plugin into a vault: make plugin-install VAULT=/path/to/vault
	@test -n "$(VAULT)" || { echo "usage: make plugin-install VAULT=/path/to/vault"; exit 1; }
	mkdir -p "$(VAULT)/.obsidian/plugins/inline-ai"
	cp plugin/main.js plugin/manifest.json plugin/styles.css "$(VAULT)/.obsidian/plugins/inline-ai/"

bump: ## Set plugin version in manifest + package.json: make bump VERSION=0.2.0
	@[[ "$(VERSION)" =~ ^[0-9]+\.[0-9]+\.[0-9]+$$ ]] || { echo "usage: make bump VERSION=X.Y.Z"; exit 1; }
	cd plugin && npm version $(VERSION) --no-git-tag-version --allow-same-version >/dev/null
	node -e 'const f="plugin/manifest.json",fs=require("fs"),m=JSON.parse(fs.readFileSync(f));m.version="$(VERSION)";fs.writeFileSync(f,JSON.stringify(m,null,2)+"\n")'
	@echo "Bumped to $(VERSION) (files only: nothing committed or tagged). Next: commit, then 'make tag', or use 'make release'."

tag: ## Tag HEAD with the version in plugin/manifest.json and push main + tag (triggers CI release)
	@test -z "$$(git status --porcelain)" || { echo "Working tree not clean; commit the version bump first"; exit 1; }
	@V=$$(node -p 'require("./plugin/manifest.json").version'); \
	if git rev-parse -q --verify "refs/tags/v$$V" >/dev/null; then echo "Tag v$$V already exists"; exit 1; fi; \
	git push origin main && git tag "v$$V" && git push origin "v$$V" && echo "Pushed tag v$$V"

release: ## Bump, test, commit, tag and push (triggers CI release): make release VERSION=0.2.0
	@test -z "$$(git status --porcelain)" || { echo "Working tree not clean; commit or stash first"; exit 1; }
	@test "$$(git branch --show-current)" = "main" || { echo "Not on main"; exit 1; }
	$(MAKE) bump VERSION=$(VERSION)
	$(MAKE) test plugin
	git add plugin/manifest.json plugin/package.json plugin/package-lock.json
	git commit -m "Release $(VERSION)"
	git tag v$(VERSION)
	git push origin main
	git push origin v$(VERSION)

clean: ## Remove build output (agent/dist, plugin/dist, plugin/main.js)
	rm -rf agent/dist plugin/dist
	rm -f plugin/main.js
