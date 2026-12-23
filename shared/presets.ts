/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Presets shared by the UI (cards) and the server (prompt text).
// `swatch` is a CSS gradient used as the card thumbnail.

export interface Preset { id: string; name: string; prompt: string; swatch: string; scenes?: string[] }

export const STYLES: Preset[] = [
  { id: "brutalist", name: "Brutalist", swatch: "linear-gradient(135deg,#8d8b86,#5f5d59 60%,#3e3d3b)",
    prompt: "Brutalist architecture: raw board-marked béton brut concrete, monolithic heavy volumes, deep-set recessed windows, chunky concrete fins and balcony slabs, weathered stains, minimal ornament" },
  { id: "mediterranean", name: "Mediterranean", swatch: "linear-gradient(135deg,#f3efe6,#e2c9a6 55%,#c46d42)",
    prompt: "Contemporary Mediterranean architecture: white lime render and warm terracotta brick, timber shutters and deep loggias, pergolas with climbing plants, flat roof terraces, Spanish city character" },
  { id: "modernisme", name: "Modernisme", swatch: "linear-gradient(135deg,#d9c7a3,#b08a5a 50%,#3f6b63)",
    prompt: "Catalan Modernisme (Barcelona Art Nouveau): sculpted sandstone facades, wrought-iron balconies, colourful trencadís mosaic details, stained glass, ornate window surrounds, applied within the given volumes" },
  { id: "scandi", name: "Scandinavian timber", swatch: "linear-gradient(135deg,#efe6d6,#c9a679 55%,#6f5a40)",
    prompt: "Scandinavian timber architecture: cross-laminated timber structure, vertical larch cladding weathered silver in places, large triple-glazed windows, black window frames, calm and minimal" },
  { id: "hightech", name: "High-tech glass", swatch: "linear-gradient(135deg,#cfe3ef,#7fa7bf 55%,#2f4a5c)",
    prompt: "High-tech architecture: unitised glass curtain wall with slim silver mullions, exposed steel details, reflective glazing showing the sky, crisp corporate look" },
  { id: "artdeco", name: "Art Deco", swatch: "linear-gradient(135deg,#efe3c8,#c7a45d 50%,#2d2a26)",
    prompt: "Art Deco architecture: pale limestone, strong vertical piers and fins, stepped setbacks expressed in the facade, bronze and gold metal details, geometric ornament at the base and crown" },
  { id: "parametric", name: "Parametric", swatch: "linear-gradient(135deg,#ffffff,#dfe3e6 50%,#9aa4ab)",
    prompt: "Parametric contemporary architecture: flowing white GRC fins and louvres wrapping the volumes, varying in rhythm across the facade, smooth seamless surfaces, futuristic but buildable" },
  { id: "japanese", name: "Japanese minimal", swatch: "linear-gradient(135deg,#e9e4da,#9b8f7c 55%,#2a2826)",
    prompt: "Japanese minimal architecture: charred shou sugi ban timber and smooth fair-faced concrete, fine timber screens and slatted louvres, deep eaves expressed as thin slabs, serene and precise" },
  { id: "industrial", name: "Industrial brick", swatch: "linear-gradient(135deg,#c9a08a,#97553c 55%,#3b2a24)",
    prompt: "Converted industrial architecture: dark red warehouse brick, black steel Crittall windows in large grids, exposed steel beams, loading doors converted to glazing" },
  { id: "biophilic", name: "Biophilic", swatch: "linear-gradient(135deg,#dfe9d2,#7fa36a 55%,#35502d)",
    prompt: "Biophilic architecture: planted terraces and balconies overflowing with trees and greenery, vertical gardens on the facade, timber and light concrete, lush and green" },
  { id: "postmodern", name: "Postmodern", swatch: "linear-gradient(135deg,#f2c6b4,#e7a33e 45%,#3f7fa8)",
    prompt: "Postmodern architecture: playful pastel and bold colour blocks, oversized classical references (round windows, giant arches, pediment motifs) applied to the facades, glossy tiles" },
  { id: "bauhaus", name: "Bauhaus", swatch: "linear-gradient(135deg,#ffffff,#e9e6df 50%,#d23b2b 85%,#1f3f8f)",
    prompt: "Bauhaus / International Style architecture: smooth white render, flat roofs, long horizontal ribbon windows with thin black steel frames, glazed stair towers, cantilevered balconies with tubular railings, strictly functional and asymmetric, occasional primary-colour accent" },
  { id: "neoclassical", name: "Neoclassical", swatch: "linear-gradient(135deg,#f6f1e6,#ddd2bb 55%,#9c8f75)",
    prompt: "Neoclassical architecture: pale limestone ashlar, symmetrical facades, giant-order fluted columns and pilasters, pediments, entablatures with cornices, tall sash windows with stone surrounds, rusticated base; domes are coffered stone or lead-clad, arches are dressed stone with keystones" },
  { id: "gothic", name: "Gothic revival", swatch: "linear-gradient(135deg,#d8d2c4,#8f8673 55%,#3c3a36)",
    prompt: "Gothic revival architecture: grey and honey sandstone, pointed lancet arches, tracery windows with stained glass, buttresses and pinnacles, steep slate roofs, crockets and carved finials; spires are stone with crockets, vaults and arches are pointed" },
  { id: "haussmann", name: "Haussmann", swatch: "linear-gradient(135deg,#efe6d3,#d1c09b 55%,#5b6670)",
    prompt: "Parisian Haussmann architecture: cream limestone facades, continuous wrought-iron balconies on the 2nd and 5th floors, tall French windows, carved stone details, zinc mansard roofs with dormers and chimney stacks, shopfronts at street level" },
  { id: "midcentury", name: "Mid-century modern", swatch: "linear-gradient(135deg,#f1e3c6,#d59a4a 50%,#3f5a4c)",
    prompt: "Mid-century modern architecture: floor-to-ceiling glass walls, thin flat roofs with deep overhangs, warm teak and walnut timber, stacked stone feature walls, breeze-block screens, slender steel posts, warm optimistic 1950s–60s character" },
  { id: "adobe", name: "Desert adobe", swatch: "linear-gradient(135deg,#efd2b0,#c98f5e 55%,#7a4a2c)",
    prompt: "Desert adobe and rammed-earth architecture: thick earthen walls in warm ochre with visible rammed-earth strata, softly rounded parapets and edges, small deep window openings, timber vigas and lintels, shaded courtyards, xeriscape planting" },
  { id: "tropical", name: "Tropical modernism", swatch: "linear-gradient(135deg,#e6efe0,#8fb68a 50%,#3c4a3b)",
    prompt: "Tropical modernism: deep shaded verandas, perforated concrete and timber brise-soleil screens, open breezeways, wide overhanging roofs, warm timber and fair-faced concrete, lush tropical planting climbing the facade" },
  { id: "soviet", name: "Soviet modernism", swatch: "linear-gradient(135deg,#d7d5cf,#9b9890 50%,#4a5560)",
    prompt: "Soviet modernism: monumental precast and in-situ concrete, bold sculptural forms, repetitive panel modules, heroic cantilevers, mosaic murals and relief panels, weathered textures" },
  { id: "cyberpunk", name: "Cyberpunk", swatch: "linear-gradient(135deg,#1b1530,#6a2c91 50%,#ff3fa4 80%,#2ee6ff)",
    prompt: "Cyberpunk architecture: dark wet concrete and metal cladding, dense neon signage in pink, cyan and violet, holographic billboards, exposed pipes and cables, LED strips outlining the volumes, rain-slick reflective ground, futuristic yet grimy" },
  { id: "solarpunk", name: "Solarpunk", swatch: "linear-gradient(135deg,#fdf3c4,#9fd37a 50%,#2f8f6a)",
    prompt: "Solarpunk architecture: optimistic and green, light timber and glass, integrated solar panels and solar glass, rooftop gardens and vertical farms, wind turbines and rain-water features, people cycling, bright natural colours" },
  { id: "masstimber", name: "Mass timber", swatch: "linear-gradient(135deg,#f5e6cf,#d3a874 50%,#8a5d34)",
    prompt: "Mass timber architecture: exposed cross-laminated timber and glulam structure visible behind high-performance glazing, slatted timber façade fins, planted terraces, warm honey-coloured wood, contemporary and sustainable" },
  { id: "moorish", name: "Moorish / Andalusian", swatch: "linear-gradient(135deg,#f6ecd9,#d9b07a 50%,#2f6f8f)",
    prompt: "Moorish / Andalusian architecture: whitewashed and ochre walls, horseshoe and multifoil arches, intricate zellige tilework and carved stucco, timber mashrabiya screens, inner patios with fountains and orange trees, terracotta roof tiles; domes have ribbed or tiled surfaces" },
  { id: "clay", name: "White model", swatch: "linear-gradient(135deg,#ffffff,#eeeeec 60%,#cfcfcb)",
    prompt: "an architectural presentation model: everything in matte white card and light basswood, laser-cut window openings, tiny white model trees and scale figures, studio photograph of a physical model" },
];

export const SETTINGS: Preset[] = [
  { id: "plaza", name: "City plaza", swatch: "linear-gradient(135deg,#e8dcc8,#b9a68a)", prompt: "a paved European city plaza with street trees, people walking, cafe tables, surrounded by older 5-6 storey city blocks" },
  { id: "waterfront", name: "Waterfront", swatch: "linear-gradient(135deg,#cfe4ee,#6f9db5)", prompt: "a harbour waterfront promenade with water in front, boats, a wide boardwalk and people" },
  { id: "forest", name: "Forest clearing", swatch: "linear-gradient(135deg,#d6e4c9,#4f6e45)", prompt: "a clearing in a pine and birch forest, natural ground with moss and stones, trees all around" },
  { id: "desert", name: "Desert", swatch: "linear-gradient(135deg,#f1dcb5,#c48d55)", prompt: "a dry desert landscape with sand, rocks, cacti and distant mountains" },
  { id: "snow", name: "Snowy mountains", swatch: "linear-gradient(135deg,#f5f8fb,#9fb2c4)", prompt: "a snowy alpine slope with snow-covered ground, pine trees and mountain peaks behind" },
  { id: "dense", name: "Dense city", swatch: "linear-gradient(135deg,#d8d2cf,#5b5f6b)", prompt: "a dense modern city street with towers around, traffic, crosswalks, signage and busy pedestrians" },
  { id: "suburb", name: "Suburb", swatch: "linear-gradient(135deg,#e3ebd8,#93ad7c)", prompt: "a quiet green suburban street with lawns, low houses, hedges and parked cars" },
  { id: "studio", name: "Studio base", swatch: "linear-gradient(135deg,#f3f3f1,#cfcfcc)", prompt: "a seamless light grey studio base, nothing else around, like a model photographed in a studio" },
];

// Time of day
export const LIGHTS: Preset[] = [
  { id: "dawn", name: "Dawn", swatch: "linear-gradient(135deg,#f6d2c4,#9fb0d6)", prompt: "dawn, first light, the sun just below the horizon, soft pink and pale blue sky, cool shadows" },
  { id: "morning", name: "Morning", swatch: "linear-gradient(135deg,#fff3d6,#a9cbe6)", prompt: "clear morning, low fresh sun from the side, long cool-edged shadows" },
  { id: "noon", name: "Midday", swatch: "linear-gradient(135deg,#ffffff,#9cc8ef)", prompt: "midday, high sun, short crisp shadows, bright even light" },
  { id: "golden", name: "Golden hour", swatch: "linear-gradient(135deg,#ffe2a8,#e98b3a)", prompt: "late-afternoon golden hour, warm low sun, long soft shadows" },
  { id: "blue", name: "Dusk", swatch: "linear-gradient(135deg,#8fa6d8,#2b3557)", prompt: "dusk / blue hour, about 20 minutes after sunset: the sun has set, deep cobalt-blue sky with a faint warm glow low on the horizon, no direct sunlight, soft even ambient light, warm interior lights glowing in many windows, street lights just switched on" },
  { id: "night", name: "Night", swatch: "linear-gradient(135deg,#3a3f5c,#0d0f1a)", prompt: "true night, about two hours after sunset: near-black navy sky (a few stars or the moon are fine), no daylight anywhere. The scene is dark and lit only by artificial light: warm glowing windows, street lamps, shop fronts, facade and garden lights, with pools of light on the ground and deep darkness between them. Exposed like a real night photograph: the whole image is much darker than a day photo; unlit walls, roofs, streets and trees go deep blue-grey to near black, and only the light sources and what they light up are bright" },
];
export const WEATHERS: Preset[] = [
  { id: "clear", name: "Clear", swatch: "linear-gradient(135deg,#e9f5ff,#7fb6e8)", prompt: "clear sky, no clouds" },
  { id: "cloudy", name: "Partly cloudy", swatch: "linear-gradient(135deg,#ffffff,#b9c9d8)", prompt: "partly cloudy sky with large white clouds, sun breaking through" },
  { id: "overcast", name: "Overcast", swatch: "linear-gradient(135deg,#eeeeee,#a9adb2)", prompt: "fully overcast grey sky, soft diffuse light, no hard shadows" },
  { id: "rain", name: "Rain", swatch: "linear-gradient(135deg,#c9d2da,#5d6b78)", prompt: "steady rain, wet reflective ground with puddles and reflections, rain streaks, people with umbrellas, darker sky" },
  { id: "storm", name: "Storm", swatch: "linear-gradient(135deg,#8a93a3,#262c38)", prompt: "dramatic storm, heavy dark clouds, strong wind, heavy rain, wet streets" },
  { id: "snow", name: "Snow", swatch: "linear-gradient(135deg,#ffffff,#c9d6e3)", prompt: "snowing, fresh snow on roofs, ledges, balconies, trees and the ground, soft white light, people in winter coats" },
  { id: "fog", name: "Fog", swatch: "linear-gradient(135deg,#f2f2f0,#c2c6c8)", prompt: "dense fog / mist, distant buildings fading into the haze, muted colours" },
];
export const SEASONS: Preset[] = [
  { id: "spring", name: "Spring", swatch: "linear-gradient(135deg,#fbe3ec,#9ccc8a)", prompt: "spring: fresh light-green leaves, blossoming trees, flowers in planters" },
  { id: "summer", name: "Summer", swatch: "linear-gradient(135deg,#fff2b8,#4f9a4a)", prompt: "summer: full deep-green trees, people in light clothes" },
  { id: "autumn", name: "Autumn", swatch: "linear-gradient(135deg,#f6c27a,#a4471e)", prompt: "autumn: trees in orange, red and yellow, fallen leaves on the ground, people in jackets" },
  { id: "winter", name: "Winter", swatch: "linear-gradient(135deg,#eef3f8,#7b8794)", prompt: "winter: bare leafless trees, people in coats and scarves" },
];


export const ID_COLORS = [
  [230, 60, 60], [60, 120, 235], [70, 200, 90], [240, 200, 40], [200, 70, 220],
  [40, 210, 210], [255, 140, 30], [140, 90, 40], [150, 150, 255], [255, 120, 170],
] as const;
export const ID_NAMES = ["red", "blue", "green", "yellow", "magenta", "cyan", "orange", "brown", "lavender", "pink"];

export const ASPECTS = ["1:1", "4:3", "3:2", "16:9", "3:4"] as const;
/** All ratios the model accepts (a site photo snaps to the closest one). */
export const ALL_ASPECTS = ["1:1", "5:4", "4:3", "3:2", "16:9", "21:9", "4:5", "3:4", "2:3", "9:16"] as const;
export const nearestAspect = (r: number) => [...ALL_ASPECTS].sort((a, b) => Math.abs(Math.log(aspectValue(a) / r)) - Math.abs(Math.log(aspectValue(b) / r)))[0];
export type Aspect = (typeof ALL_ASPECTS)[number];
export const aspectValue = (a: string) => { const [w, h] = a.split(":").map(Number); return w / h; };

export interface VolumeInfo { name: string; floors: number; height: number; idIndex: number; shape?: string; floored?: boolean }

const volText = (v: VolumeInfo) => `${ID_NAMES[v.idIndex % ID_NAMES.length]} = "${v.name}"${v.shape ? `, ${v.shape}` : ""}, ${v.floored === false ? `${v.height.toFixed(1)} m tall` : `${v.floors} storey${v.floors === 1 ? "" : "s"} (${v.height.toFixed(1)} m)`}`;
const SHAPE_NOTE = "Volumes that are not plain blocks (cylinders, domes, vaults, arches, columns, pitched roofs, wedges, pyramids, spires) keep exactly that form and curvature: build them as that architectural element in the chosen style.";

export function buildRenderPrompt(o: { styleId: string; settingId: string; lightId: string; weatherId?: string; seasonId?: string; extra?: string; volumes: VolumeInfo[] }) {
  const s = STYLES.find((p) => p.id === o.styleId) ?? STYLES[0];
  const set = SETTINGS.find((p) => p.id === o.settingId) ?? SETTINGS[0];
  const l = LIGHTS.find((p) => p.id === o.lightId) ?? LIGHTS[3];
  const w = WEATHERS.find((p) => p.id === o.weatherId), se = SEASONS.find((p) => p.id === o.seasonId);
  const vols = o.volumes
    .map(volText)
    .join("; ");
  return `Render this 3D gray-box massing model as a photoreal architectural photograph.
STYLE: ${s.prompt}.
SETTING: ${set.prompt}.
TIME OF DAY: ${l.prompt}.${w ? `\nWEATHER: ${w.prompt}.` : ""}${se ? `\nSEASON: ${se.prompt}.` : ""}${o.extra?.trim() ? `\nDETAILS: ${o.extra.trim()}` : ""}
CAMERA LOCK: this is a render pass, not a new photo. Use exactly the same camera position, lens, perspective and horizon line as the input. Do not zoom, crop, pan, rotate or reframe. Every building edge must land on the same pixels as the input, so the output can be overlaid on the input and match perfectly. The buildings occupy exactly the same area and position in the frame. The grid is only the ground plane for reference; replace it with the setting.
GEOMETRY LOCK: keep the exact silhouette, heights, widths, angles and proportions of every volume. Do not add, remove, extend, rotate or reshape any volume. Flat roofs on plain blocks unless the style needs a parapet. ${SHAPE_NOTE}
The second image is an object-ID map of the same frame: each flat colour marks exactly the pixels one volume occupies. The finished buildings must fill exactly those pixels. Volumes: ${vols}.`;
}

/* ---------- Layers: ID matte, depth, elements and clean plates ---------- */
export const SEG_PALETTE: [number, number, number][] = [
  [255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [255, 0, 255], [0, 255, 255], [255, 128, 0],
  [128, 0, 255], [0, 128, 0], [128, 0, 0], [0, 0, 128], [128, 128, 128], [255, 255, 255], [0, 0, 0],
];
export const SEG_NAMES = ["red", "green", "blue", "yellow", "magenta", "cyan", "orange", "purple", "dark green", "maroon", "navy", "grey", "white", "black"];
const hex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

export const SEG_PROMPT = `Create an object segmentation ID matte of this image, like a Cryptomatte render pass.
Same exact framing, size and alignment as the input: every region must sit on exactly the same pixels as the object in the photo.
Fill each distinct object or surface with ONE flat solid colour: no shading, no texture, no gradients, no outlines, no anti-aliasing, no text.
Use only these colours: ${SEG_PALETTE.map((c, i) => `${hex(c)} ${SEG_NAMES[i]}`).join(", ")}.
Segment: each separate building volume as its own colour, plus sky, ground/pavement, road, grass, water, trees/vegetation, people, vehicles, street furniture.`;

export const DEPTH_PROMPT = `Create a depth map of this image, like a Z-depth render pass.
Same exact framing, size and alignment as the input: every edge must sit on exactly the same pixels.
Grayscale only: nearest surfaces pure white, farthest surfaces and sky pure black, smooth linear falloff in between.
Sharp clean edges between objects at different distances. No textures, no lighting, no colour, no text.`;

const LOCK = "Keep exactly the same framing, size, perspective and pixel position as the input image, so the result can be overlaid on the original and line up perfectly. Do not move, scale or redraw the object differently.";

export const elementPrompt = (what: string) => `Image 1 is a photo. Image 2 is a mask: white marks the visible part of ${what || "the selected object(s)"}.
Extract that object as a complete, isolated element and output a PNG with a fully transparent background (real alpha channel), only the object visible.
Reconstruct every part of the object that is hidden behind other things (trees, people, poles, other buildings) so it is whole, continuous and clean, matching its materials and windows. Remove everything that is not part of the object. ${LOCK}`;

export const platePrompt = (what: string) => `Image 1 is a photo. Image 2 is a mask: white marks ${what || "the selected object(s)"}.
Remove that completely and fill the area with what would be behind it, so the scene looks natural as if it was never there (background buildings, sky, street, paving, landscape). Do not put a new building in its place. Keep everything outside the mask unchanged. ${LOCK}`;

/* ---------- Cutaway: floor lift, dollhouse and construction stages ---------- */
export const CUT_PROMPTS = {
  plate: `This photo shows a building that has been cut down to its lowest floor. The MAGENTA area is where the demolished upper floors were: it is now open air. The ORANGE area is the top of the remaining lowest floor.
1) Fill the magenta area with what is far behind: the surroundings continuing naturally (city, streets, trees, landscape, sky — whatever surrounds it in the photo). Absolutely no building, tower, box, extension or roof structure inside the magenta area; neighbouring buildings end exactly at their current edges.
2) The remaining building is exactly ONE storey high everywhere: no wall, column, corner pier, stair core or roof structure rises above the orange area. In the orange area show that floor seen from above as an architectural plan cut: wall stubs cut cleanly about 1.2 m high with a clean concrete section on top, and the furnished interior visible from above (rooms, furniture, timber floors, plants, a few people).
Keep every pixel outside the magenta and orange areas exactly unchanged (same camera, framing, positions). No magenta or orange tint may remain.`,
  floor: `This photo shows a building cut horizontally like an architectural model with its upper floors lifted off. The ORANGE area is the top of the cut: the exposed floor seen from above.
In the orange area show that floor as an architectural plan cut: wall stubs cut cleanly about 1.2 m high with a clean concrete section on top of the outer and inner walls, and the furnished apartments visible from above: interior walls, doors, kitchen, living room with sofa and rug, dining table, bedrooms with beds, bathroom, timber floors, plants, a few people. The building ends exactly at the top edge of the orange area: nothing rises above it.
Keep the facade below the cut exactly as it is (same materials, windows, balconies) and keep every other pixel exactly unchanged: same camera, framing, positions. No orange tint may remain.`,
  dollhouse: `Image 1 is a photo. Image 2 is a gray-box cutaway guide of the same frame: the marked building's street-facing walls are removed and each floor slab is drawn.
Edit image 1 so that building becomes an architectural dollhouse cutaway matching the guide exactly: same slab heights and positions, the walls facing the camera removed so the floors are open, interior back walls visible. Fill each floor with a different, realistic furnished interior in natural materials (plaster walls, oak floors, linen, plants), warm lamps on, a few people. Show the cut edges of slabs and side walls as clean section cuts, and keep the original facade materials on the walls that remain. Realistic architectural visualisation, not colourful or toy-like.
Keep exactly the same camera, framing, perspective and pixel position as image 1; everything outside that building stays identical.`,
  plot: `This photo has a MAGENTA area where a building stood. Replace the magenta area with an empty construction plot ready to build on: flat cleared earth and gravel at street level, a construction site hoarding / fence along the plot edges, a site cabin, and behind it whatever is behind (the surroundings continuing naturally, sky where open). There is NO building, frame or structure on the plot. Neighbouring buildings end exactly at their current edges.
Keep every pixel outside the magenta area exactly unchanged: same camera, framing, positions. No magenta may remain.`,
  dig: `This photo shows an empty construction plot. The CYAN area marks the building footprint. Turn the cyan area into the start of construction: an excavated foundation pit with concrete footings and rebar cages, an excavator, a concrete mixer truck, workers in hi-vis vests and hard hats. Nothing rises above ground level yet except machines.
Keep every pixel outside the cyan area exactly unchanged: same camera, framing, positions. No cyan tint may remain.`,
  frame: `This photo shows a construction site. The CYAN area is exactly the volume a building under construction occupies right now. Fill the cyan area with a bare reinforced-concrete frame under construction: columns, floor slabs with visible edges, stairs core, formwork and props on the top level, safety netting and edge barriers, a few workers. No facade, no windows, no finishes yet; you can see through the frame to what is behind. The top of the cyan area is the top of the frame.
Keep every pixel outside the cyan area exactly unchanged: same camera, framing, positions. No cyan tint may remain.`,
  facade: `Image 1 is the finished building. Show the same building a few weeks before completion: the structure and volume are identical, the lower floors already have their finished facade and windows, the upper floors are still wrapped in scaffolding with green safety netting, some facade panels being lifted into place, construction fence at street level.
Keep the building's exact silhouette and position, and keep everything that is not this building exactly as in image 1: same camera, framing, perspective and pixel positions.`,
  plateShell: `This photo shows a building element (a dome, vault or pitched roof) cut horizontally near its base. The MAGENTA area is where the removed upper part was: it is now open air. The ORANGE area is the cut, seen from above.
1) Fill the magenta area with what is behind it: the surroundings continuing naturally (city, other parts of the building, sky). Absolutely nothing rises above the cut.
2) In the orange area show the cut: the thin shell wall cut cleanly as a section (stone or concrete edge), and through it the interior below: the floor of the hall, a few people, furniture appropriate to the building.
Keep every pixel outside the magenta and orange areas exactly unchanged (same camera, framing, positions). No magenta or orange tint may remain.`,
  plateSolid: `This photo shows a solid architectural element (columns, a spire, a pyramid, an arch or a sloped mass) cut horizontally near its base. The MAGENTA area is where the removed upper part was: it is now open air. The ORANGE area is the cut face, seen from above.
1) Fill the magenta area with what is behind it: the surroundings or the building behind, continuing naturally, sky where open. Nothing rises above the cut.
2) The ORANGE area is a clean horizontal saw-cut through SOLID material: show it as a flat, smooth section of that element's material (solid stone, marble or concrete, with its grain), with crisp edges. It is solid all the way through: no interior, no rooms, no hollow.
Keep every pixel outside the magenta and orange areas exactly unchanged (same camera, framing, positions). No magenta or orange tint may remain.`,
  floorShell: `This photo shows a building element (a dome, vault or pitched roof) cut horizontally like an architectural model with its top lifted off. The ORANGE area is the cut, seen from above.
Show the thin shell cut cleanly as a section (stone or concrete edge) and, inside it, the hollow interior: the inner surface of the shell (coffers, plaster, ribs or timber, as fits the style) and the hall floor below with a few people. Nothing rises above the cut.
Keep the outside of the element below the cut exactly as it is, and keep every other pixel exactly unchanged: same camera, framing, positions. No orange tint may remain.`,
  floorSolid: `This photo shows a solid architectural element (columns, a spire, a pyramid, an arch or a sloped mass) cut horizontally like an architectural model, its top lifted off. The ORANGE area is the cut face, seen from above.
Show the orange area as a clean, flat, smooth saw-cut through SOLID material: the element's own material (stone, marble, concrete) with its grain, crisp edges. Solid all the way through: no interior, no rooms, no hollow. Nothing rises above the cut.
Keep the element below the cut exactly as it is, and keep every other pixel exactly unchanged: same camera, framing, positions. No orange tint may remain.`,
  dollShell: `Image 1 is a photo. Image 2 is a gray-box cutaway guide of the same frame: the marked element (a dome, vault, roof, round tower or courtyard block) is cut in half vertically, the half facing the camera removed; light gray shows its inside surfaces, slabs show floors where it has them.
Edit image 1 so that element becomes an architectural cutaway matching the guide exactly: the cut edge of the shell shown as a clean section, the inner surface visible (coffered or painted dome interior, vault ribs, roof timbers, or furnished floors in a tower), the space inside with a few people. Realistic architectural visualisation, natural materials.
Keep exactly the same camera, framing, perspective and pixel position as image 1; everything outside that element stays identical.`,
  frameShell: `This photo shows a construction site. The CYAN area is exactly the part of a dome, vault or roof that is built so far. Fill the cyan area with that element under construction: its structural ribs or timber centering and formwork, partly closed with masonry or panels, scaffolding around it, a few workers. Nothing above the top of the cyan area.
Keep every pixel outside the cyan area exactly unchanged: same camera, framing, positions. No cyan tint may remain.`,
  frameSolid: `This photo shows a construction site. The CYAN area is exactly the part of a solid stone element (columns, a spire, a pyramid, an arch) that is built so far. Fill the cyan area with that element partly built: stone courses or column drums being stacked, mortar, timber scaffolding and a small crane or hoist, a few masons. Nothing above the top of the cyan area.
Keep every pixel outside the cyan area exactly unchanged: same camera, framing, positions. No cyan tint may remain.`,
  renoStripBuilding: `Image 1 is a photo of a building before renovation. Image 2 is the same building after its renovation (for reference only: it tells you which parts will change).
Show image 1 at the START of the renovation works: scaffolding with safety netting on the parts that are being renovated, old elements being stripped out (old windows, render, roof tiles as appropriate), a skip and stacked materials, a small crane or hoist, a few workers in hi-vis. Nothing of the new finish is visible yet.
Keep everything that is not being renovated exactly as in image 1: same camera, framing, perspective, street, other buildings, people and light.`,
  renoStripInterior: `Image 1 is a photo of a room before renovation. Image 2 is the same room after its renovation (for reference only: it tells you which parts will change).
Show image 1 at the START of the renovation works: furniture removed, dust sheets, old flooring ripped up showing the bare screed, patched fresh plaster on the walls, a stepladder, tools, buckets, work lights, cables. It is still the same room: same walls, window and door positions, same camera, framing and perspective.`,
  renoStripOutdoor: `Image 1 is a photo of an outdoor space before renovation. Image 2 is the same space after its renovation (for reference only: it tells you which parts will change).
Show image 1 at the START of the landscape works: old paving broken up, soil dug out, a mini digger or wheelbarrow, piles of gravel, sand and stacked new paving slabs, young plants in pots waiting, a few workers. Keep the surrounding buildings, walls that stay, sky and light, same camera, framing and perspective.`,
  renoWorks: `Image 1 is a place BEFORE its renovation, image 2 is the same place AFTER it. Show the same place HALFWAY through the renovation works: roughly half of the changes are finished exactly like image 2, the other half is still under works (scaffolding, unfinished surfaces, materials, tools, a few workers).
Same camera, framing, perspective and light as both images; everything that does not change between image 1 and image 2 stays exactly the same.`,
  behind: `This photo has a MAGENTA area covering a building. Remove that building completely: fill the magenta area with exactly what would be visible if the building had never existed — the street, paving or plaza continuing at ground level, the hidden walls of the neighbouring buildings, trees, the city further back and the sky. There is NO building, tower, box or structure in its place. Neighbouring buildings end exactly at their current edges.
Keep every pixel outside the magenta area exactly unchanged: same camera, framing, positions. No magenta may remain.`,
  depth: DEPTH_PROMPT,
} as const;
export type CutOp = keyof typeof CUT_PROMPTS;

export function relightPrompt(o: { lightId: string; weatherId?: string; seasonId?: string; extra?: string }) {
  const l = LIGHTS.find((p) => p.id === o.lightId) ?? LIGHTS[3];
  const w = WEATHERS.find((p) => p.id === o.weatherId), se = SEASONS.find((p) => p.id === o.seasonId);
  return `Change the time of day, weather and season of this architectural photograph.
TIME OF DAY: ${l.prompt}.${w ? `\nWEATHER: ${w.prompt}.` : ""}${se ? `\nSEASON: ${se.prompt}.` : ""}${o.extra?.trim() ? `\nALSO: ${o.extra.trim()}.` : ""}${w && ["rain", "storm", "fog", "overcast", "snow"].includes(w.id) && l.id !== "blue" && l.id !== "night" ? `
NO SUNSHINE: the weather wins over the time of day. The sun is hidden behind thick cloud: no direct sunlight, no hard shadows, no sunlit facades; the light is soft, flat and grey${l.id === "golden" || l.id === "dawn" ? ", with only a faint warm tint in the clouds" : ""}.` : ""}${l.id === "blue" || l.id === "night" ? `
NO SUN: the sun is below the horizon. Remove every sun-cast shadow and every sunlit highlight from the input: no hard directional shadows on facades, roofs, ground, trees, cars or people, no bright sunlit faces. Relight the whole scene from the sky and the artificial lights${l.id === "night" ? "; the only visible shadows are soft ones around lamps and lit windows, and unlit areas fall into darkness" : ""}. Do not just darken or tint the day image.` : ""}
Change only the light, the sky, shadows, weather effects (wet reflective ground, rain, snow on roofs and ground, fog), vegetation colour for the season, people's clothing, and lit windows / street lights when it is dark.
Keep the architecture, materials, camera, lens, framing, perspective and every building, tree, person and object exactly where it is, so the result overlays the original pixel for pixel. Do not add, remove, move or reshape any building.`;
}

/** Site mode: build the massing into a real photo. */
export function buildSitePrompt(o: { styleId: string; lightId: string; weatherId?: string; seasonId?: string; matchPhoto: boolean; extra?: string; volumes: VolumeInfo[] }) {
  const s = STYLES.find((p) => p.id === o.styleId) ?? STYLES[0];
  const l = LIGHTS.find((p) => p.id === o.lightId) ?? LIGHTS[3];
  const w = WEATHERS.find((p) => p.id === o.weatherId), se = SEASONS.find((p) => p.id === o.seasonId);
  const vols = o.volumes.map(volText).join("; ");
  const light = o.matchPhoto
    ? "LIGHT: match the existing photo exactly (same sun direction, time of day, weather, colour and grain); cast shadows consistent with the photo."
    : `TIME OF DAY: ${l.prompt}.${w ? `\nWEATHER: ${w.prompt}.` : ""}${se ? `\nSEASON: ${se.prompt}.` : ""}\nApply this light and weather to the whole photo, keeping its content.`;
  return `Image 1 is a real photograph of a site. Image 2 is the same photograph with gray massing boxes placed into it, and image 3 is the object-ID map of those boxes in the same frame.
Build new photoreal buildings into the photograph exactly where the gray boxes are, as if they had always been there.
STYLE: ${s.prompt}.
${light}${o.extra?.trim() ? `\nDETAILS: ${o.extra.trim()}` : ""}
CAMERA LOCK: output the same photo: same camera, lens, framing, perspective and pixel positions as image 1. Do not zoom, crop or reframe.
GEOMETRY LOCK: each new building fills exactly the pixels of its box (image 3), with the same silhouette, height, width and angles. ${SHAPE_NOTE} Volumes: ${vols}.
Keep everything else in the photo unchanged: existing buildings, streets, trees, cars and people stay exactly as they are; where an existing object stands in front of a box, it stays in front of the new building. Ground the new buildings with realistic contact shadows and entrances at street level.`;
}

/* ---------- Renovate: architectural element matte, material swap, renovation ---------- */
export const PART_PALETTE: [number, number, number][] = [
  [255, 0, 0], [0, 0, 255], [255, 255, 0], [255, 0, 255], [0, 255, 0], [255, 128, 0], [0, 255, 255], [128, 0, 255], [0, 0, 0],
];
export type Scene = "building" | "interior" | "outdoor";
export const SCENES: { id: Scene; name: string }[] = [{ id: "building", name: "Building" }, { id: "interior", name: "Interior" }, { id: "outdoor", name: "Outdoor space" }];
const matte = (intro: string, rows: string[], other: string) => `${intro}
Same exact framing, size and alignment as the input: every region must sit on exactly the same pixels as in the photo.
Fill each element with ONE flat solid colour, no shading, texture, gradients, outlines or text:
${rows.map((r, i) => `- pure ${["RED #FF0000", "BLUE #0000FF", "YELLOW #FFFF00", "MAGENTA #FF00FF", "GREEN #00FF00", "ORANGE #FF8000", "CYAN #00FFFF", "PURPLE #8000FF"][i]}: ${r}`).join("\n")}
${other} is pure BLACK #000000.`;
export const PARTS_BY_SCENE: Record<Scene, { names: string[]; what: string[]; prompt: string }> = {
  building: {
    names: ["Walls / cladding", "Glass", "Frames & shutters", "Balconies & railings", "Roof", "Ground floor", "Trims & columns", "Paving", "Other"],
    what: ["the facade wall surfaces and cladding", "the window and door glass", "the window frames, mullions, shutters and doors",
      "the balconies, slab edges and railings", "the roof surfaces and roof terraces", "the ground floor / shopfronts", "the trims, cornices, bands and columns", "the paving and ground", "these surfaces"],
    prompt: matte("Create an architectural element ID matte of this image, like a render pass. Only the MAIN building(s) (the one the image is about) are segmented, by element.", [
      "facade wall surfaces and cladding (the main wall material)", "window and door glass", "window frames, mullions, shutters, doors", "balconies, slab edges, balustrades and railings",
      "roof surfaces, roof terraces, parapet tops", "ground floor / shopfronts / arcade / plinth", "trims: cornices, bands, columns, pilasters, frames around openings", "paving and ground around the building"],
      "Everything else (other buildings, sky, trees, people, cars, street furniture)"),
  },
  interior: {
    names: ["Walls", "Window glass", "Doors & frames", "Lighting & fixtures", "Ceiling", "Kitchen & built-ins", "Furniture", "Floor", "Other"],
    what: ["the wall surfaces", "the window glass", "the doors, door frames and window frames", "the lamps, light fittings, radiators and fixtures",
      "the ceiling", "the kitchen units, counters and built-in cabinets", "the furniture (sofas, tables, chairs, beds, shelves)", "the floor", "these surfaces"],
    prompt: matte("Create an interior element ID matte of this room photo, like a render pass.", [
      "wall surfaces", "window glass (and the view through it)", "doors, door frames, window frames, skirting", "lamps, light fittings, radiators, AC units, switches",
      "the ceiling", "kitchen units, worktops, built-in cabinets and wardrobes", "free-standing furniture: sofas, armchairs, tables, chairs, beds, shelves, sideboards", "the floor"],
      "Everything else (people, plants, rugs, small objects, decor)"),
  },
  outdoor: {
    names: ["Building walls", "Glass", "Walls & fences", "Furniture & objects", "Planting & lawn", "Structures", "Water", "Paving & ground", "Other"],
    what: ["the walls of the buildings", "the window and door glass", "the garden walls and fences", "the outdoor furniture and loose objects",
      "the planting, lawn and trees", "the sheds, pergolas, steps and small structures", "the water (pool, pond, fountain)", "the paving and hard ground", "these surfaces"],
    prompt: matte("Create a landscape element ID matte of this outdoor photo, like a render pass.", [
      "walls of buildings bordering the space", "window and door glass", "garden walls, boundary walls and fences", "outdoor furniture, bins and loose objects",
      "planting, lawn, shrubs and trees", "sheds, pergolas, steps, terraces, small structures", "water: pools, ponds, fountains", "paving, gravel, concrete and bare ground"],
      "Everything else (sky, distant scenery, people, cars)"),
  },
};
export const PART_NAMES = PARTS_BY_SCENE.building.names;
export const PART_WHAT = PARTS_BY_SCENE.building.what;
export const PARTS_PROMPT = PARTS_BY_SCENE.building.prompt;

export const MATERIALS: Preset[] = [
  { id: "redbrick", name: "Red brick", swatch: "linear-gradient(135deg,#b4553c,#7c3324)", prompt: "red clay brick in stretcher bond with slightly recessed light-grey mortar" },
  { id: "palebrick", name: "Pale brick", swatch: "linear-gradient(135deg,#e6d7bd,#bfa67f)", prompt: "pale handmade brick in a Flemish bond with light mortar" },
  { id: "concrete", name: "Board-formed concrete", swatch: "linear-gradient(135deg,#c9c7c2,#8f8c86)", prompt: "board-formed exposed concrete with fine horizontal timber grain and tie holes" },
  { id: "render", name: "White render", swatch: "linear-gradient(135deg,#ffffff,#e6e2da)", prompt: "smooth warm-white lime render" },
  { id: "timber", name: "Larch timber", swatch: "linear-gradient(135deg,#d9a86c,#9a6a37)", prompt: "natural larch timber cladding, narrow vertical boards" },
  { id: "charred", name: "Charred timber", swatch: "linear-gradient(135deg,#3a3633,#141210)", prompt: "dark charred timber cladding (shou sugi ban), narrow vertical boards" },
  { id: "terracotta", name: "Terracotta", swatch: "linear-gradient(135deg,#d9825b,#a14e2f)", prompt: "terracotta baguettes and panels with fine vertical rhythm" },
  { id: "zinc", name: "Zinc", swatch: "linear-gradient(135deg,#8d949b,#4c535a)", prompt: "pre-weathered dark grey zinc, standing-seam panels" },
  { id: "corten", name: "Corten", swatch: "linear-gradient(135deg,#a8562c,#5e2d14)", prompt: "weathering corten steel panels with an even rust patina" },
  { id: "travertine", name: "Travertine", swatch: "linear-gradient(135deg,#efe3cc,#cbb592)", prompt: "honed travertine stone slabs with subtle veining" },
  { id: "tiles", name: "Green ceramic", swatch: "linear-gradient(135deg,#5f9a83,#2f5e4f)", prompt: "glazed green ceramic tiles with a soft sheen" },
  { id: "bronze", name: "Bronze metal", swatch: "linear-gradient(135deg,#b08d57,#6b4f2a)", prompt: "anodised bronze perforated metal panels" },
  { id: "green", name: "Green wall", swatch: "linear-gradient(135deg,#6fae4e,#2e6b2b)", prompt: "a lush living green wall of mixed climbing and hanging plants" },
  { id: "black", name: "Black steel", swatch: "linear-gradient(135deg,#3c3f43,#0f1113)", prompt: "matt black powder-coated steel" },
  { id: "oak", name: "Oak herringbone", swatch: "linear-gradient(135deg,#d7b285,#a87b4c)", prompt: "light oak herringbone parquet, matt oiled", scenes: ["interior"] },
  { id: "terrazzo", name: "Terrazzo", swatch: "linear-gradient(135deg,#efe9e1,#c9bfb3)", prompt: "pale terrazzo with small coloured stone chips, polished" },
  { id: "microcement", name: "Microcement", swatch: "linear-gradient(135deg,#d6d2cc,#a8a39b)", prompt: "seamless warm-grey microcement with a soft sheen" },
  { id: "hydraulic", name: "Hydraulic tiles", swatch: "linear-gradient(135deg,#e7ddc9,#5d7f8f)", prompt: "patterned encaustic hydraulic cement tiles in soft blue, ochre and cream", scenes: ["interior", "outdoor"] },
  { id: "plaster", name: "Lime plaster", swatch: "linear-gradient(135deg,#f6efe4,#ddcfbb)", prompt: "hand-trowelled warm lime plaster (tadelakt-like), subtle movement" },
  { id: "sage", name: "Sage paint", swatch: "linear-gradient(135deg,#c9d3bd,#8e9c80)", prompt: "matt sage-green paint", scenes: ["interior"] },
  { id: "decking", name: "Timber decking", swatch: "linear-gradient(135deg,#c79a68,#7d5634)", prompt: "hardwood timber decking boards", scenes: ["outdoor"] },
  { id: "gravel", name: "Gravel", swatch: "linear-gradient(135deg,#d9d2c3,#a59c8a)", prompt: "compacted pale gravel with stone edging", scenes: ["outdoor"] },
  { id: "lawn", name: "Lawn + beds", swatch: "linear-gradient(135deg,#9dcb6b,#4d8a35)", prompt: "a neat green lawn with planted borders of grasses and perennials", scenes: ["outdoor"] },
  { id: "stonepaving", name: "Stone paving", swatch: "linear-gradient(135deg,#d8cfbf,#9c917f)", prompt: "large-format natural limestone paving slabs", scenes: ["outdoor", "building"] },
];
export const materialPrompt = (what: string, mat: string) => `Image 1 is a photo. Image 2 is a mask of the same frame: WHITE marks ${what}.
Change ONLY the material of the white-marked surfaces to: ${mat}.
The new material follows each surface's perspective and orientation at a realistic real-world scale, with the same light direction, shadows, ambient occlusion and reflections as the scene, and plausible joints and edges. Keep every opening, edge, proportion and object exactly where it is.
Everything outside the white area stays exactly unchanged. Same camera, framing, perspective and pixel positions as image 1.`;

export const RENO_SETS: Record<Scene, Preset[]> = {
  building: [
    { id: "insulate", name: "Insulate & re-render", swatch: "", prompt: "external thermal insulation with a new smooth light warm-white render, stains and patched panels gone" },
    { id: "windows", name: "New windows", swatch: "", prompt: "new slim dark-grey aluminium windows, old roller-shutter boxes replaced by integrated exterior blinds" },
    { id: "balconies", name: "New balconies", swatch: "", prompt: "the balconies enlarged with slim steel railings, timber decking and planters" },
    { id: "storey", name: "Add a storey", swatch: "", prompt: "one new setback storey on the roof in timber and glass" },
    { id: "greenroof", name: "Green roof", swatch: "", prompt: "a green roof and rooftop garden with planting" },
    { id: "solar", name: "Solar panels", swatch: "", prompt: "neat rows of black solar panels on the roof" },
    { id: "shop", name: "Café ground floor", swatch: "", prompt: "the ground floor turned into a bright café with large glass shopfronts and outdoor tables" },
    { id: "plants", name: "Climbing plants", swatch: "", prompt: "climbing plants and planters greening parts of the facade" },
    { id: "restore", name: "Restore & clean", swatch: "", prompt: "a careful restoration: facade cleaned and repaired, original details restored, no graffiti, tidy" },
    { id: "stone", name: "Repair stone", swatch: "", prompt: "stone walls repaired and repointed with lime mortar, missing stones replaced in the same stone" },
    { id: "roof", name: "Rebuild roof", swatch: "", prompt: "the roof rebuilt with the same traditional clay tiles, straight ridges and eaves" },
    { id: "joinery", name: "New shutters & doors", swatch: "", prompt: "new timber shutters, doors and windows in the traditional style, painted" },
    { id: "declutter", name: "Remove clutter", swatch: "", prompt: "AC units, satellite dishes, cables, wires, graffiti and clutter removed" },
  ],
  interior: [
    { id: "empty", name: "Empty the room", swatch: "", prompt: "the room completely emptied: no furniture, no objects, no curtains, clean bare floor and walls (the architecture stays)" },
    { id: "stage", name: "Furnish (staging)", swatch: "", prompt: "furnished as a beautiful styled home: contemporary sofa, rug, coffee table, plants, art, books, lamps" },
    { id: "floor", name: "New flooring", swatch: "", prompt: "new light oak floor throughout" },
    { id: "paint", name: "Fresh plaster & paint", swatch: "", prompt: "walls and ceiling re-plastered smooth and painted in warm white" },
    { id: "openplan", name: "Open plan", swatch: "", prompt: "a non-structural wall removed to make the space open plan" },
    { id: "kitchen", name: "New kitchen", swatch: "", prompt: "a new modern kitchen with flat-front cabinets, a stone worktop and an island" },
    { id: "light", name: "Better lighting", swatch: "", prompt: "warm layered lighting: pendant lights, wall lights, concealed LED strips; old fluorescent fittings removed" },
    { id: "windows", name: "Bigger windows", swatch: "", prompt: "the windows enlarged into tall slim-framed glazing with more daylight" },
    { id: "tidy", name: "Declutter & tidy", swatch: "", prompt: "clutter, small objects and mess removed, tidy and clean" },
  ],
  outdoor: [
    { id: "clear", name: "Clear & clean", swatch: "", prompt: "rubbish, weeds, rusty objects and broken items cleared away, everything clean" },
    { id: "paving", name: "New paving", swatch: "", prompt: "new natural stone paving with neat joints" },
    { id: "planting", name: "Planting & lawn", swatch: "", prompt: "lush planting: a lawn, planted borders with grasses and perennials, a few small trees" },
    { id: "pergola", name: "Pergola & shade", swatch: "", prompt: "a timber pergola with climbing plants giving shade" },
    { id: "furniture", name: "Outdoor furniture", swatch: "", prompt: "an outdoor dining table, chairs and a lounge corner with cushions" },
    { id: "pool", name: "Pool / water", swatch: "", prompt: "a small swimming pool or water feature" },
    { id: "lighting", name: "Outdoor lighting", swatch: "", prompt: "garden lighting: festoon lights, uplights on plants, path lights" },
    { id: "walls", name: "New walls & fences", swatch: "", prompt: "the boundary walls rebuilt or rendered neatly, with timber fence panels" },
  ],
};
export const RENOS = RENO_SETS.building;
export const INTENSITY = ["Light refresh", "Renovate", "Full transformation"];
const INTENSITY_TXT = [
  "LIGHT REFRESH: keep it recognisably the same, only clean, repair and do the listed changes modestly.",
  "RENOVATION: do the listed changes properly; the rest stays as it is.",
  "FULL TRANSFORMATION: do the listed changes boldly, as a complete architectural makeover.",
];
export function renovatePrompt(o: { scene?: Scene; items: string[]; extra?: string; intensity?: number; keep?: boolean; style?: string; masked?: boolean } | string[], extraOld?: string) {
  const x = Array.isArray(o) ? { items: o, extra: extraOld } : o;
  const scene = x.scene ?? "building", list = [...x.items, ...(x.extra?.trim() ? [x.extra.trim()] : [])].map((v) => `- ${v}`).join("\n");
  const head = scene === "interior" ? "This is a photo of a room (an interior). Show the SAME room after an interior renovation:"
    : scene === "outdoor" ? "This is a photo of an outdoor space (garden, yard, courtyard or square). Show the SAME space after a landscape renovation:"
    : "This is a photo of an existing building. Show the same building after an architectural renovation:";
  const keepGeo = scene === "interior" ? "Keep the room itself: the same walls, ceiling height, floor plan, window and door positions (unless a listed item changes them), and the same camera, lens, framing and perspective. It stays an interior: never turn it into an exterior view. Keep the view out of the windows."
    : scene === "outdoor" ? "Keep the space itself: the same boundaries, levels, surrounding buildings, sky and light, and the same camera, lens, framing and perspective."
    : "Keep the building's footprint, floor heights, window grid and position, and keep the street, cars, people, other buildings, the light, the camera, framing and perspective exactly as in the photo.";
  const parts = [head, list, INTENSITY_TXT[x.intensity ?? 1]];
  if (x.keep) parts.push("KEEP THE CHARACTER: restore and repair rather than modernise. Keep and repair the original materials (stone, brick, timber, tiles, plaster), proportions, details and colours; new elements are made in the same traditional materials and style.");
  if (x.style) parts.push(`STYLE of the renovation: ${x.style}.`);
  if (x.masked) parts.push("Image 2 is a mask of the same frame: only the area marked WHITE is renovated (it may grow a little upward if a storey is added). Everything outside the white area must stay exactly unchanged, pixel for pixel.");
  parts.push(keepGeo);
  return parts.join("\n");
}
