# Contributing to Two Souls

Thank you for your interest in contributing to **Two Souls**! This project is designed to be lightweight, romantic, modular, and welcoming to contributors.

## Project Layout

- `two-souls-application/application/` — React + Vite frontend (Canvas 2D renderer, audio engine, HUD, multiplayer socket client)
- `two-souls-application/server/` — NestJS backend (Express REST endpoints, `ws` WebSocket gateway, Mongoose MongoDB persistence, rate limiting)
- `two-souls-application/shared/` — Shared WebSocket event names, constants, and validation patterns

## Development Workflow

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies from `two-souls-application/`:
   ```bash
   npm run install:all
   ```
3. Copy `.env.example` to `.env` (and configure `MONGODB_URI` if needed).
4. Start both the NestJS server and React dev server:
   ```bash
   npm run dev
   ```
5. Run type checks, builds, and unit tests before opening a pull request:
   ```bash
   npm run build
   npm test
   ```

## Guidelines

- Keep real-time movement strictly in server memory (`RoomMemoryService`) and WebSocket frames—never write continuous movement updates to MongoDB.
- Preserve server authority for room validation, role assignment (`male` / `female`), sender stamping (`from`), and proximity/action checks.
- Sanitize and validate all user-submitted strings on both client and server.
- Add or update unit/e2e tests when modifying protocol behavior, validation, or game mechanics.

## Pull Requests

Describe what changed, how you tested it (including two-client multiplayer checks when applicable), and any new environment variables or schema updates.
