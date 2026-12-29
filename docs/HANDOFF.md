# HANDOFF — MMI Virtual Factory

> Catatan serah terima antar sesi AI. **Perbarui file ini setiap selesai task dan sebelum limit habis.**
> Baca juga: `README.md` (cara run & arsitektur) dan memory Claude di
> `~/.claude/projects/-Users-boo-Github-project-web-mmivirtualfactory/memory/`.

## Status terakhir — 2026-12-29, night (Claude, realistic look on ALL floors)

User: "oke kerjakan dulu point 2 ya" = finish the realistic version (more characters, workers with helmets,
all floors, relaxed walking). **Open with `?realistic`**; without it the app keeps the old look.
Details and rebuild steps: `docs/RENDERING.md`, "Realistic look (preview)".

- People: 12 finished characters, picked at check-in by portrait (`ui/Creator.tsx`, `profile.ts`: `CHARACTERS`,
  optional `look.character`, so **the server must be restarted/rebuilt**). Guides: hijab, lab, helmeted worker, jacket.
- Walking is a stroll (1.9 m/s); Shift, right trigger or a far-pulled joystick runs (4.2 m/s).
- Rooms: `floors/Real{Annex,Lab,Plant,Roof,Props}.tsx`, `realParts.tsx`, `realWarehouse.tsx`, `three/Props.tsx`;
  files in `public/{characters,props,surfaces,lightmaps}`; tools `characters.mjs`, `props.mjs`, `surfaces.mjs`.
- Same plan, collision and main objects as before. Small invented details, not taken from the real factory: wall lamps
  by the roof lift, touch screens and stack lights on the machines, pipe route, lift cabin, hanging lamps
  in the owner's room, ceiling and column layout.
- The city around the roof is a stock photo of Johannesburg, a stand-in until the user sends a photo.
- Things that would hide the guest from the lower camera step aside: floor-3 racks and filling/capping machines,
  the north lab bench, the mezzanine sign by the floor-2 lift (that one in both looks).
- Found and fixed on the way (both looks): the lobby's live floor reflection kept rendering in the warehouse and
  even in the light tier (drei shows the mesh again every frame), so it is now unmounted there. Warehouse
  39 -> 60 fps. In the production build the server's CSP blocked the textures inside `public/props/*.glb`
  (invisible in dev); `three/Props.tsx` now loads them as plain images. The CSP itself is unchanged.
- Checks: typecheck of all packages; tests 26 + 21 + 7 = 54 pass (2 new for the characters); web and server build.
  Production build on :2690 in Chrome with `?realistic`: check-in with a picked person, lift to all floors, no
  console errors. Dev app: two guests, corridor and warehouse and back. Harness: sitting at owner, lab and
  roof tables, portrait phone view, the standard look on every floor.
- Speed on this Mac with 6 people: floors 2, 3 and warehouse 60 fps, lobby 57, roof 58 (the quality controller lowers
  the resolution a little in the lobby and on the roof). Phone emulation (4x CPU throttle,
  GPU not throttled): 59-60 fps on every floor.
- NOT tested: real phones, Safari, Firefox, a video meeting in the realistic look, many visitors at once.
- App state: STOPPED (servers, Postgres container and Docker Desktop were started for QA only).
- Waiting for the user: contents of rooms 101-106; photos of factory and uniforms (no MMI logo on clothes yet);
  which invented lobby items to remove (monitors, phone, brochures, vase, pots, extinguisher, CCTV, rugs, ceiling
  strips, chair shape, window view, TV content); whether to commit. Nothing is committed.

## Earlier — 2026-12-29, later (Claude, realistic look PREVIEW of the lobby)

User asked for avatars and building "more realistic, like GTA V", and approved ("ya lanjut") a sample:
the lobby with 3 characters (male guest, lab staff, receptionist with hijab), free downloads from Microsoft
Rocketbox (MIT) and Poly Haven (CC0), old avatars kept until they approve.
**Open with `?realistic`**: `http://127.0.0.1:5390/?realistic`. Without it the app looks as before.
Details, sources and rebuild steps: `docs/RENDERING.md`, section "Realistic look (preview)".

- New: `three/{realistic.ts,Human.tsx,SelfEnvironment.tsx}`, `three/floors/LobbyDetails.tsx`,
  `public/characters/` (4.4 MB), `public/surfaces/` (0.5 MB), `public/lightmaps/lobby-*.webp`,
  `apps/web/tools/{characters,surfaces}.mjs`. The downloaded originals are NOT in the repo.
- Changed: `Avatar.tsx` (chooses block or realistic person), `Lobby.tsx`, `LobbyAnnex.tsx`, `Building.tsx`,
  `surfaces.tsx` (`photo-*` kinds), `foliage.tsx` (`ovate` leaves), `lightmap.ts` + `bake.tsx` + `vite.config.ts`
  (zone `lobby`, area lights), `WorldScene.tsx`, `Creator.tsx`.
- Limits of the sample: every look maps to one of 3 characters (other check-in choices have no effect);
  women always get the hijab character; floors 2-4, corridor and warehouse keep their current rooms.
- Checks: typecheck, 52 tests, web build pass. Real app in Chrome: check-in, run, idle, corridor, warehouse,
  lift to floors 2-4, second guest. Sitting and waving checked in a harness. 60 fps with 6 people at 1.75 DPR
  and in a phone emulation (4x CPU throttle; its GPU is not throttled). Not tested: real phones, Safari, Firefox.
- Next, if approved: 10-12 characters and a new check-in picker, then floors 2-4. Ask for photos of the real
  factory and uniforms. App state: STOPPED. Nothing committed.

## Earlier — 2026-12-29 (Claude, 11 rendering techniques DONE)

No active request. User asked for skeleton animation, texture/normal mapping, sky dome, camera
projection, parallax, alpha cutout, sprite animation, light baking, shadow mapping and planar
reflection; the placement table was approved ("ya lanjut", "lanjut sampai selesai").
**Read `docs/RENDERING.md`** for where each one lives, the rules, and how to re-bake light.
App state: STOPPED (dev server, Postgres container and Docker Desktop were started for QA only).
Changes are uncommitted, together with the 2026-11-29 meeting work.

- New: `three/{surfaces,foliage,sprites,projections,sky,KeyLight,SkinnedRig}.tsx`, `three/lightmap.ts`,
  `three/lightmaps.json`, `public/lightmaps/*.webp` (6 files, ~270 KB), `bake.html`, `src/bake.tsx`,
  dev-only `lightmapSink` plugin in `vite.config.ts`, devDependency `three-mesh-bvh` (bake tool only).
- Changed: `StaticBatch.tsx` (merges shared textures; `prepare` pass: baked light, metric UVs, shadow
  flags; `TOGGLED`), `Avatar.tsx` (parts tagged for the skeleton; looks unchanged), all floors, `WorldScene.tsx`.
- Camera changes the user has been told about: the rooftop camera is lower (sky was never in view
  before) and the camera comes down to eye level inside the floor-2 corridor.
- Also fixed: the service door opened onto a solid panel and closed on the follow camera (now a real
  opening that shows the corridor); lift interior glow was behind the wall on floors 2–4; hair
  poked through the hard hat; mezzanine sign was cut by the wall.
- Checks: typecheck clean; tests 24 + 21 + 7 = 52 pass; web build OK. Real app walked end to end in
  Chrome (check-in, lift to all floors, corridor, warehouse). Every floor 60 fps at 1.75 DPR on this
  Mac, and 60 fps in a phone emulation with 4× CPU throttle (the GPU is not throttled there).
- Not verified: real phones, Safari/Firefox. Rooms 101–106 still wait for the user's description.

## Earlier — 2026-11-29 (Claude, Zoom-style meeting from Ghostel M27 DONE)

No active request. User: "ada update fitur tentang fitur zoom pada ghostel, kamu ikuti yaa fitur
bagian zoom nya". Ported Ghostel M27 (`.kiro/specs/m27-zoom-meeting`, read-only reference).
App state: STOPPED — dev servers and the Postgres container were started only for tests/QA and
stopped again (`docker compose stop`; data kept). Note: `pnpm` is not on PATH in this shell; use
`corepack pnpm …` (for `pnpm dev`, whose script calls bare `pnpm`, a shim made with
`corepack enable --install-directory <dir> pnpm` was put first on PATH).

- Protocol (`packages/shared/src/protocol.ts`): client `call_chat {text}`, server `call_chat {msg}`,
  ErrorCode `call_chat`.
- Server (`apps/server/src/realtime/hub.ts`): `onCallChat` — not seated → error `call_chat`
  (nothing delivered); text via `validateChat`; shared per-guest bucket (`takeChatToken`, refactored
  out of `onChat`); sent only to `callMembers(floor, table)`; never stored, never a bubble. Test in
  `apps/server/test/meetings.test.ts` (members only; standing guest / other table get nothing;
  not-seated refused; invalid text; rate limit).
- Client (`apps/web/src/net/presence.ts`): `callChat` in the snapshot (max 200), `sendCallChat`;
  emptied when the call ends or changes table, on welcome and on reconnect.
- `apps/web/src/ui/MeetingView.tsx` rewritten Zoom-style (dark): top bar (title, count, status,
  phone Leave), 16:9 gallery (`data-count` 1–9), presentation fills the main area with a filmstrip
  above, bottom toolbar (Mute/Unmute, Start/Stop Video | Participants, Chat + unread badge, Present
  controls via `PresentControls toolbar`, Sound, Factory fold | red Leave), sidebar Chat ("To:
  Everyone"; Esc leaves the field only) or Participants (host marked). Host present requests,
  errors and device hints kept. The tree keeps one shape folded/unfolded so the Stage never remounts
  (verified: slide page 2 survives fold/unfold; mini stage while folded).
- `apps/web/src/ui/Factory.tsx`: fold state lifted (`meetingFolded`, reset per meeting). While full
  screen: HUD, hint, floor chat, joystick/action button hidden; E/Space don't stand you up;
  `WorldScene paused` → Canvas `frameloop="never"`.
- `apps/web/src/styles.css`: old light meeting block replaced by `.zm` rules (#1a1a1a/#242424,
  green #23d959, red #e5383b, blue #0e72ed). Phones (≤820px or short landscape): Leave top right,
  status dot only, Sound hidden, six toolbar buttons share the width, sidebar as full sheet, 3 tiles
  stacked. Hover styles only for `(hover: hover)`.
- `apps/web/src/i18n.tsx`: Zoom strings ID/EN (Bisukan/Mute, Mulai Video/Start Video, Peserta,
  Chat meeting, Keluar/Leave, Pabrik/Factory, Ke: Semua/To: Everyone …).
- QA (headed Playwright; scripts in the session scratchpad `qa-zoom.mjs`, `qa-present.mjs`): two
  seated guests chat (unread badge 1); standing guest sees nothing; Esc/E/Space keep you seated;
  participants; fold/unfold; phone gallery/chat/folded/top Leave; chat empty after re-sitting; PDF
  slides with filmstrip + folded mini stage. Screenshots looked at.
- Checks: typecheck clean; tests 24 shared + 21 server + 7 web = 52 pass; web build OK.
- Not verified: real phones, real cameras/mics with other people.

## Earlier — 2026-11-26 (Standard `.gitignore` updated)

No active request. Latest completed: updated `.gitignore` to a comprehensive standard template
for this Node.js / TypeScript / pnpm / Vite / Vitest / Playwright monorepo + Python/Swift report
scripts and macOS/IDE environments.

- Requested outcome: update `.gitignore` to follow standard conventions ("buatkan gitignore sesuai standart ya").
- Changes (`/.gitignore`): organized into standard sections covering Node/pnpm/yarn dependencies
  (`node_modules/`, `.pnpm-store/`, `.pnp*`), build/bundler/TS caches (`dist/`, `dist-ssr/`,
  `build/`, `out/`, `output/`, `*.tsbuildinfo`, `.vite/`, `.cache/`, `.eslintcache`, `*.tgz`),
  testing/coverage/Playwright (`coverage/`, `*.lcov`, `.nyc_output/`, `.vitest/`,
  `playwright-report/`, `blob-report/`, `test-results/`, `playwright/.cache/`), environment &
  secrets (`.env`, `.env.*`, `!.env.example`, `*.pem`, `*.key`), logs/PIDs/temp (`logs/`, `*.log`,
  debug logs, `pids/`, `*.pid*`, `tmp/`, `temp/`), Python/Swift report tooling (`__pycache__/`,
  `*.py[cod]`, `.venv/`, `venv/`, `.build/`, `*.dSYM/`), OS metadata (macOS/Windows/Linux), and
  IDE/editor files (`.idea/`, `.vscode/*` keeping shared config JSONs, `*.sw?`, `*~`).
- Verification: read `/.gitignore` and verified against the workspace tree (`ls -la`, `find`). No
  source or tracked asset files are ignored; generated directories (`node_modules/`, `.pnpm-store/`,
  `dist/`, `output/`, `tmp/`, `.env`) are covered. Git was not initialized (per `AGENTS.md`).
- Runtime / pending work / blockers: no build or server restart needed; runtime left untouched.

## Earlier — 2026-11-24 (Codex, technology report presented as chat tables)

User requested displaying the technology report directly in the conversation as tables.
Completed a chat presentation of the existing report: software stack, recurring services,
monthly/annual infrastructure costs and prototype options. No labor or maintenance service
fees included. Figures retain the report's IDR17,000/USD planning conversion, separate
optional domain cost and IDR50,000/month storage contingency. Reused the official prices
already checked on this date; no new purchases or technical recommendations implemented.
No artifact regeneration, app changes, tests, builds, deployment or server restart needed.
Runtime left untouched; no pending work for this formatting request. The PDF below remains valid.

## Earlier — 2026-11-24 (Codex, technology requirements report completed)

User requested a report covering technology requirements only, excluding development
work. Delivered a four-page Indonesian stakeholder PDF:
`output/pdf/MMI-Laporan-Kebutuhan-Teknologi.pdf`.

- Includes current software stack, proposed deployment/media architecture, initial VPS
  specifications, DNS/HTTPS, coturn, database backups, monitoring, recurring subscriptions,
  local/online prototype scenarios, monthly/yearly budgets and pre-launch verification needs.
  Excludes all development/design/deployment labor and maintenance service fees.
- Official pricing rechecked on 2026-11-24: DigitalOcean VPS USD24/48 for application,
  USD12 for coturn; daily VPS backup 30%; Porkbun .com USD11.81/year; Cloudflare R2
  Standard free allowance 10GB-month then USD0.015/GB-month plus operations; free DNS/CDN
  and Let's Encrypt TLS. Clickable source links appear in the PDF.
- Uses planning conversion IDR17,000/USD, not a live FX rate. Base infrastructure:
  IDR784,400/month; larger application VPS: IDR1,314,800/month. Both include IDR50,000
  storage contingency (budget allowance, not a provider package). Domain IDR200,770/year
  separately when needed; no additional registration cost assumed for an existing subdomain.
  Twelve-month service estimates including a new domain: IDR9,613,570 / IDR15,978,370.
  Suggested budgets: IDR1m / IDR1.5m monthly plus domain rounded to IDR201k annually,
  yielding IDR12,201,000 / IDR18,201,000 yearly. Excludes tax, FX/payment charges and overages.
- Capacity 20–50 concurrent visitors is an unverified load-test target, not guaranteed.
  Current table seats remain 3–4. Documents the in-memory realtime state and temporary
  PDFs, restart behavior, and additional work needed for multiple application instances.
- Reproducible source: `docs/reports/build_technology_report.py` (ReportLab), plus native
  macOS PDFKit QA helper `docs/reports/render_report.swift`.
  Build: `PYTHONPATH=/private/tmp/mmivf-report-deps python3 docs/reports/build_technology_report.py`.
  Temp Python dependencies were downloaded as wheels using curl and extracted under
  `/private/tmp/mmivf-report-deps`; initial pip networking failed. App dependencies unchanged.
  ReportLab 4.4.7 is compatible with system Python 3.9; latest ReportLab was not.
- Checks: PDF generated successfully; all four pages rendered via PDFKit and individually
  visually inspected (no clipping/overlap); extracted text confirmed four pages and all six
  monthly/yearly budget totals. Arithmetic assertions passed. QA page images/text removed
  after inspection. No app tests/builds needed or run for this document-only task.
- No application changes, purchases, deployment or server restart. Runtime left untouched;
  last verified startup is recorded below. No remaining work for this report request.

## Earlier — 2026-11-24 (Codex, prototype and launch cost estimate)

User requested total project costs for prototype/launch and required subscriptions.
Completed a planning estimate based on README, current meeting/client/configuration code,
and official provider pricing checked online. No purchase or deployment was requested.

- Development estimates (our planning judgment, not vendor quotes or actual historical spend):
  from-scratch prototype IDR 15–25m; additional launch work IDR 20–35m; cumulative
  from-scratch prototype + launch IDR 35–60m. For the existing codebase, provisional
  remaining launch work IDR 8–20m, subject to acceptance criteria and production QA.
- Assumptions: existing four-floor browser-based 3D world, avatars/presence/chat,
  table meetings and screen/PDF presentations. Initial planning target 20–50 concurrent
  visitors, current 3–4-seat tables; this capacity has NOT been load-tested or promised.
  Excludes new large-scale conferencing, recording, photorealistic remodelling, admin/CRM,
  new AI features and marketing. Development ranges exclude hosting and ongoing support.
- Operating budget: IDR 0.8–1.5m/month infrastructure; optional contracted maintenance
  IDR 1–3m/month. Local prototype requires no new hosting subscription. Suggested example:
  IDR 45m development + 12 × (IDR 1m infrastructure + IDR 1.5m maintenance) = IDR 75m
  first year; existing-code launch example IDR 12m + same operating costs = IDR 42m.
  Figures exclude tax/FX fees and extra features; USD conversion assumes IDR 17,000,
  explicitly a budgeting rate, not a checked live exchange rate.
- Official references: https://www.digitalocean.com/pricing/droplets (Basic 2vCPU/4GiB
  USD24/month; 4vCPU/8GiB USD48; optional separate coturn VPS 1vCPU/2GiB USD12);
  https://docs.digitalocean.com/products/backups/details/pricing/ (daily backup 30%);
  https://porkbun.com/products/domains (.com USD11.81/year, nonpremium);
  https://www.cloudflare.com/plans/free/ (free DNS/CDN plan).
- Current TURN integration supports coturn HMAC credentials (`http/turn.ts`, config).
  Managed Cloudflare TURN is an alternative, NOT already integrated: credential API
  adaptation would be required (https://developers.cloudflare.com/realtime/turn/generate-credentials/).
  Pricing checked: 1,000GB/month free then USD0.05/GB
  (https://developers.cloudflare.com/realtime/turn/faq/). Do not double-count managed TURN
  and a coturn VPS. Media traffic above included transfer quotas may increase costs.
- No Zoom subscription required by the current native WebRTC implementation. PostgreSQL
  may initially share the application VPS; budget server backup plus separate database
  exports/restore verification. Paid managed DB, AI APIs and GPU hosting are not required
  by the current architecture. Production reliability, capacity and real-device QA remain
  launch work; prior emulation results do not establish all-device compatibility.
- Checks performed: documentation/code inspection and provider pricing research only.
  No tests/builds, purchases, source changes, server restart or deployment. No pending work
  for this estimate; runtime left untouched (last verified running in the entry below).

## Earlier — 2026-11-24 (Codex, local servers started)

User requested starting the servers to use the app. Completed: PostgreSQL, backend,
and frontend are running. This request supersedes the earlier stopped-state instruction.

- Started PostgreSQL with `docker compose up -d --wait postgres`; container
  `mmivf-postgres-1` is healthy on 127.0.0.1:5590. The initial `pnpm db:up` wrapper
  could not access the Docker socket; the direct Docker Compose command succeeded.
- Started `pnpm dev` in retained exec session **58308**. Frontend listener PID **42377**
  on 127.0.0.1:5390; backend listener PID **42378** on 127.0.0.1:2690.
  These are snapshots: re-check process identity before stopping any saved PID.
- Checks: frontend GET `/` returned HTTP 200; backend GET `/api/health` and the
  same endpoint through the frontend proxy both returned `{"ok":true}`. Docker
  Compose confirmed healthy PostgreSQL; `lsof` confirmed both app listeners.
- No implementation changes, tests, or builds needed for this runtime-only task.
  Browser interactions were not re-tested. No blockers or pending startup work.
  Keep the servers running; open http://127.0.0.1:5390/. No restart required.

## Earlier — 2026-11-23 (Claude, performance / smooth on all devices DONE)

No active request. Latest completed: "buat apps ini lebih smooth ya waktu dipakai agar bisa dipakai
di semua device". App state: STOPPED — server (:2690) and web (:5390) not running, and the
Postgres container `mmivf-postgres-1` was stopped with `docker compose stop` at the user's request
(data kept). To run again: `docker compose up -d` then `pnpm dev`.

### Performance pass — 2026-11-23
Measured (headed Playwright, rAF frame times + WebGL draw-call counter; script in session
scratchpad `perf.mjs`): the lobby was the outlier — ~1,220 draw calls/frame and ~31 fps on a
1600×900 laptop window; other floors were already ~60. Lobby is GPU fill-bound (a 640×360 canvas
ran 60 fps), so pixels shaded and per-pixel light count matter most.

Changes (look unchanged; verified by side-by-side screenshots with `?nobatch`, `?quality=0`):
- `apps/web/src/three/StaticBatch.tsx` (new): `StaticBatch` merges static plain meshes (opaque,
  untextured Standard/Basic/Physical) per material *and* per 10 m cell, pivot at the batch centre
  (keeps frustum culling + front-to-back sorting). Originals stay mounted but hidden. Objects mutated
  at runtime carry `userData={LIVE}`: never merged; their static children become a sub-batch parented
  to them. **Any new ref-animated/visibility-toggled object inside a floor or Avatar MUST get
  `userData={LIVE}`**, otherwise it freezes. `?nobatch` disables batching for debugging.
  Also `Reveal`: renders children (incl. lights) only while a selfPos predicate holds, precompiling
  that light setup's shaders after 1.2 s.
- Floors + Elevator wrapped in `StaticBatch` in `WorldScene` (`Environment` is now `memo`, batch
  keyed by floor+lang). Avatar parts batched (legs/arms LIVE; re-keyed by look/seated/seatHeight).
- Lobby annex: corridor + warehouse (7 point lights!) wrapped in `Reveal` — only while z < −7.6 and
  |x − door| < 6 (door starts opening at 2.8 m). Before, those lights were paid by every lobby pixel.
- `apps/web/src/three/quality.tsx` (new): replaces drei PerformanceMonitor. Ladder: DPR max
  (1.75 desktop / 1.5 touch, phones start ≤1.25) → steps of 0.25 to 1× → tier "low" (lobby live
  floor reflection swapped for the same marble without reflection) → 0.85/0.72/0.6×. 1 s windows,
  2.5 s warm-up, down < 48 fps, up after 4 windows ≥ 57; a level found slow isn't retried on that
  floor; if two steps down bring no gain (30 Hz cap / battery saver / CPU bound) it reverts and
  locks. Canvas `dpr` comes from this store (R3F re-applies the prop on every render). `?quality=N`
  pins a level.
- Lobby `MarbleFloor`: both floor variants mounted, toggled by tier, shaders precompiled.
- `nametags.tsx`: tag sizes via ResizeObserver (no per-frame offsetWidth layout), style writes only
  on change.

Results after (settled): desktop lobby 60 fps (draws ~460, at 1× DPR), lab 52–60, plant/roof 60.
Mobile emulation (390×844 @3×, CPU throttled 4×): all floors 55–60 fps. Annex walkthrough
(door → corridor → gudang → back) verified visually. Typecheck clean, 51 tests pass, web build OK.
Not verified on real phones (only emulation) — worth a check on a low-end Android / iPhone.

## Earlier — 2026-11-22 (Claude, cover banner DONE)

Latest completed then: app cover banner. App state: STOPPED (I started `pnpm dev`
only to capture scenes, then stopped it; no listeners on :2690/:5390).

### Cover banner — 2026-11-22
- Output: `docs/branding/cover-banner.png` (1920×1080) and `docs/branding/cover-banner-social.png`
  (1200×630, link preview / social). Shown at the top of `README.md`.
- Source (re-renderable): `docs/branding/source/banner.html` (1rem = 1% of canvas height, so one
  layout serves both sizes), Nunito woff2 copies in `source/fonts/`, logo copy, and real in-app
  captures in `source/shots/` (lobby, lab, production, rooftop; 3200×1800, HUD hidden, three
  guests Ayu/Bima/Citra with random looks). Render: `node docs/branding/source/render-banner.mjs
  <path to a package.json that can resolve @playwright/test>` (Playwright is not a repo dependency;
  the Ghostel install was used read-only).
- Capture script lives in the session scratchpad (`banner-shots.mjs`); 3 WebGL windows at 2× DPR
  crashed the browser on the 3rd floor, so only the shooting window uses 2×.
- Design: brand greens #2E4600/#435C10 + amber #FBBC34, Nunito 600/800/900, tilted screenshot
  collage with floor labels (1, 2, 3, R), "Maklon kosmetik · Dari ide sampai produk" ribbon, four
  feature chips. Copy is Indonesian.

## Earlier — 2026-11-22 (Claude, Ghostel MEETING features ported — DONE)

No active request. User asked to apply Ghostel's features, then narrowed it: "fitur fitur seperti
meeting nya saja" and "jangan merubah design nya" (only meeting features; keep the existing look).
Implemented, tested (51 tests: 24 shared + 20 server + 7 web), typecheck + web/server builds pass,
verified in a two-browser headed Playwright run. App state: STOPPED again (I started `pnpm dev`
only for QA, then stopped it; `lsof` shows no listeners on :2690/:5390), honouring the note below.

### Ghostel meeting features ported to table meetings — 2026-11-22
Already present before (no change): seated table calls, tiles, mic/cam, speaking tile glow, fold.
Added (Ghostel had these for its rooms; adapted to MMIVF's tables):
- HOST MODEL (MMIVF tables have no owner): `CallState.host` = member with the lowest
  `Connection.seatedAt` (monotonic `seatSeq`). Host presents directly; others send
  `present_request` → host sees `present_requests` and answers `present_decide` (Izinkan / Nanti
  dulu). Host rights pass on when the host stands/leaves (`sendRequests` re-run). A requester who
  becomes host is filtered out of the list.
- PRESENTATIONS (`apps/server/src/realtime/hub.ts`, key `${floor}#${table}`): modes screen | pdf;
  `presentation` messages go to seated members only; standing/disconnect ends own presentation
  (`leavePresentations`). Screen share is now only accepted from the approved screen presenter
  (`setMedia` replies `screen_busy`, which the client already handles by stopping capture) — this
  replaced the old first-come screen rule; `meetings.test.ts` updated accordingly.
- PDF SLIDES: `apps/server/src/http/slides.ts` — POST/GET `/api/tables/:floor/:table/slides[/:token]`
  (raw body ≤ 10 MB, `%PDF-` signature check, 6 uploads/min/guest, memory only, deleted with the
  presentation, download only while seated there, sandbox CSP + attachment). Client renders with
  `pdfjs-dist@6.5.438` (same version as Ghostel), lazy-loaded; `apps/web/vite.config.ts` gained
  Ghostel's `pdfStandardFonts` plugin (serves/emits `/pdfjs/standard_fonts/`). Presenter turns pages
  (`present_page`) for everyone.
- TAB AUDIO: `call.ts` requests `audio: SCREEN_AUDIO` with getDisplayMedia, sends it as a
  `screenAudio` sender in the screen's own stream; receivers route an audio track belonging to a
  media stream away from the voice element; viewers get mute + volume slider (`ScreenSound`).
- UI (`apps/web/src/ui/Presentation.tsx` new; `MeetingView.tsx`): stage inside the existing
  `.meeting-screen` box; "🖥 Presentasi / Minta presentasi" menu replaces the old share-screen
  button; host request strip; "🎙 n terhubung" pill (reuses `.meeting-count`); "· Host" tile label.
  Folded meeting keeps the stage as a thumbnail. CSS appended at the end of `styles.css` only.
- 3D: the owner meeting room's wall screen (`StageScreen` in `Lab.tsx`) mirrors the stage (<video>
  or slide <canvas>) while seated at table "owner" on floor 2. Speaking members' DOM nametags get
  `nametag--speaking` (WorldScene `speaking` prop).
- TURN: `TURN_URLS`/`TURN_SECRET`/`TURN_TTL_SECONDS` (`config.ts`, `http/turn.ts`) → `/api/voice`
  appends short-lived HMAC credentials (coturn use-auth-secret). Documented in `.env.example`/README.
- BUGS FOUND IN QA AND FIXED (note: the first one exists in Ghostel's code too):
  1. pdf.js 6 `PDFDocumentProxy` has no `destroy()` → effect cleanup threw and React unmounted the
     whole app (blank page) when folding. Now destroyed via the loading task, never throws.
  2. Fold/unfold remounted the stage → presenter re-sent page 1 to everyone. Stage now stays in one
     tree slot; page count is announced once per file (`pagesKnown` ref).
  3. 3D TV stayed black for screen shares: StrictMode's extra cleanup disposed a memoised
     VideoTexture (r187 dispose cancels its frame callback). Texture now created+disposed in one effect.
  4. Class-name clash: `.stage-canvas` is the main R3F canvas (absolute, inset 0) → renamed the
     slide canvas to `.slide-canvas`.
- Tests: `apps/server/test/meetings.test.ts` + "lets the host present, others ask and the host
  decide" (requests, approvals, upload 403/415/204, seated-only download, page turns, stop deletes
  slides), "ends a presentation when the presenter stands, and hands host rights on", "TURN relay
  credentials". `helpers.startServer(overrides, configPatch)` takes a Config patch.
- QA: scratchpad `meeting-qa.mjs` (fake media flags + injected tab tone), shots m1–m5 reviewed:
  request strip, slides p.2 on stage AND room TV, folded thumbnail keeps page 2, viewer sees live
  screen + "sound yes" + volume slider, speaking nametag glow, "1 terhubung". No page errors.
- Not ported (out of the narrowed scope): rooms behind numbered doors, games, music, candy hunt,
  mirror, night desk, LAN dev script.

## Earlier status — 2026-11-16 (Codex, local application stopped successfully)

The user requested stopping the server again. Stopped the owned `pnpm dev` exec session 73800
with Ctrl+C. Verified that neither :2690 nor :5390 has a listening process and that the previously
observed frontend/backend PIDs 20577 and 20601 no longer exist. The app is stopped. Do not start
or restart it until the user asks. PostgreSQL/container state was not changed.

### Stop local application successfully — 2026-11-16
- Sent Ctrl+C to retained dev session 73800; the command exited with code 130 (SIGINT).
- Checked `lsof -nP -iTCP:2690 -iTCP:5390 -sTCP:LISTEN`: no listeners. Checked the previous
  frontend/backend PIDs with `ps`: neither process exists.
- No application source changes, tests or builds were needed. No work remains for this stop request.

### Previous startup — superseded by the stop request above

The user explicitly asked to start the app again and then said to continue. This supersedes the
earlier stop request. Both application ports were free before startup; PostgreSQL was already
healthy. Started `pnpm dev` successfully. The app is running at http://127.0.0.1:5390/ with backend
http://127.0.0.1:2690 at that time. This session has now been stopped as requested above.

### Start local application again — 2026-11-16
- Checked project listeners before startup: no listeners on :2690 or :5390, so no duplicate dev
  server was started. `docker compose ps` showed `mmivf-postgres-1` healthy on 127.0.0.1:5590.
- Launched `pnpm dev` in retained exec session 73800. Vite reported ready, and the backend
  reported ready on :2690. Observed Vite PID 20577 and backend PID 20601; re-check before any
  later process action because watcher children can change.
- Verification: frontend GET / returned HTTP 200; backend GET /api/health returned
  `{"ok":true}`; frontend-proxied GET /api/health also returned `{"ok":true}`. Both ports were
  confirmed listening. No application source changed; no tests or builds were needed or run.
- No remaining work for this startup request. Prior feature work and historical stop attempt follow.

### Earlier stop request — superseded by the restart authorization above

User previously requested stopping the running app. That restriction was superseded when the user
explicitly asked to start it again. At the time, SIGTERM was denied by the sandbox
with `operation not permitted`. The app is NOT confirmed stopped: ports :5390 and :2690 still have
listeners. User action in their terminal is required to stop the existing dev process tree.

### Stop local application request — 2026-11-16
- Verified listeners and working directories: Vite PID 21450 in `apps/web` on :5390; backend PID
  43455 in `apps/server` on :2690. Process tree: `pnpm run dev` PID 21400 → parallel pnpm PID
  21414 → Vite PID 21450 and Node watcher PID 21433 → backend child PID 43455.
- Attempted `kill -TERM 21414 21433 21450 43455`; all four signals were denied with
  `operation not permitted`. Follow-up `lsof` still showed both listeners. Do not claim they stopped.
- User can press Ctrl+C in the dev terminal or terminate the verified process tree from an unrestricted
  terminal. Re-check PIDs before any later action because they can change.
- No application source changed. No tests/builds were needed or run for stopping processes.
  Database/container state was not changed. Prior feature completion and verification are below.

## Previous completed work — 2026-11-16 (Claude, owner meeting room)

No active request. Latest completed: the floor-2 owner meeting room now spans the whole north-west
block (flush west wall → balcony opening), is fully enclosed (roof + solid walls, interior hidden
like the floor-1 service door) with a sliding east door, and the stability chambers moved to the
lab's west wall. Earlier same day: `.gitignore` cleanup; floor-1 service door → corridor → gudang;
rooftop logo; planter-label fix. All 48 tests, typecheck and build pass. Vite :5390, backend :2690.

### Floor-2 owner meeting room: full-width, enclosed, sliding door — 2026-11-16
User (ID): the owner room must be bigger — width flush ("metok") right to left — and its interior
must NOT be visible from outside, like the floor-1 service door.
- `packages/shared/src/layout.ts` `LAB.mezz`: `wallWest` REMOVED; `wallSouth` now x −16..−1.4
  (z −7.2..−6.9); `wallEast` unchanged (door gap stays z −8.4..−7.2); `table` moved to the room
  centre (−8.7, −9.05) — `tables.ts` OWNER_TABLE follows it automatically. Floor-2 obstacles lost
  "owner-wall-w". `LAB.stability` moved to the WEST wall: { −16..−14.9, z −6.3..−0.7 } (the old
  north-wall spot x −15..−7 is inside the new room). Walk gap stability↔bench west end = 1.1 m.
- `packages/shared/src/stations.ts` "stability" station: east of the strip (maxX+1.2, z centre).
- `apps/web/src/three/floors/Lab.tsx`:
  - `StabilityChambers` is orientation-aware (same trick as the gudang racks): a taller-than-wide
    box rotates ry π/2 so glass doors face east; "STABILITY TEST" title becomes an angled sign
    (rotation [0, 0.85, 0]) since a west-wall-mounted sign would be edge-on to the camera.
  - `OwnerMeetingRoom({ selfPos })` rebuilt: solid full-height (CORRIDOR_H 3.05) south wall +
    roof + its signs live in a `shell` group that hides via useFrame when me.x < −1.2 &&
    me.z < −6.9 (the follow camera at z+10.5 would otherwise lose the player); sliding dark double
    door (panels slide ±z, opens within 2.6 m of the east gap) matching the floor-1 service door;
    interior: round table/seats (seat prompt still works), sideboard, north-wall "MASH MOSHEM"
    screen, plants, two warm pointLights. "R&D LAB · LANTAI 2" sign moved FLAT ONTO THE ROOF
    (old north-wall spot is now inside the room); "RUANG MEETING OWNER" + "PRIVATE · KHUSUS OWNER"
    stay on the south face. `Lab({ selfPos })` prop added; `WorldScene`/`Environment` passes it.
- QA (scratchpad `owner-qa.mjs`, shots o1–o5, reviewed as images): o1 closed white block with roof
  sign, interior invisible; o2 stability on west wall + "Tekan E · Uji Stabilitas" prompt; o3 door
  approach; o4/o5 inside — shell hidden, table + TV + sideboard visible, "Duduk & ikut meeting"
  prompt works. pageerror: none. 48 tests + typecheck + `vite build` pass.
All 48 tests, typecheck and build pass. Dev servers: Vite :5390, backend :2690.
User context: the app is for VIRTUAL FACTORY VISITS — realism matters. Every floor is "large";
more corridors/rooms will be specified later ("nanti saya beri tau ruangan lainnya").

### `.gitignore` update — 2026-11-16
- Requested outcome: ensure all appropriate generated, local, and cache files are ignored in `.gitignore`.
- Changes (`/.gitignore`): added `.pnpm-store/` (which exists in the project root from an earlier
  sandboxed pnpm run), package-manager debug logs, `build/`, `.vite/` (workspace-wide instead of
  only `apps/web/.vite/`), `.cache/`, `.vitest/`, `blob-report/`, `playwright/.cache/`, runtime
  `*.pid`/`*.seed`/`*.pid.lock`, `tmp/`/`temp/`, macOS metadata (`.AppleDouble`, `.LSOverride`,
  `._*`), and IDE directories (`.idea/`, `.vscode/*` keeping `settings.json` and `extensions.json`,
  swap files). Kept `.env` and `.env.*` ignored while preserving `!.env.example`.
- Verification: inspected workspace tree via `find` and `ls -la` to verify `.pnpm-store/`, `dist/`,
  `node_modules/`, and `.env` are covered and no source files are matched. Git was not initialized
  (per project rules). No build or server restart is required for `.gitignore` changes.
- Pending work / blockers: none for this task; floor-1 annex room contents (101–106) remain pending
  user specification.

### Floor-1 annex: service corridor + warehouse behind the north wall — 2026-11-16
User (ID): the dark double door on the lobby's north wall should open and lead, via a corridor
with rooms left and right (contents to be told later), to the warehouse.
- `packages/shared/src/layout.ts`: new `ANNEX` const (door gap x 6.05..7.95; corridor x 5.6..8.4,
  z −23.3..−11, height 3.6; six decorative `roomDoors`; gudang x −2..15, z −34..−23.3, height 7;
  three north–south racks, crates, pallets, forklift) and `LOBBY_BOUNDS` (floor-1 bounds now reach
  z −34). Floor-1 obstacles: split north wall (door gap), solid masses flanking the corridor,
  gudang side walls, racks/crates/pallets/forklift. Server collision = client rendering as always.
- RACKS RUN NORTH–SOUTH on purpose: the fixed follow camera (floor 1: y 3.4, 6.5 behind, looking
  north) sees straight down the aisles; east–west racks occluded the player completely.
- `apps/web/src/three/floors/LobbyAnnex.tsx` (new): `ServiceDoor` (slides open within 2.8 m, same
  pattern as `Elevator`), `Corridor` (ceiling 3.6 + light strips, numbered door plates 101–106),
  `Gudang` (racking with seeded cartons, hanging bay lights, yellow aisle markings, forklift,
  crate/pallet stacks, "GUDANG" plate over the opening + glowing "GUDANG · WAREHOUSE" on the north
  wall), plus a dark backstage shroud at z −11.6 and a dark ground plane under the whole annex.
- OCCLUSION TRICKS (both via useFrame → group.visible, reading `selfPos` ref): the lobby's tall
  north wall (`NorthWall` split out of `Architecture` in `Lobby.tsx`) hides when me.z < −11.05;
  the gudang's 7 m south wall hides when me.z < −23.0. Without these the camera (6.5 m behind the
  player) is left behind a wall and the screen goes blank — QA shot g5 proved it.
- `Lobby({ selfPos })` now takes the self-position ref; `WorldScene.tsx` passes it through
  `Environment`. The old static door blocks were removed from `Architecture`.
- Tests: `packages/shared/test/world.test.ts` + "opens the lobby service door into the corridor
  and warehouse, but keeps the wall solid" (24 shared tests now). Server/web untouched: 17 + 7.
- QA (headed Playwright, scratchpad `gudang-qa.mjs` / `gudang-qa2.mjs`, shots g1–g6, h1–h4):
  walked spawn → door (slides open) → corridor (shroud reads as dark backstage) → middle aisle →
  west aisle → back out → lift → rooftop. All verified as images; pageerror: none.
- Room contents for 101–106 are PENDING user input (they said they will specify the rooms later).

### Rooftop: logo beside the MASH MOSHEM neon + planter label fix — 2026-11-16
- `Avatar.tsx`: `getLogoTexture()` exported (shared lazy /mmi-logo.png texture).
- `Rooftop.tsx` `RoofSign`: unlit 1.8 m logo plane at x −5.75 with its own post at −7.0 and a warm
  pointLight — reads as a backlit lightbox next to the lettering (QA shot h4).
- Planter labels rendered the bilingual `L` object directly → "[object Object]". `Rooftop` and
  `Planter` now take `lang` (threaded from `useI18n()` via `Environment`) and use `tr()`:
  labels show "💜 Lavender", "🍵 Teh Hijau", etc. Note `useI18n` context is NOT bridged into the
  R3F Canvas — pass `lang` as a prop for in-canvas text.

### Live lobby peek (user + NPC activity visible from the balcony) — 2026-11-16
User: the glass room above the lobby lift should be enterable and show, through its windows, the
live activity of other users and NPCs on floor 1. Floors are separate scenes AND separate player
channels, so this needed a protocol extension plus a sightline redesign:
- `packages/shared/src/protocol.ts`: new `PeekPlayer` (id+look+pose, deliberately no name) and
  server messages `{t:"peek", floor, players}` (full roster replace) and `snap.b?` (position rows of
  the peeked floor).
- `apps/server/src/realtime/hub.ts`: `PEEK_WATCHES`/`PEEK_WATCHED_BY` (floor 2 watches floor 1).
  `refreshPeek()` broadcasts the roster on attach/detach/floor-change/profile-change and on a
  floor-2 welcome; `flushSnapshots` appends floor-1 dirty rows as `b` for floor-2 clients; sit/stand
  now set `dirty = true` so peeked positions stay fresh.
- `apps/web/src/net/presence.ts`: `PeekView` map + `snapshot.peek`, updated by `peek`/`snap.b`,
  cleared on welcome/close. `apps/web/src/ui/Factory.tsx` passes it through.
- `apps/web/src/three/WorldScene.tsx`: on floor 2, a group at `[PEEK_OFFSET.x, -MEZZ_DROP,
  PEEK_OFFSET.z]` renders a `PeekedPlayer` per peek row (RemotePlayer-style lerp, real Avatar look,
  no nametag) plus `StaticNpc` Rina at `NPC_SPOTS[1]` with `NPC_LOOKS[1]`.
- SIGHTLINE MATH (why `PEEK_OFFSET = {x: 5, z: -7.5}` in Lab.tsx): through the floor void alone, a
  full-size avatar at drop −3.55 is essentially never visible (the slab blocks every body ray; only
  scalp pixels when hugging the north wall). But the void COMBINED with the open north wall
  (northGap) clears a wide corridor of rays to the low-and-far volume z −12.5..−18 (lobby depth),
  x inside the opening. So the diorama moved beyond the building line (atrium wall now at z −19,
  marble floor z −8.3..−18.8, side enclosures at x −1.7/10.5) and peeked players are shifted by
  PEEK_OFFSET, which lands the busy reception/north band of the real lobby (x −5.6..4.4, z ≤ −5.1)
  inside the visible volume — including Rina (−5.1,−5.3) and the reception desk, which has a
  replica counter at its peeked position.
- Honest limits: one-way only (lobby guests do NOT see floor-2 guests up in the glass room —
  possible follow-up via the same peek channel reversed + a north balcony visual in Lobby.tsx);
  lobby players south of ~z −5 or outside x −5.6..4.4 are hidden by the slab/wall segments; peeked
  positions are uniformly shifted, which nobody can cross-check between scenes.
- Verified: new server test "floor 2 receives a live peek of the lobby through the atrium" (47
  total now pass) + two-browser QA (scratchpad `peek-qa.mjs`, shots `p1`/`p2`): observer at the
  balcony rail sees the lobby walker standing at the reception replica next to NPC Rina, and sees
  them MOVE live between shots; no page errors; build passes.

### Rooftop-style balcony + lift reverted — 2026-11-15 (supersedes the panoramic-lift section below)
User corrections: keep the lift at the corridor's north end (12,−11) as before, and make "see the
lobby" feel like the ROOFTOP concept — standing at a long open railed edge, not peering into a small
hole. Changes:
- `packages/shared/src/layout.ts`: removed `LAB.mezz.lift`/`liftShaft` + the `lift-shaft` obstacle;
  `elevatorDoor`/`elevatorArrival` floor-2 branches reverted (arrival back to ~(12.45,−9.3) in the
  corridor). `LAB.mezz.void` WIDENED east: now x −0.6..9.4 (was ..3.8), z −11..−8.4 — a 10 m balcony
  edge along the mezzanine's north side. Its expanded box merges with the corridor wall's, so the
  barrier stays continuous (no sliver paths).
- `packages/shared/src/stations.ts`: `elevatorZone` floor-2 branch reverted.
- `apps/web/src/three/Building.tsx`: floor-2 panoramic `Elevator` branch removed (plain north-wall
  door again). `Shell` keeps `northGap` (= void x range, auto-widened).
- `apps/web/src/three/floors/Lab.tsx`: opening sign back to "← MEZZANINE · RUANG OWNER"; corridor
  dead-end wayfinding/plant removed (lift is there again); `GlassRail` posts generated every ~2.4 m
  (long rails); diorama widened — atrium charcoal wall spans the opening, hedges at cx±3.7 (both
  levels), two diorama lights; floor plant moved from (7.5,−10.3) — it floated over the widened
  void — to (9.55,−6.65). "KORIDOR · R&D LAB →" angled sign kept.
- Flow now: lift → corridor → opening beside the peg wall → immediately the long glass-railed edge
  with the lobby atrium (charcoal wall, gold "MASH MOSHEM · LOBBY", living walls, marble + TV below)
  → owner room at the far west end.
- Verified (scratchpad `rooftop-qa.mjs`, shots `r1..r7`): corridor arrival, opening, rail at
  east/centre/west, owner-room sit prompt, lift panel reopens at the corridor lift; no page errors;
  typecheck + 46 tests + build pass.

### Floor-2 atrium: north wall above the void removed — 2026-11-15
User pointed at the grey north wall above the void: remove it and show floor 1 instead. Done:
- `apps/web/src/three/Building.tsx`: `Shell` gained `northGap?: {minX,maxX}` — the north wall AND
  the gold skirting render as two segments around the gap (this also fixed the old "floating gold
  bar across the void" cosmetic nit).
- `apps/web/src/three/floors/Lab.tsx`: Shell gets `northGap` = the void's x range (−0.6..3.8). The
  diorama's charcoal wall now rises `MEZZ_DROP + WALL_HEIGHT` (lobby floor −3.55 up to +4.2), so
  leaving the lift you face a tall lobby-atrium wall: upper living-wall panels + glowing gold
  "MASH MOSHEM · LOBBY" lettering + warm light at floor-2 eye level, hedges/TV at lobby level below
  through the railed hole. "R&D LAB · LANTAI 2" sign moved west to (−6.8, 3.6) — its old centre spot
  is now the opening. Verified with headed Playwright (scratchpad `atrium-qa.mjs`, shots `a1..a3`):
  arrival view shows the atrium, no page errors; typecheck + build pass.

### Floor-2 lift moved to the mezzanine (exit facing the lobby view) — 2026-11-15
User clarified the arrival scenario: stepping out of the lift must put the lift BEHIND you with the
floor-1 lobby view in front; a short walk + turn then leads into the corridor to the lab. The game
camera always faces north, so the only way to do this is a lift south of the void: a freestanding
panoramic glass lift at the walkway. Floor 2 now has exactly two rooms (owner meeting room + the
lab), with the lift/walkway/corridor connecting them.
- `packages/shared/src/layout.ts`: `LAB.mezz.lift` (door plane 1.6,−6.5, opens NORTH) and
  `LAB.mezz.liftShaft` (x 0.2..3.0, z −6.5..−5.4) + `lift-shaft` obstacle. `elevatorDoor(2)` returns
  the mezzanine lift; `elevatorArrival(2)` spawns NORTH of the door (z door−1.1 = −7.6, x jitter
  ±0.6) so guests face the railed void; floors 3/4 keep `ELEVATOR_DOOR` (12,−11) unchanged.
- `packages/shared/src/stations.ts`: `elevatorZone(2)` is north of the door (z −1.4 instead of +1.4);
  the server floor-change reach check follows automatically.
- `apps/web/src/three/Building.tsx`: `Elevator` has a floor-2 branch — panoramic cabin: gold corner
  posts (3.3), open top frame, HORIZONTAL roof sign "LIFT · 2" (flat, readable by the top-down
  camera — a vertical sign south of the player would clip the avatar/name-badge rays), smoked-glass
  sides/south balustrade AND smoked-glass sliding doors (opaque doors blocked the camera's view of
  the void: the cabin sits between camera and avatar), call pedestal, warm light. Ray-envelope
  constraints are commented in the code; keep anything south of the walkway below ~y2.6 or above the
  camera→avatar rays.
- `apps/web/src/three/floors/Lab.tsx`: opening sign now "← LIFT · RUANG OWNER"; new angled
  "KORIDOR · R&D LAB →" sign at the walkway's east end; corridor's north dead end (old lift spot)
  got "⬅ LIFT · MEZZANINE" wayfinding + a plant; ArrivalCorridor docstring updated.
- Verified by headed-Playwright walkthrough (scratchpad `mezz-qa2.mjs`, shots `l1..l7`): lobby lift →
  floor 2 arrives at (≈1.6,−7.6) facing the void; pressing E at the mezzanine reopens the floor
  panel; walkway east → corridor → lab doorway and north dead end; back west past the lift into the
  owner room; sit prompt appears; no page errors. Typecheck + 46 tests + build pass.
- QA script note: the greedy goTo gets stuck in the concave notch between the peg stub and the
  corridor wall — route via waypoint (12.2,−7.6) when returning north→west (not a collision bug).

### Floor-2 mezzanine: lobby overlook + walkway + owner meeting room — 2026-11-15
User scenario: arriving on floor 2 should feel like a corridor/mezzanine, with a view DOWN into the
lobby, a walkway beside the lift, and an owner-only meeting room. Floors are separate scenes, so the
"lobby below" is a diorama rendered 3.55 under a real hole in the floor-2 slab.
- `packages/shared/src/layout.ts`: corridor `westWall` split into `westWallNorth` (z −11..−8.3) and
  `westWallSouth` (z −7.1..1.2) — the gap is the walkway opening beside the lift (just south of the
  peg wall). New `LAB.mezz`: `void` (x −0.6..3.8, z −11..−8.4, a floor opening with railings),
  owner-room walls `wallWest`/`wallSouth`/`wallEast` (room x −7.2..−1.4, z −11..−6.9; door gap in the
  east wall z −8.4..−7.2) and `table` (−4.3, −9.1). Matching floor-2 obstacles added (void is solid).
- `packages/shared/src/tables.ts`: new `OWNER_TABLE` (id "owner", title "Meja Owner", 4 seats,
  distance 1.1, obstacleRadius 1.0 — sized so stand spots stay walkable inside the room; the shared
  "chair approach walkable" test proves it). Count test updated to 12 tables / 44 chairs.
- `apps/web/src/three/Building.tsx`: `Shell` gained a `hole` prop — ShapeGeometry floor with the
  rectangle cut out, UVs remapped to match PlaneGeometry so the tile texture stays identical.
- `apps/web/src/three/floors/Lab.tsx`: wall refs updated for the two segments + header and an angled
  "← MEZZANINE · RUANG OWNER" sign at the opening; `MezzanineOverlook` (slab fascia, 3 glass
  balustrades, walkway accent strip + lights, "LIHAT LOBBY ⬇" floor sign, and the lobby diorama at
  y −3.55: dark marble, charcoal wall, 2 living-wall hedge panels, broadcast screen, enclosure walls,
  point light); `OwnerMeetingRoom` (solid E/W walls, smoked-glass south wall so the camera still sees
  players inside, gold door header, signs "RUANG MEETING OWNER" / "PRIVATE · KHUSUS OWNER", rug,
  credenza + bottles, plant, warm light). `ConsultTable` renders the owner table dark-wood. NOTE:
  "khusus owner" is visual only — there is no auth/role system, any guest can enter and sit.
- Camera math that shaped this: camera looks −z pitched ~40°, so through a 2.6 m hole you mostly see
  the diorama's north wall + floor band near it — content was placed there deliberately.
- Verified by headed-Playwright walkthrough (scratchpad `mezz-qa.mjs`, shots `z1..z6`): lift →
  corridor → opening → walkway → overlook → owner room; sit prompt appears at the owner table; no
  page errors. Typecheck + 46 tests + build pass.
- ~~Known cosmetic nit: the gold north-wall skirting crossed above the void opening.~~ Fixed by the
  `northGap` split (see the atrium section above).

### Avatar fixes + brand rename — 2026-11-15
All in `apps/web/src/three/Avatar.tsx` unless noted:
- **Chest flicker (z-fight) fixed**: the female/open coat back box front face sat exactly on the shirt front plane (both z 0.13). Back box is now `[0.48, h, 0.24]` at z −0.03 (front at 0.09, behind the shirt) and the lapel panels are deeper (`[0.17, h, 0.07]` at z 0.125, spanning 0.09–0.16) so coat sides stay covered. The shirt color shows cleanly in the lapel gap — same look as before, no flicker.
- **MMI chest badge**: `getLogoTexture()` lazily loads `/mmi-logo.png` (module-cached, no suspense; safe for node tests). `ChestBadge` = circleGeometry r 0.042 + alphaTest 0.4 + polygonOffset. Worn on the wearer's LEFT chest (+x) for `casual` and `labcoat`: female casual [0.1, 1.21, 0.132], female labcoat on lapel [0.14, 1.18, 0.162], male casual [0.12, 1.21, 0.139] tilted 0.066 rad to match the tapered torso, male labcoat on coat panel [0.18, 1.12, 0.17] (below the lapel flaps).
- **Rounded male jaw**: the boxy `TaperedBody` jaw replaced with a flattened sphere (r 0.245, scale [0.92, 0.66, 0.88] at [0, −0.09, 0.015] in the head group).
- **Brand rename "MMI Virtual Factory" → "MMI Avatar"** in: `apps/web/index.html` (title + meta description), `apps/web/src/i18n.tsx` (loading strings), `apps/web/src/ui/Creator.tsx` (h1), `apps/server/src/main.ts` (log lines), `packages/shared/src/stations.ts` (rooftop farewell ID+EN). Repo/package names unchanged.
- Verified via headed Playwright on the Creator screen (4 screenshots: female/male × labcoat/casual in scratchpad `shots/a1..a4`): badge visible everywhere, jaw rounded, lapel gap clean, title "MMI Avatar", no page errors.

### Lobby photo-match pass — 2026-11-15
- Reference photo readable again at `/Users/boo/Downloads/WhatsApp Image 2026-11-14 at 09.19.36.jpeg` (1280×853). The user asked for "semirip mungkin"; this pass corrected the prior reconstruction's palette and furniture in `apps/web/src/three/floors/Lobby.tsx`:
  - Neutralized the green cast: marble canvas now near-black neutral (#121415, brighter white veins), reflector tint #e0e1de, all lights/hemisphere/Lightformers neutral white, scene background #d5d5d1 (`WorldScene.tsx`).
  - Ceiling slab is now bright white with emissive (it gets no direct light from below) and lighter grid lines.
  - Reception rebuilt as the photo's low two-tier light-stone plinth (small sign stand + product minis) instead of a tall metallic desk; collision box unchanged. Bench rebuilt as the floating white display platform with product vignettes. Topiary is now a bonsai on a slim dark console (both planter spots).
  - MediaScreen shows a drawn broadcast still (`makeBroadcast` canvas: green studio panel, hijab presenter, lower-third "MASH MOSHEM INDONESIA").
  - "Your/Success/Is/Our/Greatest/Achievement" now light letters (Success in gold) on a dark column; wood fins warmer brown; mezzanine glass darker smoked; striped inlay narrowed to a 2.9 m band at the plinth foot; added central ceiling rod clusters; charcoal wall slightly darker.
- Verified against screenshots (scratchpad `shots/L0-spawn.png`, `L1-back.png`); procedural recreation, not pixel-identical.

### Mobile smoothness + analog controller — 2026-11-15
- `Factory.tsx`: touch detection now `(pointer: coarse) || navigator.maxTouchPoints > 0` and re-evaluates on media-query change. The floating `Joystick` (appears bottom-left, follows the thumb) and round action button were already wired; on real phones they now reliably render.
- `Joystick.tsx`: knob movement writes `style.transform` directly via ref (no React re-render per pointermove at 120 Hz).
- `WorldScene.tsx`: DPR cap 1.25 on coarse-pointer devices (1.5 desktop), `stencil: false`; PerformanceMonitor still auto-steps DPR.
- `index.html` viewport adds `maximum-scale=1, user-scalable=no` (prevents pinch/double-tap zoom jank); `styles.css` adds 100dvh height, `overscroll-behavior: none`, no tap highlight, plus a ≤520px header media query (actions stack, tighter title pill) and a `.hud-actions` flex row.
- Verified with Playwright iPhone-13 emulation (headed): joystick + action button visible, a held touch drag walked the avatar ~9 m (WebSocket position sniffer), no page errors, header no longer collides. Screenshots `shots/m1-world.png`, `m2-joystick-drag.png`.

### Apa ini
Web app 3D multiplayer ala proyek **Ghostel** (`~/Github/project/Hacketon/ghostel`) untuk PT Mash Moshem Indonesia (maklon kosmetik, mashmoshem.co.id). Monorepo pnpm TS strict: `packages/shared` (domain + zod), `apps/server` (Fastify + ws + pg), `apps/web` (React 19 + React Three Fiber).

### Yang sudah selesai
1. **Scaffold penuh** 4 lantai: 1 Lobby & Showroom, 2 R&D Lab & Studio Desain, 3 Produksi & QC (conveyor animasi), 4/R Rooftop Garden (skyline senja). Lobby lift at (-8.85,-5.82), under the west mezzanine; upper-floor lifts remain at (12,-11). Server validates floor changes against the departure floor's lift.
2. **Realtime**: presence + chat per lantai, gerakan server-authoritative, sesi cookie HttpOnly + profil di Postgres.
3. **Fix StrictMode**: `PresenceClient.open()` dipanggil dari effect (bukan constructor) — jangan dikembalikan ke pola lama, dev mode akan stuck di splash lagi.
4. **Rebrand hijau** (permintaan user): primer `#435c10`, gelap `#2e4600`, aksen amber `#fbbc34` — diekstrak dari HTML mashmoshem.co.id. Original user logo: `apps/web/public/mmi-logo.png`, used by `apps/web/src/ui/Logo.tsx` and the favicon in `apps/web/index.html`.
5. **Gender avatar**: female/male (`lookSchema` pakai `.default("female")` supaya row lama tetap valid).
6. **Dwibahasa ID/EN**: tipe `L {id,en}` di `packages/shared/src/i18n.ts`; konten (stations, floors, NPC, pesan error) bilingual; UI chrome di `apps/web/src/i18n.tsx` (`I18nProvider`, `useI18n`, `LangSwitch`); pilihan tersimpan di localStorage.

### Cara run
```sh
pnpm db:up    # Postgres 18 @ 127.0.0.1:5590 (docker compose name: mmivf)
pnpm dev      # server :2690 + web dev :5390 → buka http://localhost:5390
# ATAU production: pnpm build && pnpm start → http://localhost:2690
```

### Jebakan yang sudah diketahui (jangan diulang)
- **Resolved MIME bug:** keep `@fastify/static` on `wildcard: true` in `src/http/static.ts`. The old `wildcard:false` enumerated filenames at boot and made new build hashes unavailable. Missing asset/API/WS URLs must return JSON 404, never the SPA shell. Frontend rebuilds are now served without restarting an already running static server; backend code changes still require rebuilding/restarting production.
- Metalness tinggi tanpa envmap = hampir hitam. Jaga metalness ≤ ~0.4 di scene-scene ini.
- Port yang mungkin masih dipakai: proses `node apps/server/dist/main.js` (production, :2690) bisa masih jalan di background — `pkill -f "apps/server/dist/main.js"` sebelum `pnpm dev`.
- Smoke test visual: pakai Playwright milik Ghostel via `createRequire("/Users/boo/Github/project/Hacketon/ghostel/package.json")`; contoh script ada di scratchpad sesi lama (jalan: isi nama → submit → tahan WASD → `E` → pilih lantai).

### Outstanding verification / runtime work
1. **Lobby source implemented; visual comparison still pending.** The actual image was successfully opened at `/Users/boo/Downloads/WhatsApp Image 2026-11-14 at 09.19.36.jpeg`. This supersedes the earlier macOS placeholder-image blocker. Compare the running scene with the photo when browser access is available; do not claim pixel-identical fidelity without that comparison.
2. **Current local runtime is development mode with automatic reload.** Vite serves :5390; backend :2690 runs under Node watch and automatically reloaded the MIME fix. Previously recorded PIDs may be obsolete; re-check process state before any action. Device Permissions-Policy remains enabled. Frontend rebuilds no longer require restarting the static server; production backend code changes still require a restart.
3. (Opsional, belum diminta) E2E Playwright resmi di repo ini belum dibuat (baru smoke script scratchpad). Belum ada git repo (`git init` belum pernah — user yang pegang git, jangan inisiatif).
4. **Meeting QA/deployment:** verify two browser profiles/devices at the same table, actual camera/microphone permissions, mute, screen sharing, leave/reconnect, mobile layout, and fitted headset across hair choices. Browser automation cannot currently launch in this sandbox. Localhost is supported; deployed media needs HTTPS. Restricted cross-network connections need TURN configured in `VOICE_ICE_SERVERS`; default is public Google STUN. Read README's meeting configuration before deployment.

### Floor 2 arrival corridor — COMPLETED 2026-11-14
- Reference photo was read from `docs/references/koridor-lantai-2.png` (user copied it there after Downloads access was denied): glossy white corridor, left wall with "YOUR PRODUCT IS READY / LET'S MAKE IT SEEN" after-sales creative-services mural (4 icons, QR, CTA), purple rounded interior windows further down, mustard peg-board feature wall with pastel 3D letters "BE GOOD. DO GOOD. FEEL GOOD." wrapping a corner near the entrance, downlights, bright far end.
- Shared geometry (`packages/shared/src/layout.ts`): new `LAB.corridor` with `westWall` (9.9..10.35 × −11..1.2), `eastBlock` (13.65..16 × −11..2.4) and `pegStub` (10.35..10.85 × −8.66..−8.38), all added as floor-2 obstacles, so server collision and rendering agree. The lift at (12,−11) now opens into the corridor; arrival/zone spots stay clear (covered by existing world tests). The corridor exits south at z≈1.2–2.4 into the open lab; every existing station, table, and the NPC remain reachable.
- New station `creative-services` (floor 2, x 12.6, z −6.5, 🎬, bilingual) in `packages/shared/src/stations.ts` matching the mural content.
- Visuals in `apps/web/src/three/floors/Lab.tsx`: `ArrivalCorridor` renders walls, glossy floor, dropped ceiling with downlight discs + point lights, canvas-texture mural (`useMuralTexture`, deterministic QR via mulberry32), `PegWall` (mustard panels, ~78 scattered peg cylinders, pastel slogan texture angled ~40° so the fixed north-looking camera can read it, small CCTV), two `StudioWindow` purple frames with glowing interiors, and a doorway header with purple trim + "R&D LAB · STUDIO DESAIN" sign facing SOUTH (the camera looks toward −z, so north-facing signs are never visible — keep signs on south faces). The mood board moved from the east wall (now inside `eastBlock`) to the studio side of the corridor wall at x 9.88.
- The mural/peg wall are physically on the side walls like the photo, so the fixed top-down camera sees them at glancing angles; the angled slogan plane and the arrival viewpoint were tuned against screenshots. Marble/mural/letters are procedural recreations, not claims of pixel-identical fidelity.
- Verification: `pnpm typecheck` clean; `pnpm test` 23 shared + 16 server; `pnpm test:web` 7; `pnpm build` ok (same Three.js chunk-size warning). Playwright (Ghostel's `@playwright/test` via createRequire, **`headless: false` required** — headless software rendering makes movement unusably slow) walked a real guest: lobby → west lift → floor 2 → down the corridor → into the lab, no page errors. Screenshots in the session scratchpad `shots/` (f1-arrival, f2-mid, e5, e6). QA scripts: scratchpad `corridor-qa3.mjs` (WebSocket position sniffer + feedback navigation — reusable pattern; chat Enter steals WASD if an input is focused, blur first).

### JavaScript MIME / static rebuild fix — 2026-11-14
- User reported a module script receiving MIME text/html. Reproduced against `http://127.0.0.1:2690/assets/index-CeVYcm24.js`: 200 text/html containing index.html; Vite's `/src/main.tsx` on :5390 was already returning JavaScript correctly.
- Extracted static handling from `apps/server/src/app.ts` into `src/http/static.ts`. `wildcard: true` resolves files per request, so newly built hashed assets are available after startup. Index HTML stays no-cache, hashed assets remain immutable.
- SPA fallback now requires an extensionless application path and an HTML navigation (Accept text/html or Sec-Fetch-Dest document). Explicit API/WS/assets/src/node_modules paths, script/fetch destinations, file extensions, and unacceptable HTML requests get JSON 404 with no-store instead of index.html. This fixes the cause without weakening browser MIME checks.
- Added three tests in `apps/server/test/static.test.ts` using Fastify inject and temporary asset directories: rebuild after startup (new JS/CSS and updated index load, deleted JS returns 404), missing assets/APIs never return HTML, and legitimate HTML deep links still work. Tests do not need a database of their own.
- Verification: `pnpm typecheck`, `pnpm test` (46 passed), and `pnpm build` passed. Live :2690 now returns 200 application/javascript for the previously failing URL and 404 application/json for a nonexistent JS file. Node watch applied the fix without manually stopping the server. User should refresh the page, using a hard refresh if the previous failed page remains cached.
- README now documents dynamic frontend assets and updates the test count. Backend production changes still need their normal build/restart; frontend rebuilds no longer need a server restart. Existing large client bundle warning remains unchanged.

### Fitted headset and table meetings — completed source work, 2026-11-14
- Headset: added `apps/web/src/three/Headset.tsx` and replaced `Accessory`'s old headset JSX in `Avatar.tsx` with `<Headset look={look} />`. The old half-torus was rotated into the wrong plane, and the boom was a disconnected box. New model uses a left/right elliptical extruded ribbon, inner padding, fitted widths/heights per hair style, telescoping hinges, smooth oval cushions/housings, a connected CatmullRom/Tube boom and a foam microphone beside the mouth. Included in the successful final typecheck/build; visual fitting remains to be checked in a real browser.
- User request: add Zoom-like meeting behavior to EVERY existing table with seating, like the Ghostel project. This is in-app WebRTC table calling rather than third-party Zoom integration. Existing qualifying tables: 4 lobby tables (4 chairs each), 3 lab consultation tables (4 stools each), 4 rooftop tables (3 stools each). No seated tables on production floor; design/legal desks have no chairs. Lobby bench has no associated table.
- Read-only reference code in `/Users/boo/Github/project/Hacketon/ghostel`: `packages/shared/src/tables.ts`, `calls.ts`; `apps/server/src/realtime/hub.ts` seat/call logic around lines 625–775; `apps/web/src/net/call.ts` (CallClient, WebRTC perfect negotiation, device lifecycle), `ui/MeetingView.tsx`, `apps/server/test/calls.test.ts`. Do not modify Ghostel.
- Implemented: `shared/src/tables.ts` defines all 11 tables/40 seats, approaches/stand positions, titles and seat heights; `calls.ts` defines bounded SDP/ICE/media schemas and constraints. `protocol.ts` now supports sit/stand/media/signal and server seat/call/signal messages. WebSocket max frame is 64 KiB for SDP; other message types retain 4 KiB parsing cap. Lab/roof collision radii expanded to cover chairs; moved lab consultation info point to z=8.5 so it remains walkable. 23 shared tests passed, including all stand spots.
- Server implemented in `realtime/hub.ts`: validates same-floor table/seat, reach and occupancy, locks seated movement, enforces stand before elevator, relays only within same floor/table, releases seat on disconnect, resets media on stand and allows one screen presenter per table. `config.ts` parses `VOICE_ICE_SERVERS` (STUN default; configurable TURN), authenticated `/api/voice` serves it with no-store. Permissions-Policy permits same-origin camera/microphone/display-capture. 13 server tests passed, including 5 new tests in `test/meetings.test.ts` (uses accelerated hub clock; production movement tests remain real time).
- Client implemented: `net/presence.ts` exposes seat and call events, caches latest call, clears media context on disconnect/welcome/close and ignores superseded sockets. `net/call.ts` adapted read-only Ghostel CallClient with event/media epochs to prevent late device grants leaking across calls, ICE buffering, perfect negotiation, audio playback retry, all local tracks stopped on leave, and camera/mic/screen error handling. It fetches ICE with a 4-second timeout and guards async call setup after disconnect. Seven dedicated lifecycle regression tests pass in `apps/web/test/call-client.test.ts`, using fake devices and peers; these do not prove actual browser/media/network interoperability.
- UI implemented: `ui/MeetingView.tsx`, translations in `i18n.tsx`, CSS in `styles.css`, and wiring in `Factory.tsx`. Walk to a chair and E/touch action to sit/join; camera/mic start off; controls include mute, camera, screen sharing, sound retry, fold and stand/leave. `WorldScene.tsx` handles seat prompts and movement lock; `Avatar.tsx` has bent knees/seated pose adapted to chair height. Lobby/lab/roof rendered chairs now use the shared table data.
- No new testing dependency was added. Offline Vitest installation failed because the sandbox-selected pnpm store differed from the installed store and the original store database could not be opened. Instead `pnpm test:web` uses Node's test runner with the existing server package's `tsx` loader. Root `pnpm test` now includes shared, server, and client tests. Package dependencies/lockfile remain unchanged.
- Changed files include shared layout/stations/protocol/index, new tables/calls files; server hub/routes/config/app/helpers, new meeting tests and `.env.example`; web presence/call, Factory/MeetingView, WorldScene/Avatar/Headset, lobby/lab/roof, styles/i18n. No schema/database migration is required.
- Shared geometry now drives rendered chairs and seat prompts/poses: lobby radius 1.78 / seat height 0.63, lab radius 1.45 / seat height 0.5, roof radius 1.2 / seat height 0.48. Collision radii are lobby 2.45, lab 1.8 and roof 1.45. Unit tests validate every approach/stand position. Lobby chairs now face inward. Avatar legs bend at hip/knee, feet adapt to seat height, and name tags lower with the seated body.
- Input/UX: E or touch action joins a nearby free chair; E, gamepad B or the leave button stands up. Holding E cannot repeatedly sit/stand. Keyboard shortcuts ignore focused buttons/forms; gamepad movement is suppressed while seated or in a modal without disabling its back/action buttons. Participants with devices off are shown as joined rather than stuck connecting; announced cameras show a connecting placeholder until their stream arrives. Meeting text/errors support ID/EN. Existing chat remains floor-wide, clearly documented.
- Final checks: `pnpm typecheck`, `pnpm test` (43 passed), `pnpm build`, then web typecheck/build after final status text changes. Build retains the existing large Three.js bundle warning (~1.7 MB before gzip); no build errors. README documents meeting usage, ICE/TURN/HTTPS, test commands and verification limits. `.env.example` documents `VOICE_ICE_SERVERS`. No runtime credentials were added.

### Male avatar improvement — 2026-11-14
- User reported that the male character did not look sufficiently distinct. `apps/web/src/three/Avatar.tsx` previously only broadened the same model and its creator gender switch retained the initial hijab.
- Added a tapered male torso, broader shoulders/arms/neck, thicker trousers and shoes, a defined jaw, ears, eyebrows, nose, and a separate neutral mouth. Short male hair now has a swept top and sideburns. Male coats have separate front/back/side panels and lapels; shirts have collars/buttons and casual/apron outfits have short sleeves with visible forearms. Female geometry remains as before.
- `Creator.tsx` now uses `chooseGender` and a per-gender hair draft: first-time Male uses short hair and first-time Female uses hijab, while switching back restores the last chosen hair. Existing saved profiles load unchanged, all hair options remain available, and skin/outfit/accessory/color choices survive gender changes.
- Raised `TAG_HEIGHT` in `three/nametags.tsx` from 2.05 to 2.18 to clear the taller heads/hair/accessories. The shared Avatar component applies the updated male model to the preview, local player, remote players, and male NPC guides.
- No shared schema, API, database, or server logic changed. `pnpm --filter @mmivf/web typecheck` and `pnpm --filter @mmivf/web build` passed. Vite's served Avatar module was checked for the updated geometry. Existing bundle-size warning remains. No tests were added or rerun for the visual changes, and browser screenshot QA was not retried because of the earlier sandbox restriction.
- Next visual check when browser access is available: compare Male/Female in the creator, verify first-switch short hair and restoration of customized hair, inspect all outfits/accessories from front/back, and check walking/name tags in the factory. The current dev UI updates through Vite; production requires its normal restart after a build.

### Creator description removal — 2026-11-14
- User requested removing the description beginning "Jelajahi pabrik kosmetik Mash Moshem Indonesia". Removed its paragraph from `apps/web/src/ui/Creator.tsx` and the unused Indonesian/English `tagline` entry from `apps/web/src/i18n.tsx`. This applies to both check-in and profile editing.
- Verification: `pnpm --filter @mmivf/web typecheck` passed. No new tests or production build were needed for the removal. Vite updates the UI automatically; a future production release needs a fresh build and server restart as usual. No task-specific work remains.

### Elevator relocation, original logo, and continuity — 2026-11-14
- User identified the existing dark doorway under the west mezzanine as the actual lobby lift. `LOBBY.elevator` in `packages/shared/src/layout.ts` now supplies its position (-8.85,-5.82) and door dimensions (1.14 wide, 3.16 high). `elevatorDoor(floor)`, `elevatorZone(floor)` and `elevatorArrival(floor, rng?)` drive rendering, interaction, server authorization, and destination spawns. Upper floors retain the east entrance.
- `apps/web/src/three/Building.tsx` renders the animated lobby lift in that doorway, matching its dark frame and left-side number 1. Removed the old static doorway from `floors/Lobby.tsx`; there is no longer an active east-side lift in the lobby. Certification's info point moved left to avoid taking priority over the lift action.
- `apps/server/src/realtime/hub.ts` checks proximity on the current floor and spawns guests at the destination floor's door. Tests cover walking to the west lobby door, riding to floor 3 and back to the west lobby entrance, refusing a floor change at the former east lobby entrance, and keeping every lift zone/arrival walkable.
- Copied the user's attached logo byte-for-byte from `/var/folders/zj/jl18ctdd2pg1b34_kc5nyp500000gn/T/codex-clipboard-4Lt5yo.png` to `apps/web/public/mmi-logo.png`. `Logo.tsx` now uses that original image, preserving colors and proportions. The favicon uses the same PNG; removed the old recreated `favicon.svg`. SHA-256 is `f6cd5274bbadfcfd3c4bade78946629a017a46a32b504bd380f180ae16e10fc2`, matched against the attachment, built asset, and PNG served by Vite.
- Added root `AGENTS.md` to preserve the user's explicit instruction: read the handoff before work, update it after every completed task and before approaching context/token limits, and capture changes, verification, blockers, and concrete next steps. Keep doing this for future tasks.
- Verification: `pnpm typecheck`, `pnpm test` (19 shared + 8 server), and `pnpm build` passed. The existing client bundle-size warning remains. Browser QA was not retried; the earlier sandbox limitation still applies.

### Lobby reconstruction — 2026-11-14
- Replaced the old serum centerpiece, category pedestals and sofas in `apps/web/src/three/floors/Lobby.tsx` with the reference composition: a double-height charcoal wall, dense instanced living walls, central media screen and clock, metallic reception desk, striped stone inlay and long bench, left glass mezzanine, right bronze fins/corridor, round tables with white tub chairs, sculptural suspended rods, and a reflective black marble floor.
- Marble and foliage are procedural; the source photo is only a visual reference, not a runtime asset. The media screen is an illustrative still, not the original video. Mirrors and furniture are approximations modeled from the single supplied view.
- `packages/shared/src/layout.ts` defines the desk, bench, west rooms, seating clusters, planted columns, planters and corridor post for server/client collision. Product information points were relocated along the side walls; reception/process/certification points and the guide were moved to clear positions. The initial reconstruction retained the east lift; the later relocation above supersedes that decision.
- `WorldScene.tsx` uses a lower lobby camera, removes lobby fog, and makes lobby info markers smaller and quieter. Other floors retain their existing camera and markers. The lobby elevator receives a dark frame in `Building.tsx`.
- Reflection resolution is 512 on desktop and 256 on narrow screens; foliage uses instancing. Local area-light lookup textures are initialized explicitly and a one-frame local environment supplies metallic highlights without remote assets.
- Latest successful checks: `pnpm typecheck`; `pnpm test` (19 + 7); `pnpm build`. Build reports a chunk-size warning for the Three.js client bundle. The temporary Playwright QA script is `/private/tmp/mmivf-lobby-qa.cjs`; its browser launch was denied, so no new scene screenshot exists.

### Trace verification — 2026-11-14 (Codex)
- Traced app startup, guest check-in/profile persistence, authenticated WebSocket upgrades, movement validation, floor changes, chat, and 3D scene composition. No application code changed.
- Current checks: `pnpm typecheck` passed across all three packages; `pnpm test:unit` passed all 19 tests. Docker reports PostgreSQL healthy; the running server's `/api/health` returns `{"ok":true}`.
- Integration test attempt against the explicit local `mmivf_test` database could not complete: sandbox denied the connection to `127.0.0.1:5590` with `EPERM` during setup, leaving all 7 tests skipped. Teardown also throws because setup never assigned `server`. Earlier integration/visual results above belong to the prior session; no browser smoke test was run in this trace.
- Runtime state: profiles persist in PostgreSQL; positions, floor membership, and chat history live in the single server process. Each WebSocket connection gets a separate public player and starts in the lobby, including reconnects. Counts represent connections rather than distinct guest profiles.
- At trace time the lobby reference redesign was pending; the subsequent reconstruction above supersedes that status. No Git repository was initialized.

### Konvensi
- Bahasa ke user: **Indonesia**. Kode/komentar/docs teknis: Inggris (README.md sengaja Indonesia untuk user).
- Konten informasi hanya dari info publik mashmoshem.co.id; layout 3D = ilustrasi, bukan denah asli.
- Jangan sentuh proyek Ghostel kecuali membaca sebagai referensi.
