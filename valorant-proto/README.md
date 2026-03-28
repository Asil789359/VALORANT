# Valorant Prototype

Simplified 2D top-down multiplayer shooter demo with:
- **Low-latency**: Client prediction + server reconciliation.
- **Real-time sync**: 60Hz server ticks via Socket.io.
- **Anti-cheat**: Server-authoritative moves (speed validation, corrections).

## Quick Start
1. `cd valorant-proto`
2. `npm install`
3. `npm start`
4. Open http://localhost:3000 in 2+ browsers/tabs.
5. Enter room ID (default: "default"), click Join.
6. WASD move, mouse aim/shoot. Kill enemies to score!

## Features
- Server physics/collisions.
- Health/respawn.
- Try cheating (e.g., `myPlayer.x += 1000` in console) → server corrects.

Extend for CoD: Add gun types, prone (modify server.js).
