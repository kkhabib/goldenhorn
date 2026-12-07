// Isometric (2:1 dimetric) projection shared by the sprite baker and the 2D engine.
// Tile (x, y) on the map -> screen pixels at zoom 1. The camera looks from the south-east,
// 30° above the ground, like classic RTS games.
export const TW = 64, TH = 32;
export const BAKE = 3;                 // sprites are baked at 3x for sharp retina zoom
export const isoX = (x, y) => (x - y) * TW / 2;
export const isoY = (x, y) => (x + y) * TH / 2;
export const fromIso = (sx, sy) => [sy / TH + sx / TW, sy / TH - sx / TW];
