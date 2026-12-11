# Video Stream (LocalFlix V2)

A self-hosted LAN media streaming application that connects to storage drives attached to a home server (e.g., a Mini PC) and lets household devices browse and stream media through a modern web UI.

This project is an improved V2 of [local-flix](https://github.com/09satishgs/local-flix), retaining its core capabilities while adding quality-of-life features for multi-user household viewing.

## Tech Stack

- **Backend:** Node.js with TypeScript
- **Frontend:** React.js with TypeScript

## Planned Features

- **Storage & Library Connection:** Connect and index multiple storage drives/directories attached to the home server.
- **LAN Streaming:** Smooth video streaming across household devices on the local network.
- **Locked Profiles:** User profiles with PIN/password lock support so each household member has their own space.
- **Resume Playing / Continue Watching:** Automatically track playback progress per profile and resume from where you left off.
- **Watch History:** Per-profile watch history tracking and recently watched list.
- **Folder Exploring:** Browse media directly via a familiar folder/directory explorer view.
- **Folder Bookmarking:** Bookmark frequently accessed folders for quick navigation.
- **Thumbnails Management:** Add custom thumbnails or search/fetch thumbnails for media items and folders.
- **LocalFlix V1 Feature Parity:** Retain existing core streaming and browsing features from `09satishgs/local-flix`.

## Part of Home Media Manager

This repository is a connected app submodule of the [Home Media Manager](https://github.com/09satishgs/home-media-manager) gateway repository.
