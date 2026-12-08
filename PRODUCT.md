# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, weighted equally:

- **The maintainer**, administering their own Discord servers.
- **Other self-hosting Discord server admins** who find it on GitHub and already use a coding agent (Claude Code or Codex).

Both drive steward two ways, with equal weight: through an AI agent over MCP, and by hand in the built-in web dashboard. The dashboard is both where they check what the agent did (health, inventories, journal, results) and a real admin console where they run the same operations themselves.

## Product Purpose

steward is a self-hosted Discord administration bot that coding agents drive over MCP. It builds and tidies a server (categories, channels, roles, permissions, rules posts, welcome messages, self-role panels, AutoMod) through Discord's official bot API, and tells you exactly what happened. There is no model inside steward; it executes structured operations.

Success: a server that matches the admin's intent, reached through reviewable plans, with no surprises and an honest record of what took effect.

## Positioning

- **A whole server in one blueprint**: a YAML blueprint produces a dry-run plan (every create, update, reorder, deletion) that is reviewed, then applied. One plan replaces hundreds of tool calls.
- **Idempotent by stable keys**: resources are bound to Discord IDs in SQLite, not matched by name; re-applying changes nothing; unmentioned resources are left alone unless pruning is explicitly requested.
- **Plans you can trust**: a plan is bound to one server, one blueprint and the state it was computed against; apply re-reads and refuses if anything relevant changed. Hierarchy and permission problems are found before any write, with the fix spelled out.
- **Honest about failure**: Discord has no transactions, so steward never pretends to roll back. Every request is journaled; results state which steps took effect.
- The agent gets its own scoped credential and never sees the bot token.

## Operating Context

- Runs locally or on a trusted LAN/VPN in Docker; dashboard and MCP on port 8787, loopback-only by default.
- The dashboard has **no sign-in**: anyone who can reach it can do everything the bot is allowed to do. Host allowlist, same-origin and CSRF checks protect it from other websites.
- `READ_ONLY`, `ALLOW_DESTRUCTIVE` and `DISCORD_GUILD_IDS` apply to the dashboard exactly as to MCP. Servers outside the allowlist are listed but not editable.
- The **AI request inbox** queues prompts in SQLite; the admin copies an "agent handoff" into their connected AI chat, and the agent replies through MCP. steward does not run a model or wake a chat on its own.

## Capabilities and Constraints

- Dashboard views: Overview (gateway, SQLite, uptime, version, available operations), Servers, Roles & permissions, Channels, Server setup (settings, onboarding, welcome screen, widget, security actions, expressions, events, invites, webhooks, templates, integrations, AutoMod), Blueprints (export, edit, validate, plan, review, apply, verify), All operations (schema-driven forms for every allowed MCP tool, with a JSON editor), AI request inbox, Activity (operation journal and tool-call history).
- Every Discord write from the dashboard goes through a request review ("Confirm change"); deletions keep their confirmation and policy requirements.
- Safe self-roles: only an explicit allowlist; roles with moderation/admin power are refused at configuration time and on every click.
- Stack: TypeScript server; the dashboard is plain HTML/CSS/JS in `src/web` with no build step and no separate frontend service.
- Light and dark themes: follows the system by default; a top-bar toggle pins Light or Dark per browser.
- Prompt and reply text from the inbox, and names, topics and message text read from Discord, are untrusted data.

## Brand Commitments

- Name: **steward**, written lowercase.
- Logo: `docs/logo.svg`; favicon `src/web/favicon.svg`.
- Voice (from the README): precise, sober, safety-first; states trust boundaries and failure modes plainly.

## Evidence on Hand

- Dashboard screenshots in `docs/screenshots/`: `overview.png`, `roles.png`, `channels.png`, `blueprints.png`, `inbox.png`.
- Docs: `docs/BLUEPRINTS.md`, `docs/ARCHITECTURE.md`, `docs/SETUP.md`, `docs/BOTS.md`, `docs/AGENT.md`, `SECURITY.md`.
- No testimonials, user counts or third-party endorsements exist; do not invent any.

## Product Principles

1. Review before write: every change is visible as a plan or a request review before it touches Discord.
2. Tell the truth about state: what took effect, what didn't, and why, with no implied rollback.
3. Safe by default: destructive actions off, read-only respected, power-granting roles refused, trust boundaries stated where the action happens.
4. One service, two drivers: the agent and the human see the same operations, the same policies and the same results.
5. Dense, scannable inventories over decoration; the admin is completing tasks, not browsing.
