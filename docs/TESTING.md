# Testing

The local game **is** the deployed game: same build, same server program, same address layout. `npm run dev` only adds automatic rebuilding.

```powershell
npm run dev
```

Then open http://localhost:8787 (refresh the page after saving a change; the rebuild takes a second or two).

## Shortcut links (test flags)

Flags are part of the real game: they work locally **and** online, so you can also send a friend a link that puts them straight into a test.

| Link | What happens |
|---|---|
| `/?solo` (or `/?room=solo`) | Starts a solo flight immediately. No server involved. |
| `&seed=<n>` | The world seed for a new flight (solo or host). `/?solo&seed=3` lands on a planet with life. Find seeds in the labs. |
| `&seat=<token>` (with `?room=`) | Takes a saved game's named seat (the time machine's seat links). |
| `&fps` | Shows frames per second, the slowest frame and the render scale in a corner (the renderer lowers its resolution by itself when frames are slow). `/?solo&fps` |
| `/?room=<id>` | Joins that crew (this is what "Copy crew link" makes). |

Flags combine: `/?solo&otherFlag`. How to add one: see the comment at the top of `src/client/app/urlFlags.ts`, and add it to this table.

## What can be tested where

| What | On your computer | Needs the deployed game |
|---|---|---|
| Solo flight, movement, visuals, controls | ✅ `/?solo` | |
| Crew flow: wait for crew, names, take off, abort, make host | ✅ two tabs | |
| Host leaving mid-flight, rejoining by link | ✅ close/reopen a tab | |
| Several devices at home (phone, other PC on the same Wi-Fi) | ✅ open `http://<your-PC-IP>:8787` | |
| Friends on **other networks** connecting to each other (WebRTC through routers) | ❌ | ✅ |
| Free hosting asleep / wake-up delay | ❌ | ✅ |
| `https` / `wss` secure connection | ❌ | ✅ |

So: test everything locally first. Push to GitHub (which redeploys) only when something needs friends on other networks, or when a version is ready for everyone.

## Testing a crew with tabs in one browser

- Each tab is a separate player. Use two tabs of the same browser, or two browsers.
- Tabs of one browser share the remembered nickname, so the second tab's name field starts with the first one's name: just change it.
- Refreshing a tab keeps that tab's seat in the crew (rejoin). Closing a tab and reopening the link also rejoins, as long as no other tab joined that crew since.
- A background tab runs its timers slowly: when testing as host, keep the host tab in front.

## Saves and the time machine

- In flight: pause (P) → "Save game" downloads `kepler-<crew>-<min>min.json`.
- Start screen → "Load saved game": a one-player save flies solo at once; a crew save opens a waiting room with one named seat per player. As host, "Copy seat link" next to each empty seat, open it in another tab (`?room=<id>&seat=<token>`), take off. Seats nobody took lose their astronaut.

## World lab (dev only, never deployed)

- `npm run lab` → http://localhost:5174/world.html?seed=7 : planet, solar system table, drag to turn, wheel to zoom.
