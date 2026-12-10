# Migration stages and validation

This plan accompanies the [analysis](README.md), [architecture](architecture.md) and [examples](examples.md). It is a proposed work sequence, not a record of completed implementation.

## Stages with independent acceptance gates

| Stage | Concrete change | Exit condition |
| --- | --- | --- |
| 0. Characterization | Capture existing frontend and admin behavior, real track fixtures, endpoint payloads and package/loading behavior. Record known lifecycle defects separately. | Reproducible fixtures for normal, error, retry, profile and editor replacement cases; agreed intentional behavior. |
| 1. Shared data/controller | Extract loader, normalizer and lifecycle; keep a legacy Leaflet adapter and `mapTrack` facade. Add cancellation, generation checks and explicit cleanup. | Current renderer works in frontend and admin through the boundary; no engine API leaks into controller/profile code. |
| 2. Shared presentation | Extract profile/min-max/download/recenter UI and adapter-independent highlighting. Scope references to a viewer instance. | Same profile units, track download and control behavior; repeat open/close/retry does not accumulate listeners or maps. |
| 3. ESM/package probe | Add isolated map build/loading path, pinned dependencies, worker assets, CSS and narrow serving rules. | Built package loads modules/worker on Apache and Nginx under the tested CSP, without disturbing another plugin's Leaflet. |
| 4. Leaflet 2 adapter | Port factories/classes/events; replace fullscreen plugin; resolve the magnifier decision. | 2D feature matrix passes on the pinned beta; stable/default release decision remains separate. |
| 5. MapLibre 2D adapter | Raster/style configuration, route/point layers, camera and shared controls/profile. | Same normalized route and behavior, source updates/style reloads work, GPU failure gives controlled configured fallback. |
| 6. Terrain | Separate DEM settings, terrain toggle, pitch/bearing and 2D degradation. | Mountain route remains usable with terrain on/off and under partial DEM failure; no change to stored/profile statistics. |
| 7. Release hardening | Browser/device tests, performance comparison, translations, docs/examples and reproducible ZIP validation. | All mandatory gates pass, known capability differences are documented, rollback is verified. |

Stages 4 and 5 can be separate change sets after the controller and asset boundaries are stable. Optional intermediate Leaflet 1.9.4 work should be its own dependency change, justified by a concrete compatibility problem. Do not mix the mapping project with the ongoing namespace migration or an unrelated Chart.js replacement.

## First three prototypes

1. **Module/package probe:** render a minimal Leaflet 2 map and MapLibre map from local packaged assets inside the actual WordPress host. Exercise `.mjs`/worker MIME/access, CSS, cache busting, CSP and coexistence with a foreign `window.L`. This resolves a concrete deployment risk before a larger rewrite.
2. **Shared route/profile probe:** use one multipart route and one profile payload for both adapters. Verify coordinate order, endpoints, current-point highlighting and instance cleanup. Include profile enabled with min/max disabled.
3. **Terrain/failure probe:** use a representative mountain route and an approved DEM. Inspect pitch, route visibility, markers behind terrain, missing DEM tiles, GPU loss and 2D fallback. Record source/encoding/coverage and device/browser details.

Success means observed behavior in the target host, not merely a demo that runs on a third-party documentation site.

## Validation matrix

| Area | Required cases | Evidence |
| --- | --- | --- |
| Geometry | Multipart/disconnected routes, empty/one-point lines, repeated points, zero coordinates, invalid/non-finite numbers, ±180 crossings, southern/western hemispheres, near-polar coordinates. | Normalizer assertions and identical accepted feature sets in both adapters. |
| Data access | Public, private/password-protected content; invalid/expired nonce; unreadable track; network abort; profile disabled/empty; profile-on/min-max-off. | Existing endpoint security preserved; UI reports the correct class of failure. |
| Lifecycle | Double load, rapid retries, destroy during fetch/import/style load, editor clear/re-upload, hidden tab then show, repeated fullscreen, window/container resize. | No stale callbacks, duplicate sources, retained timers/listeners or surviving map canvases/workers attributable to destroyed instances. |
| Rendering | Route color/width, start/end icons, coincident endpoints, waypoints/popups, min/max box, profile hover, download and recenter. | Side-by-side captures and interaction checks against current intended behavior. |
| MapLibre style | Raster and vector style; replacement before/after readiness; missing style asset; source-ID collision; repeated scene update. | Owned route/points/highlight/terrain restored exactly once; deterministic error/recovery. |
| Terrain | Enabled/disabled, exaggeration 1, bounded alternate value, missing DEM coverage, wrong encoding, network interruption, terrain toggle during load. | Usable route in 2D degradation; statistics unchanged; status does not falsely claim terrain is ready. |
| GPU | WebGL2 unavailable, initialization exception, later context loss/restoration failure. | One controlled fallback attempt to a configured raster Leaflet renderer, or actionable failure when fallback is unavailable. |
| Providers | `{s}`/`{r}`/`{apiKey}`, XYZ/TMS, 256/512 tiles, URL encoding, zoom limits, CORS, attribution and public-key restrictions. | No unexplained zoom/position shift, broken template or missing attribution. |
| Host integration | Classic/block themes, frontend/admin, other plugin's Leaflet, cache/minifier plugins, plugin directory URL with spaces/escaping, different base paths. | No global collisions, dependency-order races or hardcoded root URLs. |
| Assets/release | `.js`/`.mjs`, worker/shared chunks, CSS/icons, correct MIME, same-origin worker, CSP, cache upgrade from an older version, ZIP extraction. | Network trace from the built plugin; all required runtime resources served from intended locations. |
| Accessibility | Keyboard controls, focus in/out of fullscreen, reduced motion, touch scrolling, labeled waypoint markers, useful error text and route information without a map. | Manual browser checks on target desktop/mobile combinations. |
| Performance | Representative short, long and multipart tracks; many waypoints; cold/warm cache; repeated mounts; low-memory mobile GPU. | Measured baseline and candidate data, not unverified promises of speed or memory reduction. |

### Existing checks to retain or extend

- [Settings tests](../../tests/test-Settings.php), [predefined-layer tests](../../tests/test-PredefinedTileLayer.php) and [URL-validator tests](../../tests/test-TileLayerUrlValidator.php): old raster options/filters plus new typed configuration and safe fallback.
- [Leaflet path-rewriter tests](../../tests/test-MaybeLeafletPluginScriptPathRewriter.php), [wrapper tests](../../tests/test-LeafletWrapper.php) and [live HTTP runner](../../bin/tools/test-leaflet-wrapper.php): retain while the legacy adapter uses that serving path. Retiring them requires removing all consumers first.
- [Frontend theme tests](../../tests/test-FrontendThemeDefault.php) and decorator tests: unchanged rendering contracts, asset/config selection and instance-scoped host markup.
- [Release tests](../../bin/tools/release/tests/test-release.sh): generated runtime manifest, complete engine/worker/chunk assets, no development dependencies or private provider credentials in the package.
- Existing route/document PHPUnit suites: preserve parsers, protected access, displayable data and profile semantics. The first client-side normalization should not rewrite cache formats.

Add targeted JavaScript unit tests for normalization, controller state/fallback and profile-event binding, plus a browser harness for real adapters. The current npm manifests do not supply a test/build runner; introducing one is implementation work, with pinned tooling and documented commands. A mocked adapter suite cannot establish WebGL or native map behavior.

During implementation, run the established PHP/utility checks for changed subsystems according to [CONTRIBUTING](../../CONTRIBUTING.md). Do not run database-backed suites merely to validate this documentation proposal.

## Rollout and rollback

- Missing `mapEngine` means Leaflet. Preserve the existing raster setting and route-line preferences through upgrade.
- Allow controlled opt-in to the new renderer; do not switch all sites because a new engine was installed.
- Terrain availability depends on both the chosen engine and a valid provider. The UI should explain missing setup without hiding the route.
- Keep a known-working Leaflet implementation available during rollout, with a removable feature flag selecting the new adapter. A beta library should not become the only path before the release decision.
- Runtime fallback uses the site's approved raster configuration. A MapLibre vector style cannot be handed to Leaflet as a tile URL; absent a raster fallback, show the failure and retain textual/download content.
- Reverting to Leaflet should not erase MapLibre/DEM settings. MapLibre settings are inert when that engine is not selected.
- Remove the transitional facade/global bridge only after frontend, admin and extension examples no longer depend on it. Document that removal separately if it affects integrations.

## Documentation and examples to deliver with implementation

| Audience/artifact | Required content |
| --- | --- |
| Site administrator | Engine selection, 2D/3D distinction, basemap versus DEM, public API keys, provider attribution, browser/GPU fallback and troubleshooting. |
| Contributor guide | Pinned build commands, module/worker output locations, Apache/Nginx and CSP checks, normalizer/controller tests, browser fixtures and release asset checks. |
| Extension developer | Final provider/engine registry contracts, filter timing, supported capabilities, normalized coordinates, asynchronous readiness and cleanup. |
| Example extension | Register a raster provider usable by both engines; configure an approved style/DEM; select an engine for a route through the final public API. Clearly label any third-party credentials as placeholders. |
| Hook docs/inventory | Only actual implemented hooks, with validation/fallback behavior, argument types and version. Draft names do not belong in the inventory. |
| README/manual/screenshots | Describe the shipped capability precisely; do not imply that arbitrary maps become 3D or that GPX elevations supply global terrain. Regenerate README outputs from their authored sources. |
| Release notes | Default behavior, opt-in scope, known magnifier limitations, browser baseline, changed asset requirements and rollback instructions. |

## Official reading list

The documents link relevant manuals next to each design point. This index provides an implementation reading order; live manuals should be checked against the pinned library release.

| Topic | Reference |
| --- | --- |
| Leaflet version/2D API | [Current API reference and version selector](https://leafletjs.com/reference.html) |
| Leaflet 2 migration | [Tagged beta.4 migration guide](https://github.com/Leaflet/Leaflet/blob/v2.0.0-beta.4/MIGRATION.md) |
| Leaflet exact exports | [Tagged beta.4 source exports](https://github.com/Leaflet/Leaflet/blob/v2.0.0-beta.4/src/Leaflet.js) |
| Leaflet release gate | [beta.4 release](https://github.com/Leaflet/Leaflet/releases/tag/v2.0.0-beta.4) |
| MapLibre package baseline | [6.18.0 release](https://github.com/maplibre/maplibre-gl-js/releases/tag/v6.18.0) |
| MapLibre major-version changes | [Tagged v5-to-v6 guide](https://github.com/maplibre/maplibre-gl-js/blob/v6.0.0/docs/guides/v5-to-v6-migration-guide.md) |
| Module, worker and CSS setup | [MapLibre installation and CSP](https://maplibre.org/maplibre-gl-js/docs/) |
| Leaflet concepts in MapLibre | [Official migration guide](https://maplibre.org/maplibre-gl-js/docs/guides/leaflet-migration-guide/) |
| Camera, lifecycle and terrain methods | [Map API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) |
| Route updates | [GeoJSONSource API](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/) |
| Raster, vector, GeoJSON and DEM | [Style source specification](https://maplibre.org/maplibre-style-spec/sources/) |
| Terrain configuration | [Terrain specification](https://maplibre.org/maplibre-style-spec/terrain/) |
| Terrain implementation example | [3D terrain](https://maplibre.org/maplibre-gl-js/docs/examples/3d-terrain/) |
| Raster reuse | [Raster tile source example](https://maplibre.org/maplibre-gl-js/docs/examples/add-a-raster-tile-source/) |
| GPU failures | [WebGL support/error example](https://maplibre.org/maplibre-gl-js/docs/examples/check-if-webgl-is-supported/) |
| Large tracks/waypoint collections | [Large GeoJSON performance guide](https://maplibre.org/maplibre-gl-js/docs/guides/large-data/) |
| Coordinate/geometry rules | [RFC 7946](https://datatracker.ietf.org/doc/html/rfc7946) |
| WordPress module graph | [Registration](https://developer.wordpress.org/reference/functions/wp_register_script_module/) and [enqueue](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/) |

No runtime migration, dependency installation, provider selection or production benchmark is part of this documentation change.
