# Hamsti

Explore five rooms as a dwarf hamster. Head through Lantern Castle and turn left for Honey Hollow or right for Moonlight Grove. Walk around the stairs and under the high crossing. The strawberry arch leads to Berry Bakery and the starfish arch leads to Bubble Bay. Take the clear tube between them or use the opening in the far wall. Follow the story to the loft or wander at your own pace.

## Play

Use Node.js 22 or 24. Run `npm ci` once for Three.js, esbuild and the WebSocket server.

- Run `npm start` and open http://127.0.0.1:5174/ in a browser with WebGL 2.
- For phones on the same Wi-Fi run `node server.js --lan`. Open the printed LAN address on **all** devices so the invite link works from another device.
- To play offline, open `index.html` and choose **Play solo**.

Use WASD or arrows to walk, drag to look, scroll to zoom, and press Space to interact. Esc or P pauses, M toggles sound. On touchscreens use the left stick, drag to look, pinch to zoom and tap the action button.

Choose **Create lobby** and keep the suggested name and hamster or pick your own. You’ll go straight into the game. Pause to show friends the QR code or copy the invite link. Tap the QR code to enlarge it. Friends who follow the link can keep the suggested name and randomly selected hamster or choose their own before joining. They can also choose **Join lobby** and enter a link or the 12-character code manually. Anyone with the link can join.

In the pause menu, tap your hamster portrait to change characters without losing your place. Other players see the change immediately. Expand the player count to see where everyone is. The roster displays up to 64 players and refreshes about every two seconds.

The lobby simulates the ball, seesaw and wheel together. Walk on opposite ends of the seesaw to balance it. Nearby players can hear the piano, and see the mill, bell, cake and bubble effects. Hamsters can bump noses. Back up if someone meets you in a narrow tunnel.

Press **/** or tap the chat button to type up to 100 characters. Press Enter or tap Send to speak, or Escape to cancel. A temporary bubble appears over your hamster. Messages are sent to the lobby, displayed to nearby players in view, and omitted from saved lobby data.

One Node process keeps the lobby in memory. Players time out after 90 seconds of inactivity and backgrounded tabs try to rejoin on return. Empty lobbies expire after 30 minutes. The supplied Docker Compose setup saves memberships and the mill switch on graceful shutdown and restores them on startup. A crash or deleting the volume can still close lobbies.

## Owner dashboard

Open **/admin** over HTTPS. Sign in once per browser and save the password in your browser’s password manager. The site remembers that browser for 90 days using a secure, HTTP-only session cookie. Sign out to revoke the current session. Up to ten sessions are kept. Changing the password revokes all sessions when the server restarts.

**Live** refreshes every five seconds. It shows current seats, including paused players and temporarily disconnected seats. **Close lobby** asks for confirmation, disconnects every player in that session and immediately retires the invite. A stale page cannot close a later session on the same invite.

**History** counts one session per continuous period with members. Joins include returning players. Peak is the highest simultaneous seat count. Timeout duration ends at the last known activity. If the process crashes, the last checkpoint estimates the end time. The 30-minute empty invite window is excluded. Hourly summaries are kept indefinitely. UTC charts include the current partial interval. Gray marks indicate missing data. Tables use browser time. Solo gameplay is excluded.

**Connections** logs game page requests, lobby creation, joins and changes of network address. A page request can also come from a reload, bot or player who never joins. The service uses the address supplied by the reverse proxy and interprets existing User-Agent headers on the server. It shows the full IP and broad labels for browser, major version, device type and OS. It does not collect GPS coordinates or use client tracking scripts. A VPN, shared IP or inaccurate header can affect the results.

**Security** includes denied sign-ins, rate limits, rejected WebSocket data, unknown paths and bad lobby requests. Ordinary mistakes and disconnected clients can trigger events. Successful sign-ins and owner closures are excluded from warning totals. The dashboard cannot see traffic stopped upstream or attempts against other services.

**Exclude my IP** hides traffic from the current admin connection’s public IP in Security, Connections and Requests, including the map and warning totals. This also hides anyone sharing that address. The browser remembers the switch and the server checks the address on each refresh. Filtered trends cover up to 100 days because older totals and overflow counts have no individual IPs. Overflow remains in the totals. Logging and lobby activity are unchanged.

The map groups security warnings by IP for the chart period, up to 100 days. Marker numbers count events. Select a marker to see each IP, event types and times. Use **Expand map** for a full-window view. Zoom with the wheel in this view, pinch on touchscreens or use the plus and minus buttons to separate nearby locations. **Show IPs** opens the source list. Press Escape or choose **Close map** to return. **Unmapped** includes IPs without coordinates and any overflow counts. **All requests** opens the IP’s retained history across all dates. Locations are approximate and may point to a network provider. The dashboard serves its own [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) country outlines. Run `node deploy/make-map.js` to regenerate the bundled map.

The **Requests** map and table share the same filters. The map counts every match across all pages, grouped by IP. Choose **Both**, **Only good** or **Only bad**. Bad requests include HTTP errors, aborted or dropped requests and WebSocket rejections after a successful upgrade. This describes the outcome and does not establish intent. Green markers show only good requests, red only bad, and amber a mixture. Select a marker and choose **Filter by IP** to narrow the results while keeping the current filters. The request period defaults to 100 days unless you open a specific minute.

**Requests** lists individual requests reaching the game backend. Select a count in **Security** to see matching requests from that source IP during the same minute. Counts in **Connections** open the same minute across event types. Select a path to inspect the timestamp, method, status, duration, body sizes, IP and source port, HTTP and TLS details, selected headers and client information. Search by IP, path substring and HTTP status. **Include routine traffic** shows health checks, normal admin traffic, version polls and lobby heartbeats. WebSocket handshakes and later protocol violations appear separately. Dropped upgrades have no HTTP status. Aborted HTTP requests are marked 499. Sizes reflect the backend before compression and may be partial for interrupted requests. Caddy passes client connection metadata to Hamsti. The dashboard cannot recover paths from before request logging began or see requests stopped upstream.

History, Connections, Security and Requests retain details for 100 days. Connections and Security group matching requests by minute, event, source IP, client labels and lobby code where available. To bound storage during traffic spikes, each summary combines requests beyond 128 distinct groups per minute into an overflow count. Detailed requests are stored separately in `dashboard.sqlite.requests`. Header sets are shared by day. If the buffer or the 16 GiB request database fills, the Requests view reports skipped details since restart. The logs exclude request and response bodies, WebSocket messages, Cookie and Authorization headers. The backend clips paths and selected headers, including User-Agent, removes referrer queries and masks query values except for a short list of numeric pagination fields. These fields are still untrusted and may contain private information. Keep the volume and any backups private.

For local IP lookups, run `./deploy/update-geo.sh` from the repository on the Compose host with the game running. Run it again to refresh the [DB-IP City Lite database](https://db-ip.com/db/download/ip-to-city-lite). The script checks the decompressed file against the publisher’s checksum before replacing `/state/city.mmdb`. The app checks for changes every minute when the dashboard is open. No player addresses are sent to the data provider. If no database is installed, locations appear as unknown.

### Network details

Select an IP on the owner dashboard to see its network operator, autonomous system number (ASN), matching lists and fetch dates. Select **IP data sources** to check all providers.

The **Network breakdown** defaults to **Type → Provider** on the Requests and Security maps. Each network type contains its individual providers in **Treemap**, **Bubble cloud** and **Bars**. Select a type to enlarge it, then choose **All types** to return. Select a provider to filter the map and IP list to that provider within its type. Select it again to clear the provider filter. Hover, focus or tap small shapes for their full label and count.

Within each matching type, an IP counts once under its most specific known provider. Named services such as Google crawler take priority over AWS and Google Cloud ranges, followed by the network operator. The operator alone does not establish which service sent a request. One IP can match multiple types or lists, so their shares can total more than 100%. Percentages use all filtered records with an IP. Switch between unique IPs and request or event counts.

The separate **Providers** view counts each IP once across all types. **ASN operators** groups by network number, **Network types** by broad category, and **Matched lists** by every matching list label. These flat tile and bubble views show up to 48 groups per page. The nested view includes all providers. The browser remembers the chart style. Marker icons show network types. The IP details show all matches. Good and bad still describe request outcomes. Traffic is never blocked based on a network label.

The updater downloads public datasets to the private Compose volume. It never submits visitor IPs. The server applies current ranges to historical records, so reassigned addresses and shared networks can give misleading matches. A missing label means no match in the active feeds. Browser and scanner names in the client column come from untrusted headers.

The [DB-IP ASN Lite](https://db-ip.com/db/download/ip-to-asn-lite) database is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [X4B lists](https://github.com/X4BNet/lists_vpn) include [IPLocate](https://www.iplocate.io/) data under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The updater consolidates adjacent and overlapping ranges separately for each source. A [Blocklist.de](https://www.blocklist.de/en/export.html) match means the IP appeared on its recent reports list. The [Tor exit list](https://check.torproject.org/torbulkexitlist) identifies possible Tor egress. See `admin/networks.js` for crawler, scanner, relay and hosting feeds.

Run from `/opt/hamsti` on the Compose host to refresh manually or install the six-hour schedule.

```sh
docker compose run --rm --no-deps -T game node admin/update-networks.js
install -m 0644 deploy/hamsti-networks.{timer,service} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hamsti-networks.timer
```

The updater validates downloads and keeps the previous copy of a failed feed. Tor and recent reports expire after 24 hours, other lists after seven days. The admin server picks up changes within a minute. Check the last run with `journalctl -u hamsti-networks.service`.

### Owner credentials

The Compose service reads a salted scrypt verifier from `/state/admin.json`. Without it the dashboard is disabled. SQLite data and login sessions live in the same private Docker volume. Use Node 24 for the dashboard. Always use an HTTPS proxy that overwrites X-Real-IP, and keep the backend on loopback. Back up the volume privately.

To provision a new password or rotate an existing one, run the following from the project directory on a trusted machine. The first file is the password. Keep it private. Only the second file goes to the server.

```sh
umask 077
dir=$(mktemp -d "$HOME/hamsti-owner.XXXXXXXX")
node admin/password.js "$dir/owner-password.txt" "$dir/admin.json"
ssh root@194.164.198.230 'cd /opt/hamsti && docker compose exec -T game sh -c "umask 077 && cat > /state/admin.new && mv /state/admin.new /state/admin.json" && docker compose restart game' < "$dir/admin.json"
```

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
