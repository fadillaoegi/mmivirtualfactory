# Rendering techniques

Where each 3D technique lives and what to know before changing it. All files are under
`apps/web/src/three/` unless noted.

| Technique | Where it is used | File |
|---|---|---|
| Skeleton animation | Every avatar and guide: idle, walk, sit, wave (guides greet) | `SkinnedRig.tsx`, parts in `Avatar.tsx` |
| Texture mapping | Wood, steel, cardboard, concrete, sheet cladding, epoxy, plaster, stone; rooftop deck | `surfaces.tsx` |
| Normal mapping | All surfaces above, floor tile joints, fountain ripples | `surfaces.tsx` |
| Sky dome | Rooftop: dusk gradient, sun, drifting clouds, stars | `sky.tsx` (`SkyDome`) |
| Camera projection | Lobby: MMI logo projected on the marble in front of the reception; name tags | `projections.tsx` (`LogoProjection`), `nametags.tsx` |
| Parallax | Rooftop horizon layers; floor-2 studio windows (interior mapping) | `sky.tsx` (`ParallaxHorizon`), `projections.tsx` (`ParallaxWindow`) |
| Alpha cutout | Living walls, bonsai, potted plants, planters, horizon silhouettes | `foliage.tsx` |
| Sprite animation | Steam over the mixing tanks, fountain drops and splashes | `sprites.tsx` |
| Light baking | Corridor + warehouse, floor 2, floor 3 | `lightmap.ts`, `/bake.html` |
| Shadow mapping | All floors, 30 × 30 m around the guest | `KeyLight.tsx` |
| Planar reflection | Lobby marble, rooftop fountain | `floors/Lobby.tsx`, `floors/Rooftop.tsx` (`Basin`) |

## Rules

- **Textured parts:** use `<Surface kind=… color=… />` instead of `<meshStandardMaterial>`. The maps
  are near white and multiply the colour. `StaticBatch` rewrites UVs in metres and still merges
  the parts, because the maps are shared. Any other textured material is not merged.
- **Moving parts** need `userData={LIVE}`. Walls that only hide use `TOGGLED`, so they keep baked light.
- **Shadow casters** are chosen in `StaticBatch.prepare`: opaque parts lower than 3.7 m, no slabs.
- **Avatars:** tag parts with `userData={rig(part, side)}`; untagged parts follow the chest. Limbs
  need extra height segments to bend.
- **Light tier** (slow devices): no shadow map (a uniform, no recompile) and no planar reflection. The lobby
  reflector is unmounted there and in the annex, because it renders the scene as long as it is mounted.

## Re-baking the light

Needed after moving, adding or resizing any opaque part or lamp in a baked zone. When the geometry
no longer matches the bake, the zone falls back to its live lamps (slower, still correct) and the
dev console says so. A change that only affects lamps or colours is **not** detected: re-bake by hand.

1. `pnpm dev` (the web server alone is enough).
2. Open `http://127.0.0.1:5390/bake.html?zone=annex`, then `lab`, then `plant`; about a minute each.
   Keep the tab in front.
3. Commit `apps/web/public/lightmaps/*.webp` and `apps/web/src/three/lightmaps.json`.

The save endpoint exists only on the dev server. `bake.html` is not part of the build.

URL switches: `?nolightmap` (live lamps), `?nobatch`, `?quality=N`.

## Realistic look (default)

Photographic characters and materials are the default; `?classic` in the address switches to the light look (`three/realistic.ts`).
All floors, the corridor, the warehouse and the owner's room have a realistic version with the **same
plan and collision** (`packages/shared/src/layout.ts`). With `?classic` the app looks as before
and none of the extra files are downloaded.

| Part | Where | Source |
|---|---|---|
| People: 12 characters, clips idle / walk / jog / sit / wave, blinking | `Human.tsx`, `public/characters/` | Microsoft Rocketbox, MIT (`public/characters/LICENSE.md`) |
| Check-in picker with portraits | `People` in `ui/Creator.tsx`; list and names in `packages/shared/src/profile.ts` (`CHARACTERS`) | rendered from the characters |
| Photo surfaces (wood, concrete, sheet, epoxy, deck, grass, soil, ...) | `photo-*` kinds in `surfaces.tsx`, `public/surfaces/` | Poly Haven, CC0 |
| Black and white marble | same | computed by `tools/surfaces.mjs` |
| Scanned props (microscope, glassware, chairs, plants, ...) | `Props.tsx`, placed in `floors/RealProps.tsx`, `public/props/` | Poly Haven, CC0, reduced by `tools/props.mjs` |
| Rooms | `floors/RealAnnex.tsx`, `RealLab.tsx`, `RealPlant.tsx`, `RealRoof.tsx`, `LobbyDetails.tsx`; shared parts in `realParts.tsx`, `realWarehouse.tsx` | code |
| City around the roof | `CityView` in `Props.tsx`, `public/surfaces/city*.webp` | Poly Haven panorama of Johannesburg: a **stand-in** until there is a photo from the real roof. A company sign in it is painted over by `tools/surfaces.mjs` |
| Light | baked zones `lobby`, `annex-real`, `lab-real`, `plant-real`; the roof is lit live | `/bake.html` |
| Reflections of the room itself | `SelfEnvironment.tsx` | captured at run time |

- **Re-bake** after moving or resizing an opaque part or lamp: `/bake.html?zone=annex` (light look: add `&classic`), then
  `lab`, `plant`, `lobby`. The standard and the realistic bakes of a zone are separate files.
- Props and people load after the room and are not baked; they get the zone's mean light.
- `StaticBatch` rounds the edges of small boxes in the realistic rooms (not in the lobby).
- The camera is lower than in the standard look (`viewFor` in `WorldScene.tsx`). Things that would then
  stand between camera and guest step aside: racks on floor 3, the north lab bench by the owner's room.
- **Many people** (`three/crowd.ts`): up to 12 get everything. Beyond that, the further ones animate every 2nd or 3rd
  frame, cast no live shadow and are left out of the floor reflection (camera layer 1).
- **Bones are not in the scene** (`detachBones` in `Human.tsx`): three.js would walk ~80 objects per person on every pass.
  To attach something to a hand or head, update it from `pose()`; it will not follow a bone by being its child.
- A lost graphics context rebuilds the whole Canvas (`ContextWatch` in `ui/Trouble.tsx`): render targets do not survive it.
- Guests stroll at `STROLL_SPEED`; Shift, the right trigger or a far-pulled joystick makes them run.
- Models with embedded textures must load through `plainImages` (`Props.tsx`): the production CSP refuses the
  default blob fetch. Check new models in a production build, the dev server has no CSP.
- `look.character` is optional. Looks saved without it get the closest person from `characterFor`.
- Rebuild the files from the downloads, in `apps/web` (needs ImageMagick; the originals are not in the
  repository): `node tools/characters.mjs <rocketbox folder>`, `node tools/surfaces.mjs <poly haven folder>`,
  and `tools/props.mjs` (usage in its header).
- Add a character: list its FBX and texture prefix in `tools/characters.mjs`, add it to `CHARACTER_IDS` and
  `CHARACTERS`, and add a portrait. All Rocketbox adults share one skeleton, so the clips fit.

## Scanned faces

Only in the realistic look. MediaPipe Face Landmarker (Apache-2.0, `public/face/`) finds 478 points on the guest's device.

1. `face/reader.ts` runs the detector in a worker (`worker.ts`), so the animation keeps the screen's pace; browsers whose workers
   cannot draw (Safari before 17) do the same work in the page. `face/scan.ts` judges each reading: first the picture from the front
   (one face, size, position, light, eyes open, held 0.65 s), then a circle with the head. `face/ring.ts` holds the 72 lines of the
   circle; those at the far left and right light up only once a good side picture was taken, so a full ring means a full scan.
   `face/stage.ts` draws frame, mesh, lines, arrow and check mark on one canvas; it glides between readings.
2. `face/warp.ts` `flatten` lays them into one 512x512 picture in the layout of the characters' head textures, evens out side
   light and replaces hair or a scarf at the edge with skin. `shapeOf` stores the points upright and without scale.
3. `PUT /api/me/face` stores picture, shape, skin and eye colour (`packages/shared/src/face.ts`, table `faces`). The server sets
   `look.face`; whatever a client sends there is ignored, so nobody can wear another guest's face.
4. `face/wear.ts` paints the picture into a copy of the head texture, moves the head's vertices, and tints bare skin on the body.
   1024 px for the guest's own avatar and the check-in preview, 512 px for others; one face at a time (`inTurn`).

- `face/points.json` holds the points of every character. **After changing a character** open `/face-points.html` on the dev
  server and save `window.points` to that file.
- The library sends usage figures to Google by default. `faceLibraryQuiet()` in `vite.config.ts` cuts that out, for the page and
  for the worker (Vite bundles workers with `worker.plugins` only), and stops the build when an update moves the code. The production CSP would block it too; it is
  sent with scripts as well, because a worker obeys the header of its own file.
- `'wasm-unsafe-eval'` in the CSP is there for this library only.

## Changing floors

`WorldScene` shows `LoadingCover` as soon as the lift is asked for, keeps the old floor (standing still) until the cover is painted, then mounts the
new one with the render loop off. `SceneGate` runs `prepare` (`three/ready.ts`) and the loop starts when it is done:

1. wait until `DefaultLoadingManager` is calm (9 s at most). Loads that three.js does not see must report: `track()`, or `itemStart`/`itemEnd`;
2. `gl.compile` for the screen, for pictures drawn for reflections, and for parts registered with `usePrepared` (things that show up later), then poll
   until the browser has built all of them in parallel;
3. keep the built-in shaders (`usedTimes++`), so the next visit finds them. Hand-written shaders are not kept: they get a new key every time and would pile up;
4. upload images in small portions, then `useFinish` work (reflections) and two frames.

Do not start heavy work with timers after a floor is shown; register it here. A room that will get an environment map starts with an empty one
(`SelfEnvironment`), because shaders with and without it differ.
