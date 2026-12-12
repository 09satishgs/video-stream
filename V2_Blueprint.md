# Application Specification & Build Blueprint — `video-stream` ("LocalFlix")

> **Purpose**: Standalone technical and functional specification for building `video-stream` ("LocalFlix"), a self-hosted LAN media streaming application running inside the **Home Media Manager** Dockerized ecosystem.

---

## 1. System Overview & Tech Stack

`video-stream` is a multi-profile LAN media streaming application that lets household devices (Web browsers, Mobile devices, and Smart TVs) browse authorized directories on server-attached storage, manage watch progress and bookmarks, and stream media through a stateless **Jellyfin** backend.

### Tech Stack
- **Backend**: Node.js (LTS) + TypeScript, Express, `pg` (or Prisma/Drizzle ORM) for PostgreSQL, `undici`/`axios` for Jellyfin and external HTTP requests.
- **Frontend**: React 19 + TypeScript, Material UI (MUI), `hls.js`, Vite.
- **Database**: PostgreSQL 16 (`video_stream` database inside the shared `hmm-postgres` container).
- **Media Engine**: Jellyfin (stateless streaming, transcoding, track inspection, and primary media thumbnails).
- **Gateway & Reverse Proxy**: Caddy (`http://:80` for LAN access).

---

## 2. Infrastructure & Docker Architecture

`video-stream` is deployed as a Git submodule under the `home-media-manager` parent repository and runs under the `stream` Docker Compose profile.

### 2.1 Container Topology

```
LAN Client (Web / Mobile / Smart TV)
        │  http://<lan-ip>:80
        ▼
┌──────────────────────────────────────────────────────────┐
│  caddy (Always active)                                   │
│  - /api/stream/*  ──► video-stream:3001 (flush_interval -1)│
│  - /              ──► video-stream:3001 (React SPA)      │
└──────────────┬───────────────────────────────────────────┘
               │ (hmm_net Docker bridge)
               ▼
┌──────────────────────────────────────────────────────────┐
│  video-stream (Node.js + TypeScript + Express + React)   │
│  - Single container serving built SPA + /api/stream/*    │
│  - Mounts: ${MEDIA_ROOT}:/media:ro                       │
│  - Env: PORT=3001, MEDIA_DIR=/media, DATABASE_URL,       │
│         JELLYFIN_URL, JELLYFIN_API_KEY, SESSION_SECRET   │
└──────┬─────────────────────────────────┬─────────────────┘
       │                                 │
       ▼                                 ▼
┌─────────────────────┐      ┌─────────────────────────────┐
│  postgres:16-alpine │      │  jellyfin (stateless engine)│
│  - DB: video_stream │      │  - Mounts: ${MEDIA_ROOT}:   │
│  - Always active    │      │    /media:ro                │
└─────────────────────┘      │  - Hardware accel (optional)│
                             └─────────────────────────────┘
```

### 2.2 Single-Container Packaging & Routing
- **Multi-Stage `Dockerfile`**:
  - Build stage compiles the React/Vite SPA into static assets and compiles backend TypeScript into `dist/`.
  - Runtime stage runs the Express server on `0.0.0.0:${PORT:-3001}`.
- **Express Static & API Serving**:
  - Serves all backend API routes under `/api/stream/*`.
  - Serves the built React SPA static files and falls back on non-API `GET *` requests to `index.html`.
- **Caddy Reverse Proxy (`infra/caddy/Caddyfile`)**:
  - Listens on `http://:80` for plain-HTTP LAN access.
  - Routes `/api/stream/*` to `video-stream:3001` with `flush_interval -1` for HTTP Range streaming and HLS segment delivery.
  - Routes the SPA root (`/` or `/stream/*`) to `video-stream:3001`.
- **Environment Overrides**:
  - `compose.dev.yml`: Mounts `./dev-media/media:/media:ro` and exposes Postgres (`5432`) and app ports for local debugging.
  - `compose.prod.yml`: Mounts `${MEDIA_ROOT}:/media:ro` and sets `restart: unless-stopped` on all services.

### 2.3 Environment Variables
| Variable | Purpose | Default / Example |
|---|---|---|
| `PORT` | Express HTTP server port | `3001` |
| `MEDIA_DIR` | Container path to mounted media storage | `/media` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://hmm:hmm_dev_password@postgres:5432/video_stream` |
| `JELLYFIN_URL` | Internal Docker URL of the Jellyfin service | `http://jellyfin:8096` |
| `JELLYFIN_API_KEY` | API key for stateless Jellyfin REST calls | `<jellyfin-api-key>` |
| `JELLYFIN_LIBRARY_ID` | Optional Jellyfin library ID for targeted scans | *(auto-discovered if omitted)* |
| `SESSION_SECRET` | Secret for signing/verifying session tokens | `<random-hex>` |
| `INITIAL_PROFILES_JSON` | Optional JSON seed for initial profiles when `profiles` table is empty | *(optional)* |

---

## 3. PostgreSQL Data Model (`video_stream` Database)

The database schema is initialized via migrations on backend startup.

### 3.1 `profiles`
Stores household user profiles and per-profile folder access boundaries.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `TEXT` / `UUID` | Primary key (e.g., `"satish"`, `"kids"`, or UUID) |
| `name` | `TEXT` | Display name, `NOT NULL` |
| `pin_hash` | `TEXT` | Hashed 4-digit PIN (`NULL` if profile has no PIN) |
| `is_admin` | `BOOLEAN` | `DEFAULT FALSE` |
| `allowed_paths` | `JSONB` | Array of normalized `/media/...` root prefixes (e.g., `["/media/Movies", "/media/Shows"]`) |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |

- **Bootstrap Seeding**: If `profiles` is empty at startup, the server seeds initial profiles from `INITIAL_PROFILES_JSON` (or creates a default profile with `allowed_paths: ["/media"]`).

### 3.2 `sessions`
Tracks active authenticated profile sessions.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | Primary key |
| `profile_id` | `TEXT` | `REFERENCES profiles(id) ON DELETE CASCADE` |
| `token_hash` | `TEXT` | Unique indexed hash of the session token |
| `device_label` | `TEXT` | Optional client hint (`web`, `mobile`, `tv`) |
| `expires_at` | `TIMESTAMPTZ` | Expiration timestamp |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |

### 3.3 `playback_progress`
Stores resume position and last-used track preferences per profile and media path.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGSERIAL` | Primary key |
| `profile_id` | `TEXT` | `REFERENCES profiles(id) ON DELETE CASCADE` |
| `video_path` | `TEXT` | Normalized `/media/...` path, `NOT NULL` |
| `position_seconds` | `DOUBLE PRECISION` | `NOT NULL DEFAULT 0` |
| `duration_seconds` | `DOUBLE PRECISION` | `NOT NULL DEFAULT 0` |
| `audio_track_index` | `INTEGER` | Last selected Jellyfin audio stream index (`NULL` = default) |
| `subtitle_track_index` | `INTEGER` | Last selected Jellyfin subtitle stream index (`NULL` = off) |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |
- **Unique Constraint**: `(profile_id, video_path)`

### 3.4 `watch_history`
Stores chronological viewing history per profile.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGSERIAL` | Primary key |
| `profile_id` | `TEXT` | `REFERENCES profiles(id) ON DELETE CASCADE` |
| `video_path` | `TEXT` | Normalized `/media/...` path, `NOT NULL` |
| `watched_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |
- **Unique Constraint**: `(profile_id, video_path)` (upserted at most once per 60 seconds during playback).

### 3.5 `pinned_folders`
Stores profile-scoped bookmarked folders for quick access on Home.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGSERIAL` | Primary key |
| `profile_id` | `TEXT` | `REFERENCES profiles(id) ON DELETE CASCADE` |
| `folder_path` | `TEXT` | Normalized `/media/...` path, `NOT NULL` |
| `display_name` | `TEXT` | Optional custom label |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |
- **Unique Constraint**: `(profile_id, folder_path)`

### 3.6 `media_thumbnails`
Stores custom thumbnail URLs assigned to folders or videos.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGSERIAL` | Primary key |
| `profile_id` | `TEXT` | `REFERENCES profiles(id) ON DELETE CASCADE` |
| `target_path` | `TEXT` | Normalized `/media/...` folder or video path, `NOT NULL` |
| `thumbnail_url` | `TEXT` | Custom image URL, `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` |
- **Unique Constraint**: `(profile_id, target_path)`

---

## 4. Backend Services & Domain Logic

### 4.1 `AuthService` (Authentication & Folder Authorization)
- **Profile Listing**: Exposes public profile summaries (`id`, `name`, `hasPin`, `isAdmin`) without leaking `pin_hash` or `allowed_paths`.
- **PIN Login**: Validates the 4-digit PIN against `pin_hash`, issues a session token stored hashed in `sessions`, and returns `{ token, profile: { id, name, isAdmin, allowedPaths } }`.
- **Dual-Transport Token Middleware**:
  - Reads the session token from `Authorization: Bearer <token>` (for `fetch` API calls) **or** `?token=<token>` query parameter (for `<video>`, `<img>`, and `hls.js` segment/playlist requests).
  - Verifies the token against `sessions` (checking expiry) and attaches `req.profile` to the request context.
- **Path Authorization (`isPathAllowed`)**:
  - Normalizes every requested path (preventing `..` traversal), ensures it resides inside `MEDIA_DIR` (`/media`), and verifies it matches at least one prefix in `req.profile.allowedPaths`.
  - Requests outside `allowedPaths` fail with `403 Forbidden`.
- **Logout**: Revokes the active session token in `sessions`.

### 4.2 `ExplorerService` (Read-Only Media Browsing & Bookmarks)
- **Directory Listing**: Scans `/media` directories within `req.profile.allowedPaths`, returning folders first (alphabetically/naturally sorted) followed by supported video files.
- **Root Listing**: When no path is provided, returns the profile's `allowedPaths` roots as top-level directories.
- **Enrichment**: Attaches saved `playback_progress` to video items, `isPinned` status to folders, and resolved thumbnail URLs (checking exact `media_thumbnails` match, then nearest ancestor folder thumbnail, then Jellyfin primary image for videos).
- **Folder Tree**: Provides hierarchical directory listing within `allowedPaths` for tree/breadcrumb navigation.
- **Pinned Folders**: CRUD for `pinned_folders` scoped to `req.profile.id`.
- **Custom Thumbnails**: CRUD for `media_thumbnails` scoped to `req.profile.id`.

### 4.3 `StreamingService` (Stateless Jellyfin Integration)
`StreamingService` coordinates with `AuthService`, `Jellyfin`, and `PostgreSQL` to provide metadata and parameterized stream URLs without running any local transcoding or media-processing tools.

1. **Path-to-ItemId Resolution**:
   - Because `video-stream` and `jellyfin` share the `${MEDIA_ROOT}:/media:ro` mount, both see identical file paths.
   - Given a validated `/media/...` path, `StreamingService` queries Jellyfin's `/Items` API by `Path` using `JELLYFIN_API_KEY`.
   - If the file is not yet indexed by Jellyfin, `StreamingService` triggers a targeted library scan (`POST /Library/Media/Updated`) and retries briefly before returning `404` / `202 Indexing`.
2. **Media Metadata Retrieval**:
   - Queries Jellyfin `/Items/{itemId}` and `/Items/{itemId}/PlaybackInfo` to return:
     - `itemId`, `path`, `title`, `durationSeconds`, `totalSizeBytes`, `container`
     - `videoStream`: `{ codec, width, height, bitrate }`
     - `audioTracks`: `[{ index, language, title, codec, channels, isDefault }]`
     - `subtitleTracks`: `[{ index, language, title, codec, isExternal, isDefault }]`
     - `supportsDirectPlay`: boolean
3. **Stateless Parameterized Stream URL Generation**:
   - Accepts `{ path, startTime, audioTrack, subtitleTrack, mode }` from the UI.
   - Determines whether to serve a Jellyfin direct stream (`/Videos/{itemId}/stream`) or a parameterized Jellyfin HLS stream (`/Videos/{itemId}/master.m3u8` with `AudioStreamIndex`, `SubtitleStreamIndex`, `StartTimeTicks`, `MediaSourceId`, and `PlaySessionId`).
   - Returns a **backend-proxied URL** under `/api/stream/video/proxy/...` containing the session `token` and stream parameters.
   - Whenever the user changes `audioTrack`, `subtitleTrack`, or seeks in a transcoded session, the UI requests an updated URL with the new parameters and reloads playback at the active timestamp.
4. **Authenticated Stream Proxy**:
   - `/api/stream/video/proxy/*` validates `token` and `allowedPaths` via `AuthService`, then forwards `GET`/`HEAD` requests (preserving `Range` headers and `206 Partial Content` responses) to `JELLYFIN_URL` with `X-Emby-Token: ${JELLYFIN_API_KEY}` injected server-side.
   - Rewrites relative playlist/segment URLs in proxied `.m3u8` manifests so `hls.js` routes all subsequent segment requests through `/api/stream/video/proxy/...`.
5. **Jellyfin Primary Thumbnails**:
   - `/api/stream/video/thumbnail` serves custom `media_thumbnails` if configured, or proxies Jellyfin's `/Items/{itemId}/Images/Primary` endpoint.

### 4.4 `PlaybackService` (Progress & Watch History)
- **Save Progress**: Upserts `playback_progress` (`positionSeconds`, `durationSeconds`, `audioTrackIndex`, `subtitleTrackIndex`).
- **Throttled Watch History**: Upserts `watch_history` only if the existing entry is absent or `watched_at` is older than 60 seconds.
- **Continue Watching**: Returns `playback_progress` entries where `position_seconds >= 5` and `position_seconds / duration_seconds <= 0.95`, ordered by `updated_at DESC`, enriched with thumbnails and file existence checks within `allowedPaths`.
- **Watch History**: Returns `watch_history` ordered by `watched_at DESC`, joined with `playback_progress` and thumbnails.

### 4.5 `ImageSearchService`
- Scrapes DuckDuckGo image search (`vqd` token + `/i.js`, up to 30 results) for a given query string so users can pick custom thumbnails for folders or videos directly in the UI.

---

## 5. Backend API Endpoints (`/api/stream/*`)

| Domain | Method & Path | Description |
|---|---|---|
| **Health** | `GET /api/stream/health` | Verifies Express, PostgreSQL, and Jellyfin connectivity |
| **Auth** | `GET /api/stream/profiles` | List public profile metadata (`id`, `name`, `hasPin`, `isAdmin`) |
| | `POST /api/stream/auth/login` | Authenticate profile + PIN, create DB session, return `{ token, profile }` |
| | `POST /api/stream/auth/logout` | Invalidate active session token |
| | `GET /api/stream/auth/me` | Return current authenticated profile and `allowedPaths` |
| **Explorer** | `GET /api/stream/explorer` | List folders and videos at `path` (or `allowedPaths` roots) |
| | `GET /api/stream/explorer/tree` | Directory tree within `allowedPaths` |
| | `GET /api/stream/explorer/pins` | List pinned folders for active profile |
| | `POST /api/stream/explorer/pins` | Pin a folder (`folderPath`, optional `displayName`) |
| | `DELETE /api/stream/explorer/pins` | Unpin a folder |
| | `POST /api/stream/explorer/thumbnail` | Save custom thumbnail URL for `targetPath` |
| | `DELETE /api/stream/explorer/thumbnail` | Delete custom thumbnail for `targetPath` |
| **Streaming** | `GET /api/stream/video/metadata` | Return Jellyfin track metadata, duration, size, and codecs for `path` |
| | `POST /api/stream/video/play-url` | Return backend-proxied stream URL for `{ path, startTime, audioTrack, subtitleTrack }` |
| | `GET /api/stream/video/proxy/*` | Reverse proxy to Jellyfin stream/HLS/segments with `Range` & auth |
| | `GET /api/stream/video/thumbnail` | Serve custom thumbnail or proxied Jellyfin Primary image |
| | `GET /api/stream/video/next` | Return next playable video in the same directory for Auto-Next |
| **Playback** | `GET /api/stream/playback/continue` | List Continue Watching items for active profile |
| | `POST /api/stream/playback/progress` | Save playback position, track indices, and 60s-throttled watch history |
| | `GET /api/stream/playback/history` | List Watch History for active profile |
| | `DELETE /api/stream/playback/history` | Delete one history item (`?path=...`) or clear all history |
| **Search** | `GET /api/stream/search-images` | Search DuckDuckGo images (`?q=...`) for custom thumbnails |

---

## 6. Frontend Architecture & Device Modes

### 6.1 View Mode Detection & Forced View Setting
- **Auto-Detection**: On startup, the UI automatically resolves `"mobile"` (viewport width `< 768px` or mobile user-agent) or `"web"`.
- **Forced View Setting**: Accessible from the **Settings** menu (in the top/bottom AppBar):
  - Options: **`Auto`** (default), **`Web`**, **`Mobile`**, **`TV`**.
  - Choosing `Web`, `Mobile`, or `TV` forces that layout and player view regardless of screen resolution.
  - Persisted in `localStorage` under `localflix_forced_view_mode`.
- **TV Mode Behavior**: When resolved mode is `"tv"`, `body.tv-mode-active` is enabled and `useTvNavigation` manages spatial D-Pad focus (`ArrowUp`/`Down`/`Left`/`Right`, `Enter` activation, `Back`/`Escape` navigation) across all focusable elements.

### 6.2 Layouts & Navigation
- **`WebLayout`** (used for `Web` and `TV` modes): Sticky top `AppBar` with brand logo, navigation tabs (`Home`, `Explorer`, `History`), Fullscreen toggle, Settings menu (Forced View selector + Debug Toast toggle), and Profile menu (Switch Profile / Logout).
- **`MobileLayout`** (used for `Mobile` mode): Compact top `AppBar` (title, Settings/Profile menu) and fixed `BottomNavigation` (`Home`, `Explorer`, `History`).
- **Routing**: Hash/SPA routes (`#/home`, `#/explorer?path=...`, `#/history`, `#/play?path=...`) with deep-link support.

### 6.3 Discovery & Management Views

#### Profile Selector (`ProfileSelector`)
- Displays available profiles; clicking a PIN-protected profile opens a 4-digit PIN entry keypad (`Web` modal / `Mobile` fullscreen).
- Stores session token in `localStorage` (`localflix_session_token`).

#### Home (`Home`)
- **Hero Billboard**: Highlights the latest Continue Watching item (or featured pinned item) with backdrop/thumbnail, Play/Resume CTA, and folder link.
- **Continue Watching Rail**: Horizontal card strip displaying thumbnail, title, progress bar, and remaining time; clicking resumes playback at saved `position_seconds`.
- **Pinned Shortcuts Rail**: Quick-access cards for `pinned_folders` with custom/inherited thumbnails; clicking opens Explorer at that folder.
- **Context Menu**: Offers **Play / Resume**, **Start from Beginning**, **Open Containing Folder**, and **Remove from History**.

#### Explorer (`Explorer`)
- **Browsing**: Lists folders first, then video files within `allowedPaths`.
- **Controls**: Clickable breadcrumbs, live filename search filter, sort selector, and multi-select mode for bulk **Pin / Unpin**.
- **Thumbnail Dialog**: Context menu action **Set Custom Thumbnail** opens a modal supporting direct URL entry or **DuckDuckGo Image Search** (`/api/stream/search-images`), plus **Reset Thumbnail**.

#### History (`History`)
- Chronological list of watched items with thumbnail, last watched timestamp, and progress bar.
- Actions: **Resume**, **Play from Beginning**, **Open Folder**, **Remove Entry**, and **Clear All History**.

---

## 7. Unified Video Player (`useVideoPlayer` + Device Views)

All playback shares **one React hook (`useVideoPlayer`)** for state and Jellyfin communication, paired with three device-tailored UI views.

### 7.1 Shared Hook: `useVideoPlayer(path, initialTime?)`
- **Startup Flow**:
  1. Calls `GET /api/stream/video/metadata?path=...` to load audio/subtitle tracks, duration, file size, and direct-play capability.
  2. Restores saved `position_seconds`, `audio_track_index`, and `subtitle_track_index` from `playback_progress` (unless `initialTime` is explicitly passed).
  3. Calls `POST /api/stream/video/play-url` with `{ path, startTime, audioTrack, subtitleTrack }` to obtain the proxied stream URL.
- **Playback Engine**:
  - Uses native `<video src={...}>` for direct-play streams and `hls.js` (with native Safari HLS fallback) for `.m3u8` streams.
- **Dynamic Track & Seek Switching**:
  - `setAudioTrack(index)` / `setSubtitleTrack(index)`: Captures the current playback timestamp, requests an updated `/api/stream/video/play-url` from Jellyfin with the new track index, and seamlessly reloads playback at the current timestamp.
  - `seekTo(seconds)`: Seeks `<video>.currentTime` directly when buffered, or requests a fresh parameterized stream URL at `seconds` when seeking in a transcoded stream.
- **Progress Reporting**:
  - Syncs `{ path, positionSeconds, durationSeconds, audioTrackIndex, subtitleTrackIndex }` to `POST /api/stream/playback/progress` every `5s`, on pause, and on unmount.
- **Auto-Next**:
  - Fetches `GET /api/stream/video/next?path=...` on load; when playback ends, starts a short countdown (with **Play Next** / **Cancel** controls) and loads the next video.
- **Exposed Controls**:
  - `state`: `{ isPlaying, currentTime, duration, buffered, volume, isMuted, isFullscreen, isLoading, error, metadata, activeAudioTrack, activeSubtitleTrack, nextVideo, autoNextCountdown }`
  - `actions`: `{ togglePlay, seekTo, seekBy, setVolume, toggleMute, toggleFullscreen, setAudioTrack, setSubtitleTrack, playNext, cancelAutoNext, closePlayer }`

### 7.2 Device-Specific Player Views
1. **`WebPlayerView`**:
   - Desktop overlay with auto-hiding controls, scrubbable timeline, volume slider, fullscreen toggle, audio & subtitle track selector popovers, media info badge (resolution, codec, total size), and keyboard shortcuts (`Space`/`K` play-pause, `←`/`→` ±10s, `↑`/`↓` volume, `F` fullscreen, `M` mute, `Esc` exit).
2. **`MobilePlayerView`**:
   - Touch-optimized controls with large center play/pause, double-tap left/right (±10s) seek gestures, bottom-sheet selectors for audio and subtitle tracks, and responsive landscape fullscreen.
3. **`TVPlayerView`**:
   - 10-foot UI with high-contrast focus rings, D-Pad spatial navigation (`useTvNavigation`), bottom OSD bar, linear `±10s` seek accumulation on D-Pad Left/Right, D-Pad-accessible Audio/Subtitle track drawer, Auto-Next countdown overlay, and `Back` key exit.

---

## 8. Browser Persistence Keys

| `localStorage` Key | Purpose |
|---|---|
| `localflix_session_token` | Active `AuthService` session token |
| `localflix_active_profile` | Cached `{ id, name, isAdmin }` for fast UI hydration |
| `localflix_forced_view_mode` | `"auto" \| "web" \| "mobile" \| "tv"` (Settings Forced View override) |
| `debugToastEnabled` | `"true" \| "false"` for on-screen `DebugToast` diagnostics |
