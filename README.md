# Hop to Hop (Frontend)

Real-time anonymous chat UI built with Next.js and Socket.IO. Users join with a nickname, see who is online, and open private 1:1 chats with typing indicators, read receipts, and optional image sharing. The frontend keeps a local history per device and can recover after refreshes or temporary disconnects.

## Project details

- App name: Hop to Hop
- Type: Anonymous real-time chat UI
- Framework: Next.js (App Router)
- Styling: Tailwind CSS + custom design tokens
- Realtime: Socket.IO client
- State: React Context + localStorage

## Features

- Anonymous join with name, age, and gender
- Online user list with search and filters
- Grid or list view preference (stored locally)
- Private 1:1 chat rooms with typing indicators
- Read receipts for sent messages
- Image sharing with client-side compression
- Unread message counts per user
- Local chat persistence with LRU eviction and image pruning
- Light/dark themes with custom UI styling
- Resilient reconnect flow with device ID recovery

## Process (how it works)

1. **Join**: The user submits name, age, and gender. The client sends `user:join` with a persistent device ID.
2. **Presence**: The user list updates over Socket.IO and shows who is online.
3. **Chat**: Opening a user creates or joins a private room and renders the chat view.
4. **Persistence**: Messages are cached in localStorage with a stable key derived from participant identity, so history survives refreshes.
5. **Reconnect**: On network drops or reloads, the client re-joins and re-opens the chat automatically.

## Structure

```
frontend/
  app/
    chat/[userId]/page.tsx   # Chat window route
    users/page.tsx           # Online user list and filters
    page.tsx                 # Join page
    layout.tsx               # App shell and metadata
    providers.tsx            # Theme, user, and unread providers
    globals.css              # Design tokens and global styles
  components/
    ChatWindow.tsx           # Real-time chat UI and logic
    JoinForm.tsx             # Join form and validation
    MessageBubble.tsx        # Message rendering + image lightbox
    ThemeToggle.tsx          # Theme switcher
    UserCard.tsx             # User tile for grid/list
    UserList.tsx             # Filters, view toggle, list rendering
    ui/                      # Reusable UI primitives (button, input, select)
  lib/
    socket.ts                # Socket.IO client singleton
    userContext.tsx          # Current user storage and hydration
    unreadContext.tsx        # Unread message counter
    chatPersistence.ts       # LocalStorage chat history cache
    imageUtils.ts            # Client image compression helpers
    deviceStore.ts           # Persistent device ID
    activeChatStore.ts       # Active chat tracker
    types.ts                 # Shared UI message types
    utils.ts                 # Tailwind helpers and UI metadata
```

## Setup

### 1) Install dependencies

```bash
cd frontend
npm install
```

### 2) Configure environment

Create a `.env.local` in `frontend/`:

```
NEXT_PUBLIC_BACKEND_URL=http://localhost:4000
```

### 3) Run the frontend

```bash
npm run dev
```

Open `http://localhost:3000`.

> Note: The backend Socket.IO server must be running for real-time features to work.

## Scripts

- `npm run dev` - local development
- `npm run build` - production build
- `npm run start` - run production server
- `npm run lint` - lint checks
