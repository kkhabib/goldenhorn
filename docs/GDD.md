# Konstantiniyye 1453: game design (v0.1)

A personal, long-running city builder set in Ottoman Istanbul, played as a PWA on iPhone 17 Pro Max in landscape. It takes Anno 1404's economy and island play and Age of Empires' sense of history, in a stylized 3D look.

## Pillars
1. **A living city.** Time runs while you are away (up to 24 h per return), so short check-ins are enough.
2. **The real Istanbul.** The map is the real coastline: the Historic Peninsula, Golden Horn, Galata, both Bosphorus shores, Kadıköy, Üsküdar and the 9 Princes' Islands.
3. **Beautiful growth.** Homes visibly grow from peasant cottages into timber artisan houses and merchant konaks. Mosques, hamams and monuments fill the skyline.
4. **Built to grow.** Goods, buildings, tiers, eras, regions and quests are all data in `src/data.js`.

## Map
- Source: Istanbul district boundaries (OSM-derived GeoJSON, ozanyerli/istanbul-districts-geojson), rasterised to 512 x 666 tiles (about 44 m per tile).
- 19 claimable regions, made from grouped districts and the individual islands. You start owning only the Historic Peninsula.
- Landmarks: Hagia Sophia, the Theodosian land walls (traced from the real Fatih boundary), Galata Tower, Rumeli Hisarı and the Maiden's Tower.
- Living villages already stand in Galata, Üsküdar, Eyüp, Kadıköy and Büyükada. Claiming a region adds their people to your city.

## Economy (v0.1)
| Chain | Buildings | Feeds |
|---|---|---|
| Fish | Fishery (coast) | Peasants, Artisans |
| Timber | Woodcutter (near forest) | Construction, upgrades |
| Stone | Quarry | Construction, upgrades |
| Bread | Wheat farm → Windmill → Bakery | Artisans, Merchants |
| Cloth | Sheep farm → Weaver | Artisans, Merchants |
| Soap | Olive grove (islands only) → Soap boiler | Merchants |
| Coffee | Spice harbour (buys beans) → Roaster | Merchants |

- **Tiers:** Peasants (fish, Mescit), then Artisans (fish, bread, cloth, Mescit, Hamam), then Merchants (bread, cloth, coffee, soap, Mescit, Hamam).
- A house upgrades by itself once all its needs are met and the upgrade materials are in stock.
- Homes get goods only inside a Market's reach. Services work by radius.
- Production buildings need workers from a tier. If workers are short, every building of that kind slows down.
- Akçe comes from taxes (which scale with happiness) minus building upkeep.

## Eras
1. **The Conquest (1453):** peasants and artisans, Topkapı Palace.
2. **The Golden Age (1520):** starts at 150 artisans. Unlocks merchants, coffee and the Süleymaniye Mosque.
3. **The Tulip Era (1718):** placeholder for a later update.

The calendar advances one year per hour of play.

## Controls (touch first)
- One finger pans, pinch zooms, twist rotates. The camera pitch flattens as you zoom in.
- **Build mode:** drag to position the ghost and let go to build. Homes, roads and gardens paint as you drag. Two fingers still move the map.
- Tap a building for its status and needs. Tap unclaimed land to claim the region.

## Tech
Three.js r187 (WebGL2), Vite, no backend. All models are procedural low-poly with vertex colours and are drawn as instanced meshes. The terrain is a heightfield built from a signed-distance coastline. The sea uses a custom water shader with depth colour, shore foam and sun glints. Saves go to localStorage, and a service worker lets the game run offline.

## Roadmap ideas
- Naval and land conflict: corsair raids, galley fleets, sieges of rival forts. Kept light and logical.
- Trade routes to Venice and Alexandria, with ships sailing out of the Golden Horn.
- Day and night cycle, seasons, weather, walking townsfolk, ambient sound.
- Tulip Era content: tulip gardens, the Ahmed III fountain, tiles (çini) from İznik.
- Real GLB assets where procedural models fall short.
