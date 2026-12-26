# Hamsti

Explore five rooms as a dwarf hamster. Head through Lantern Castle and turn left for Honey Hollow or right for Moonlight Grove. Walk around the stairs and under the high crossing. The strawberry arch leads to Berry Bakery and the starfish arch leads to Bubble Bay. Take the clear tube between them or use the opening in the far wall. Follow the story to the loft or wander at your own pace.

## Play

Use Node.js 22 or 24. Run `npm ci` once for Three.js, esbuild and the WebSocket server.

- Run `npm start` and open http://127.0.0.1:5174/ in a browser with WebGL 2.
- For phones on the same Wi-Fi run `node server.js --lan`. Open the printed LAN address on **all** devices so the invite link works from another device.
- To play offline, open `index.html` and choose **Play solo**.

Use WASD or arrows to walk, drag to look, scroll to zoom, and press Space to interact. Esc or P pauses, M toggles sound. On touchscreens use the left stick, drag to look, pinch to zoom and tap the action button.

Choose **Create lobby**, enter a display name and pick a hamster. You’ll go straight into the game. Pause to show friends the QR code or copy the invite link. Tap the QR code to enlarge it. Friends who follow the link can keep the suggested name and randomly selected hamster or choose their own before joining. They can also choose **Join lobby** and enter a link or the 12-character code manually. Anyone with the link can join.

In the pause menu, tap your hamster portrait to change characters without losing your place. Other players see the change immediately. Expand the player count to see where everyone is. The roster displays up to 64 players and refreshes about every two seconds.

The lobby simulates the ball, seesaw and wheel together. Walk on opposite ends of the seesaw to balance it. Nearby players can hear the piano, and see the mill, bell, cake and bubble effects. Hamsters can bump noses. Back up if someone meets you in a narrow tunnel.

Press **/** or tap the chat button to type up to 100 characters. Press Enter or tap Send to speak, or Escape to cancel. A temporary bubble appears over your hamster. Messages are sent to the lobby, displayed to nearby players in view, and omitted from saved lobby data.

One Node process keeps the lobby in memory. Players time out after 90 seconds of inactivity and backgrounded tabs try to rejoin on return. Empty lobbies expire after 30 minutes. The supplied Docker Compose setup saves memberships and the mill switch on graceful shutdown and restores them on startup. A crash or deleting the volume can still close lobbies.

## Game updates

Run `npm run build` before deploying a change. Clients check the server's build ID every 15 seconds and when they return to the tab. A new build opens a mandatory dialog. **Proceed** reloads immediately, otherwise the page reloads after 15 seconds. The tab uses session storage to return to its existing lobby. Players return to the castle entrance after updating so they never spawn inside changed geometry. Local file copies do not check for updates.

## Develop

Run `npm run dev` for a build and local server or `npm run mobile` for a LAN build. Set `PORT` to change the default port. Run `npm test` for lobby and HTTP handler tests. Run `npm run build` after source edits and restart the server to pick up the rebuilt page. Both index.html files are generated from src and assets. Three.js and the textures are bundled.

## Deploy to hamsti.wbg.gg

The included Compose configuration targets a Docker host reachable over SSH. It builds from the checked-in dist/index.html and runs one unprivileged game container. Check the host's current proxy, DNS and Docker availability first. The domain should resolve to 194.164.198.230. Check any IPv6 record points to the same host as well.

From the project directory on a machine with Docker Compose and SSH access, choose one deployment mode.

**Host with an existing reverse proxy**

```sh
docker --host ssh://root@194.164.198.230 compose up -d --build --wait game
```

Route HTTPS for hamsti.wbg.gg to 127.0.0.1:17574 on the host. Preserve the request path, query and Origin, and proxy WebSocket upgrades for /live. Set X-Real-IP to the connecting client's address in the trusted proxy. For host-level Caddy, use the site block in deploy/hamsti.caddy.

**Dedicated host with ports 80 and 443 free**

```sh
docker --host ssh://root@194.164.198.230 compose --profile standalone up -d --build --wait
```

This starts Caddy for automatic HTTPS. Keep ports 80 and 443 accessible and leave the certificate volumes in place. Check `curl -fsSI https://hamsti.wbg.gg/`, then open an invite in a second browser to verify that both names appear. If the host has no Docker, install dependencies with `npm ci --omit=dev` and run `node server.js` under a service manager with PORT=17574 and PUBLIC_ORIGIN=https://hamsti.wbg.gg behind the existing reverse proxy. Set HAMSTI_SNAPSHOT to a writable private file outside the web root and stop with SIGTERM to retain lobby membership during restarts.
