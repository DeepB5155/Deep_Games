# Deep Games (Ludo · Isto · Snakes & Ladders + Live Video)

Multiplayer **Ludo**, **Isto (4 Cowries)**, and **Snakes & Ladders** web app for mobile and desktop browsers, powered by **Node.js + Express + Socket.IO** and **Stream Video** for live camera/audio calls.

---

## Games & Features

- **Ludo (`15×15`)**: 2P/4P modes, `classic` (4 tokens) and `quick` (2 tokens, 1 pre-deployed), 8 safe squares (`4` starts + `4` stars), capture/home bonus rolls, and 3-sixes forfeit in random mode.
- **Isto (`5×5`)**:
  - **4 Cowrie Shells (`Kodi`)** throwing `1, 2, 3, 4` (`1–4` mouths up) or `8` (`0` mouths up).
  - Tokens start on crossed (`×`) outer safe houses, move counter-clockwise around the outer 16 cells, and turn clockwise into the 8-cell inner ring to reach Center Star (`★`).
  - **Capture-to-Unlock**: Must cut at least `1` opponent token (`Cut 1` → `Open`) before entering the inner ring (with anti-deadlock auto-unlock if opponents leave the outer ring).
  - **Multi-Throw Bank (`4 → 8 → 2`)**: Bonus throws (`4`, `8`, capture, or Center Home) let you throw again and click small number chips on your player card to choose which rolled value to move first.
  - **Rules Popup**: Click **See Isto Rules** below the board during any Isto match.
- **Snakes & Ladders (`10×10`)**:
  - Boustrophedon zig-zag grid (`1` bottom-left to `100 ★` top-left), 1 token per player starting at Square `1`.
  - **7 Ladders** (climb gives a bonus roll) and **11 Snakes** (`27→5`, `40→3`, `43→18`, `54→31`, `66→45`, `76→58`, `84→65`, `89→53`, `94→72`, `97→78`, `99→41`).
  - Exact throw required to land on `100` to win.
- **Live Video, Social & Bots**:
  - Live camera/mic call per room via **Stream Video** (front/back camera flip, call-audio mute, mic/cam toggles, mock fallback when keys are omitted).
  - Compact player HUD cards with active-turn roller (`Dice` / `CowrieShells`), live square progress (`Sq X`), chat drawer with speech bubbles, and targeted avatar throwables/reactions.
  - AI Bots (`easy` / `medium` / `hard`), AFK bot takeover after 3 missed turns + **Take Control Back**, and offline Pass & Play / Play vs AI.

---

## Project Modules & Key Functions

### 1. `shared/` (`@ludo/shared` — Shared Game Rules, Coordinates & Types)
- **`shared/src/types.ts`**: Defines TypeScript types & Socket.IO contracts (`GameType`, `GameState`, `PlayerState`, `TokenState`, `MoveResultPayload`, `DiceRollPayload`, `ClientToServerEvents`, `ServerToClientEvents`).
- **`shared/src/board.ts`**: 15×15 Ludo grid data and coordinate helpers (`OUTER_TRACK`, `HOME_COLUMNS`, `YARD_SPOTS`, `SAFE_TRACK_INDICES`, `getGlobalTrackIndex`, `getTokenCoord`, `COLOR_PALETTE`).
- **`shared/src/istoBoard.ts`**: 5×5 Isto grid geometry & unified helpers:
  - `ISTO_OUTER_TRACK` (16 counter-clockwise cells), `ISTO_INNER_TRACK` (8 clockwise cells), `ISTO_SAFE_OUTER_INDICES`, `getIstoOuterIndex`, `getIstoInnerIndex`, `getIstoTokenCoord`.
  - `getFinishProgress(gameType)` (`56` Ludo, `24` Isto, `100` Snakes) and `getTokenCoordForGame(...)` (used by board animations and capture bursts across all 3 games).
- **`shared/src/snakesBoard.ts`**: 10×10 Snakes & Ladders grid data (`SNAKES_LADDERS`, `SNAKES_SERPENTS`, `SNAKES_LADDER_MAP`, `SNAKES_SERPENT_MAP`, `getSnakesCoord`).
- **`shared/src/engine.ts`**: Authoritative pure game engine shared between backend & offline mode:
  - `createInitialTokens` & `createInitialGameState` & `startGame`: Sets starting positions (`-1` for Ludo, `0` on `×` for Isto, `1` for Snakes) and initial turn state.
  - `createDiceShoe` / `drawFromDiceShoe` (`1..6`) & `createIstoShoe` / `drawFromIstoShoe` (`1,2,3,4,8` binomial shoe) & `rollRandomCowries`: Fair balanced dice/cowrie generation preventing 3-streak infinite loops.
  - `getValidTokenIds`, `selectIstoRoll`, `refreshIstoUnlocks`: Computes legal token moves, switches banked throw chips in Isto, and prevents outer-ring capture deadlocks.
  - `applyDiceRoll` & `applyTokenMove` & `advanceTurnOnTimeout`: Applies throws, step paths (`pathProgresses`), captures, ladder climbs, snake slides, bonus rolls, turn timeouts/bot takeover, and winner rankings.
  - `chooseBestBotToken` & `chooseBestBotMove`: Difficulty-aware Bot AI (`easy`, `medium`, `hard`) that also selects optimal throw order across banked Isto rolls.

### 2. `server/` (`@ludo/server` — Authoritative Node.js + Socket.IO Server)
- **`server/src/index.ts`**: Boots Express + HTTP + Socket.IO, applies security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), strict CORS, JSON body cap (`16kb`), `GET /api/health`, and rate-limited `POST /api/stream-token`.
- **`server/src/security.ts`**: Production security helpers:
  - `parseAllowedOrigins` & `createCorsOriginHandler`: Enforces explicit `CLIENT_ORIGIN` allowlist in production (blocks `*`) and allows local dev origins when `NODE_ENV !== 'production'`.
  - `createRateLimiter`: Sliding/fixed-window per-IP rate limiter (`25` token requests/minute) protecting `/api/stream-token`.
- **`server/src/streamToken.ts`**:
  - `createStreamTokenForUser`: Mints 4-hour signed Stream Video JWT user tokens server-side using `STREAM_API_KEY` & `STREAM_API_SECRET` (or returns `mock` fallback if unset).
  - `endStreamCall`: Ends Stream room calls automatically after empty-room grace (`90s`) or post-match (`2m`) to save participant minutes.
- **`server/src/ludoEngine.ts`**: Re-exports shared engine functions and adds cryptographically fair `rollFairDice()` (`1–6`) and `rollFairCowries()` (`1,2,3,4,8` via `crypto.randomInt`).
- **`server/src/roomManager.ts`**: `RoomManager` manages live multiplayer rooms (`MAX_ACTIVE_ROOMS = 250`), `sessionId` validation & reconnect, `create_room`, `join_room`, host `update_settings`, `add_bot`/`remove_bot`, `start_game`, `play_again`, `roll_dice`, `select_roll`, `move_token`, `send_chat`, `send_reaction`, `reclaim_control`, turn timers, and scaled bot move delays.

### 3. `client/` (`@ludo/client` — React + Vite + Tailwind CSS Frontend)
- **`client/src/App.tsx`**: Home game selector (**Ludo · Isto · Snakes**), Create/Join room forms, Waiting Lobby with host settings, in-game board switcher, and keyboard shortcuts (`Space`/`Enter` roll, `1–4` move).
- **`client/src/lib/config.ts`**: `getServerBaseUrl()` normalizes `VITE_SERVER_URL` (strips trailing slashes for Render backend requests).
- **`client/src/lib/stream.ts`**: `fetchStreamToken()` & `connectStreamCall()` join Stream Video calls with balanced `640×480` front-camera settings.
- **`client/src/hooks/useSocket.ts`**: `useLudoSocket()` manages Socket.IO connection, step-by-step hop animations (`145ms`/step with clean timer cancellation), ladder/snake/capture effects, chat speech bubbles, and optimistic `selectRoll`.
- **`client/src/hooks/useLocalLudo.ts`**: `useLocalLudo()` powers offline Pass & Play and Play vs AI locally using the exact same shared engine.
- **`client/src/hooks/useSound.ts`** & **`client/src/hooks/useWakeLock.ts`**: `useSound()` generates Web Audio dice/hop/capture/safe/win/chat FX; `useWakeLock()` keeps mobile screens awake during active matches.
- **Components (`client/src/components/`)**:
  - `LudoBoard.tsx`: 15×15 SVG board with yards, star squares, and stacked 3D gem tokens.
  - `IstoBoard.tsx`: 5×5 SVG board with crossed `×` safe squares, `🔒`/`🔓` inner-ring gate indicators, and center Star Home.
  - `SnakesBoard.tsx`: 10×10 Boustrophedon grid (`1–100`) with golden ladders and S-curved striped snakes.
  - `Dice.tsx`: Exports 3D `Dice` (`1–6`) and `CowrieShells` (`1,2,3,4,8`) with turn countdown badges.
  - `VideoGrid.tsx`: `StreamRoomProvider`, `StreamMediaControls` (mic, cam, front/back switch, speaker/call-voice mute), and `PlayerHudRow` / `PlayerHudCard` (video feed, compact throw chips, `Cut 1`/`Open` & `Sq X` status, emoji reaction picker).
  - `IstoRulesModal.tsx`, `ChatDrawer.tsx`, and `WinnerModal.tsx`.

---

## Local Development & Tests

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `server/.env.example` to `server/.env` and add your Stream credentials (local `.env` is ignored by git):
   ```env
   PORT=3001
   CLIENT_ORIGIN=http://localhost:5176
   STREAM_API_KEY=your_stream_api_key
   STREAM_API_SECRET=your_stream_api_secret
   ```
3. Build shared types and run all `32` tests:
   ```bash
   npm run build --workspace=shared && npm test
   ```
4. Start both backend (`:3001`) and frontend (`:5176`):
   ```bash
   npm run dev
   ```

---

## Production Deploy Guide (GitHub + Render + Netlify + Stream)

### Step 1 — Push to GitHub (`Deep_Games`)
1. On GitHub, create a new repository named **`Deep_Games`**.
2. In your project folder (`c:\Users\Deep.Patel\Desktop\D_Game`), run:
   ```bash
   git init
   git add .
   git status
   ```
   Confirm `server/.env` does **not** appear in `git status`.
3. Commit and push:
   ```bash
   git commit -m "Initial Deep Games deploy (Ludo, Isto, Snakes + Video)"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/Deep_Games.git
   git push -u origin main
   ```

### Step 2 — Deploy Backend on Render (`deep-games-server`)
1. Go to **Render Dashboard → New + → Blueprint** (or **Web Service**) and select your `Deep_Games` repo (`render.yaml` auto-fills settings):
   - **Name:** `deep-games-server`
   - **Region:** `Singapore` (Free)
   - **Build Command:** `npm install --include=dev && npm run build --workspace=shared && npm run build --workspace=server`
   - **Start Command:** `npm run start --workspace=server`
   - **Health Check Path:** `/api/health`
2. Add **Environment Variables** in Render:
   - `NODE_ENV` = `production`
   - `STREAM_API_KEY` = *(your Stream API key)*
   - `STREAM_API_SECRET` = *(your Stream API secret — keep secret)*
   - `CLIENT_ORIGIN` = `http://localhost:5176` *(temporarily, until Netlify gives you your live URL in Step 3)*
3. Wait until Render shows **Live**, and copy your backend URL (e.g. `https://deep-games-server.onrender.com`). Test `https://deep-games-server.onrender.com/api/health` in your browser (`{"ok":true,...}`).

### Step 3 — Deploy Frontend on Netlify (`deep-games.netlify.app`)
*(Note: Website subdomains cannot contain `_`, so use `deep-games` with a hyphen.)*
1. Go to **Netlify → Add new site → Import an existing project → GitHub → `Deep_Games`**.
2. `netlify.toml` fills build settings automatically:
   - **Build Command:** `npm run build --workspace=shared && npm run build --workspace=client`
   - **Publish Directory:** `client/dist`
3. Before clicking deploy (or right after under **Site configuration → Environment variables**), add:
   - `VITE_SERVER_URL` = `https://deep-games-server.onrender.com` *(your exact Render URL from Step 2, no trailing slash)*
4. Deploy (or **Deploys → Trigger deploy** after saving `VITE_SERVER_URL`).
5. Rename URL under **Site configuration → General → Site details → Change site name** → type `deep-games` → live at `https://deep-games3.netlify.app`.

### Step 4 — Lock Down CORS on Render
1. Go back to **Render → `deep-games-server` → Environment**.
2. Update `CLIENT_ORIGIN` to your exact Netlify HTTPS URL:
   - `https://deep-games3.netlify.app`
3. Save (Render auto-restarts). Open `https://deep-games3.netlify.app` on laptop & phone, allow camera/mic, and test Ludo, Isto, and Snakes & Ladders live!
