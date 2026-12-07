# Two Souls ♥

A cozy, real-time 2-player romantic pixel-art open world built with **React + Vite (HTML5 Canvas)** and **NestJS + Express + WebSocket (`ws`) + MongoDB (Mongoose)**.

---

## Architecture Overview

- **Frontend (`application/`)**: React 19 + TypeScript + Vite SPA hosting a modular 60 FPS Canvas 2D game engine (`src/game/`) and a native WebSocket client (`src/multiplayer/socket.ts`).
- **Backend (`server/`)**: NestJS application with Express REST endpoints (`/api/*`), a `ws`-backed WebSocket gateway (`GameGateway` + `TwoSoulsWsAdapter`), in-memory room & movement state (`RoomMemoryService`), and Mongoose persistence (`schemas/`).
- **Shared (`shared/`)**: Protocol event names (`WS_EVENTS`), validation rules (`ROOM_REGEX`), movement/network constants, and couple quest definitions.

### Real-time vs Persistence Separation

- **In-Memory (`RoomMemoryService`)**: Live coordinates, directions, walk/run states, poses, holding-hands state, and active socket rooms live strictly in server RAM and synchronize via WebSockets at 60 FPS client interpolation. Continuous `PLAYER_MOVE` updates are **never** written to MongoDB.
- **MongoDB (`Mongoose`)**: Persists `Player`, `Room`, `CoupleSession`, `PlayerInventory`, `QuestProgress`, and `ChatMessage` (when room `chatPersistence` is enabled).

---

## Project Structure

```text
two-souls-application/
├── application/             # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Welcome, Waiting, Success, HUD, Chat, PauseMenu, GameCanvas
│   │   ├── game/            # Canvas 2D engine, World, Sprites, Player, Effects, Camera, Sound
│   │   ├── multiplayer/     # Native WebSocket client
│   │   ├── services/        # REST API helpers
│   │   └── styles/          # Pixel-art UI styling
│   └── vite.config.ts
├── server/                  # NestJS backend
│   └── src/
│       ├── config/          # App & MongoDB config
│       ├── schemas/         # Mongoose schemas (Player, Room, CoupleSession, PlayerInventory, QuestProgress, ChatMessage)
│       ├── common/          # HTTP rate-limit middleware
│       ├── utils/           # Input sanitization & authoritative world constants
│       └── modules/         # health, players, rooms, couple-sessions, inventory, quests, chat, websocket
├── shared/                  # Shared events & constants
├── deploy/                  # Production setup & upload scripts
├── .env.example
├── package.json
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

---

## Quick Start

### Prerequisites

- **Node.js** 20+ (tested on Node 24)
- **MongoDB** 6+ running locally (`mongodb://127.0.0.1:27017/two-souls`) or an Atlas URI

### Installation

```bash
cd two-souls-application
cp .env.example .env
npm run install:all
```

### Development

Runs both the NestJS backend (port `8080`) and React Vite dev server (port `5173`):

```bash
npm run dev
```

Open `http://localhost:5173` in two browser windows (or on two devices on the same Wi-Fi), enter your names, pick **Him (Male)** and **Her (Female)**, and join the same room code!

### Production Build & Start

Builds the React bundle into `application/dist` and compiles NestJS into `server/dist`, then serves both from NestJS on port `8080`:

```bash
npm run build
npm start
```

Open `http://localhost:8080`.

---

## Controls

| Input | Action |
|---|---|
| `WASD` / `Arrow keys` | Move |
| `Shift` | Run |
| `E` | Interact (sit, enter house, pick flowers, skip stones, wish, carve initials, play piano, read poems) |
| `Space` | Hug when close, stand up if sitting, otherwise hop |
| `H` | Hold / let go of hands |
| `1`–`0` | Trigger floating emotes & animations |
| `Enter` | Open / close chat |
| `M` | Toggle large minimap |
| `P` | Take framed couple screenshot (`.png`) |
| `Esc` | Close menus / toggle pause menu |
| Mobile / Touch | Virtual joystick + Emote, Run, Action (`♥`), and Interact (`E`) buttons |

---

## WebSocket Event Protocol (`v1`)

All frames are JSON text messages: `{ "type": "<EVENT>", "room": "<roomCode>", "from"?: "male"|"female", "data": { ... } }`.  
The server always validates and stamps `"from"` from the authenticated socket's assigned role.

### Client → Server
- `JOIN_ROOM` `{ name, role: "male"|"female", clientId, version }`
- `PLAYER_MOVE` `{ x, y, dir, moving, running, pose, pl, face, tp? }`
- `PLAYER_EMOTE` `{ emote }`
- `PLAYER_ACTION` `{ action, ... }` (`hug`, `kiss`, `hands`, `dance`, `rose`, `blowkiss`, `hop`, `heart`, `pick`, `carve`, `skip`, `wish`, `piano`, `photo`)
- `CHAT_MESSAGE` `{ text, ts }`
- `TYPING_STATUS` `{ typing }`
- `GAME_STATE` `{ x, y, dir, pose, pl, hearts, picked, carved, holding }`
- `PING` `{ t }`
- `PLAYER_LEFT` `{}`

### Server → Client
- `PLAYER_JOINED` `{ self, role, name, playerId?, players?, hydration? }`
- `PLAYER_LEFT` `{ role, name }`
- `ROLE_TAKEN` `{ role, message }`
- `ROOM_FULL` `{ message }`
- `ERROR` `{ message }`
- `PONG` `{ t }`
- Relayed: `PLAYER_MOVE`, `PLAYER_EMOTE`, `PLAYER_ACTION`, `CHAT_MESSAGE`, `TYPING_STATUS`, `GAME_STATE`

---

## REST API Endpoints

- `GET /api/health` — Server, MongoDB connection status, active room & player counts
- `POST /api/rooms` — Create or fetch a room
- `GET /api/rooms/:roomCode` — Room status, live roles, world progress, and config
- `PATCH /api/rooms/:roomCode/config` — Toggle room `chatPersistence`
- `POST /api/players` / `GET /api/players/room/:roomCode` / `PATCH /api/players/:id/preferences`
- `GET /api/sessions/:roomCode` / `PATCH /api/sessions/:roomCode/preferences`
- `GET /api/inventory/:roomCode/:role`
- `GET /api/quests/:roomCode`
- `GET /api/chat/:roomCode`

---

## Tests

```bash
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
