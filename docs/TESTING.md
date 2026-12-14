# Testing on a BUSY Bar and BUSY Bar Emulator

`pnpm test` and `pnpm test:sim` check the logic against recorded TfL data and a mocked bar. They do not cover fonts, layout, memory, Wi-Fi or the real firmware: that needs the runs below. The catalog asks for a test on the latest release firmware, on a BUSY Bar or the official emulator.

## Setup on the Mac

```sh
git pull
nvm use                 # Node 24 from .nvmrc (Node 26 breaks the build)
corepack enable         # uses the pnpm version pinned in package.json
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm test:sim && pnpm build
```

Check the firmware first: `curl -s http://10.0.4.20/api/version` over USB should report an `api_semver` of at least `27.12.0` (the manifest's `api_version`).

### BUSY Bar

```sh
pnpm app:install        # over USB; add --addr <host> [--password <password>] over Wi-Fi
pnpm app:run
pnpm app:stop
```

The bar needs Wi-Fi for TfL data even when installed over USB. If `app:install` reports `UND_ERR_RES_CONTENT_LENGTH_MISMATCH`, the upload usually worked anyway: check the Apps menu, or stage it with `curl -X POST -H 'Content-Type: application/octet-stream' --data-binary @dist/io.github.dylanexton.london_tube.tgz http://10.0.4.20/api/apps/stage`.

### BUSY Bar Emulator

The emulator's CLI is at the `cli` path in `~/Library/Application Support/BUSY Bar Emulator/install.json` (usually `~/.busy-emulator/bin/busy-emulator`). This project was not made by `busy-emulator create`, so trust it once:

```sh
E=~/.busy-emulator/bin/busy-emulator
$E start
$E trust .              # confirm in the emulator's dialog
$E dev --once           # build, install, start; exit code 0 means it runs
$E screenshot --scale 8
$E logs --since-run
$E press ok             # also: start, back; see `$E help press` for the wheel and long presses
$E settings set test_mode=true --restart
$E stop
```

Oldest supported firmware: `$E firmware use 1.3.1`, `$E dev --once`, wait a few seconds, `$E logs --since-run`, then `$E firmware use latest`.

## Scenarios

Unless stated otherwise, start from a fresh install (`pnpm app:uninstall` first clears the stored station and favourites but keeps settings) and Wi-Fi connected. "Board" means the departure display; "menu" means after pressing OK.

| # | Steps | Expected |
| --- | --- | --- |
| 1 | Launch the app | `London Tube / Loading...`, then `Earl's Court W / Loading...`, then two amber rows such as `1. Wimbledon 3 m` / `2. Richmond 7 m`. No blank flash between screens. Long destinations scroll slowly inside their column; the time column never moves. |
| 2 | Wait | Every 5 s the rows advance (`2.`/`3.`, then `3.`/`4.`, ...) and wrap back to `1.`/`2.`. Times update about every 30 s. `due` for trains under a minute away. |
| 3 | Turn the wheel both ways | Pages step forwards and back immediately; automatic paging resumes 5 s after the last turn. |
| 4 | OK | Menu: top row `Menu` with `1/4` on the right, bottom row `Line: District`. Wheel moves through `Station: Earl's Court`, `Direction: Westbound`, `Save as favourite`. |
| 5 | Menu > Line > Northern | Station list titled `Northern`, starting at `Angel`, position `1/52`. |
| 6 | In the Northern list press Start repeatedly | Jumps to the first station of each letter: `Balham`, `Camden Town`, ... and wraps back to `Angel`. |
| 7 | Choose Battersea Power Station | Direction list titled `Battersea Power Station`: `All directions`, `Northbound`, `Southbound`. Choose `Northbound`. |
| 8 | Back on the board | `Battersea Power Station N / Loading...`, then rows labelled `Northbound` (TfL gives no destination for trains that turn round at a terminus). |
| 9 | Menu > Line > Circle > Edgware Road (Circle Line) > All directions | Trains are listed (by direction where they turn round here); no endless `No trains`. |
| 10 | Menu > Line > Waterloo & City > Bank > Westbound | Trains to Waterloo, or `No trains` outside its operating hours (it does not run late evenings or Sundays). |
| 11 | Menu > Line > Northern > Nine Elms | Station is present (it was missing in the old app). |
| 12 | Menu > Direction only | Opens the direction list for the current station with the current direction selected. Back returns to the menu without changing anything. |
| 13 | On the board, hold OK | `Saved`, then back to the board. Hold OK again: `Already saved`. |
| 14 | Save five different favourites, then a sixth | `Saved, oldest removed`. Menu shows `Favourites (5)`. |
| 15 | On the board, press Start repeatedly | Cycles through favourites; each shows its station name while loading. With none saved: `No favourites yet`. |
| 16 | Menu > Favourites, hold OK on one | `Deleted`; the list shrinks. Deleting the last returns to the menu. |
| 17 | Quit (Back on the board), relaunch | The last chosen station, direction and favourites are kept. |
| 18 | Back on the board | App quits at once and the bar takes the screen back. Run `pnpm app:run` again: it starts cleanly. |
| 19 | Turn Wi-Fi off on the bar while the board shows trains | Last trains stay on screen; with no data yet, `Can't reach TfL, retrying`. Logs (`console.error`) show retries at growing intervals, not a tight loop. Turn Wi-Fi on: trains return within 2 minutes at most. |
| 20 | Settings screen: Hold first train on, relaunch | The top row stays on train 1; only the bottom row cycles. |
| 21 | Settings: Page time 2, Refresh 15, relaunch | Pages change every 2 s; data refreshes every 15 s. |
| 22 | Settings: Text colour (web UI) e.g. `#00FF00`, relaunch | All text green; menu title rows dimmer. |
| 23 | Settings: Sample data on, Wi-Fi off, relaunch | Sample trains (Upminster, Edgware Road (Circle Line), ...) without errors. Turn it off again afterwards. |
| 24 | Late at night or a line with a closure | `No trains` under the station name; the direction list still offers every direction of the line. |
| 25 | Leave it running for 30+ minutes | No crash or out-of-memory in the logs; the board keeps updating. |
| 26 | Busiest responses: Central > Liverpool Street > All directions, then Northern > King's Cross St. Pancras > All directions; open and close the menu a few times | Trains shown, no out-of-memory. TfL sends up to ~20 KB here. The app uses the default 128 KiB heap; if it runs out of memory, add `"heap_size_kib": 256` to `src/appmeta/manifest.json` (the old ticker used 256) and note it in the changelog. |

Upgrading from the old `app.dylan_exton.tfl-ticker` build: that is a different app id, so both can be installed; uninstall the old one.

## Screenshots for the catalog

Capture PNGs at exactly 72x16 (the catalog rejects scaled images) into `screenshots/`, named as in [screenshots/README.md](../screenshots/README.md):

- Emulator: `$E screenshot --out screenshots/1-board.png` without `--scale` (or `--scale 1`) gives 72x16; use `--scale 8` only for checking by eye.
- BUSY Bar: `GET http://10.0.4.20/api/screen?display=0` returns base64 raw pixels (72x16, 3 bytes each, BGR), not a BMP. Convert, for example:

```sh
curl -s 'http://10.0.4.20/api/screen?display=0' | python3 -c "import sys,base64,struct,zlib;d=base64.b64decode(sys.stdin.read());rows=b''.join(b'\0'+bytes(c for i in range(72) for c in d[(y*72+i)*3:(y*72+i)*3+3][::-1]) for y in range(16));c=lambda t,b:struct.pack('>I',len(b))+t+b+struct.pack('>I',zlib.crc32(t+b));sys.stdout.buffer.write(b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',72,16,8,2,0,0,0))+c(b'IDAT',zlib.compress(rows))+c(b'IEND',b''))" > screenshots/1-board.png
```

Then check `file screenshots/*.png` reports `72 x 16`, commit them, push, and put that commit's SHA in `docs/catalog-manifest.yml`.

## Submitting to the catalog

1. Run every scenario above that you can, on the latest release firmware.
2. Commit the screenshots and push to `github.com/DylanExton/bb-london-tube` (public).
3. Fork `busy-app/busy-apps-catalog`, copy `docs/catalog-manifest.yml` to `applications/io.github.dylanexton.london_tube/manifest.yml`, fill in `commit_sha`, and open a pull request changing only that file. Fill in the template yourself (authorship, device testing and AI-assistance declarations).
