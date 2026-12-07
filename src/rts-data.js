// Real-time strategy content: resources, ages, units and buildings.
export const RES = ['food', 'wood', 'stone', 'gold'];
export const RES_NAME = { food: 'Food', wood: 'Wood', stone: 'Stone', gold: 'Gold' };
export const RES_ICON = { food: 'grain', wood: 'wood', stone: 'stone', gold: 'akce' };

export const AGES = [
  { name: 'Age of Conquest', year: 1453 },
  { name: 'Age of Rise', year: 1481, cost: { food: 500 }, time: 45, needFrom: 0,
    text: 'Markets, mosques and bakeries can now be built.' },
  { name: 'Golden Age', year: 1520, cost: { food: 800, gold: 200 }, time: 70, needFrom: 1,
    text: 'Hamams, the spice harbour and Topkapı Palace can now be built.' },
  { name: 'Tulip Era', year: 1718, cost: { food: 1000, gold: 800 }, time: 90, needFrom: 2,
    text: 'Mimar Sinan is ready to raise the Süleymaniye Mosque.' },
];

// gather rates per second for a villager
export const GATHER = { tree: 0.42, berry: 0.34, farm: 0.33, fish: 0.4, stone: 0.37, gold: 0.38 };
export const NODE_RES = { tree: 'wood', berry: 'food', farm: 'food', fish: 'food', stone: 'stone', gold: 'gold' };
export const NODE_AMT = { tree: 100, berry: 125, stone: 350, gold: 450 };
export const CARRY = 10;

export const UNITS = {
  villager: { name: 'Villager', cost: { food: 50 }, time: 18, speed: 1.15, los: 4,
    desc: 'Gathers food, wood, stone and gold, and builds.' },
};

// age: needed age. drop: resources accepted. bonus: passive effects.
export const BLD = {
  kervansaray: { name: 'Caravanserai', cat: 'eco', size: [3, 3], cost: { wood: 275, stone: 100 }, time: 90, pop: 5, los: 8,
    drop: ['food', 'wood', 'stone', 'gold'], train: ['villager'], age: 0,
    desc: 'Your town centre. Trains villagers, takes every resource and leads you into the next age.' },
  house: { name: 'House', cat: 'eco', size: [2, 2], cost: { wood: 25 }, time: 25, pop: 5, age: 0, los: 3,
    desc: 'Room for 5 more people.' },
  lumber: { name: 'Lumber camp', cat: 'eco', size: [1, 1], cost: { wood: 100 }, time: 20, drop: ['wood'], age: 0, los: 4,
    desc: 'Build it at the edge of a forest. Villagers drop wood here.' },
  quarry: { name: 'Mining camp', cat: 'eco', size: [2, 2], cost: { wood: 100 }, time: 25, drop: ['stone', 'gold'], age: 0, los: 4,
    desc: 'Build it beside stone or gold. Villagers drop stone and gold here.' },
  mill: { name: 'Mill', cat: 'eco', size: [1, 1], cost: { wood: 100 }, time: 25, drop: ['food'], age: 0, los: 4,
    desc: 'Villagers drop food here. Build it near fruit bushes or farms.' },
  farm: { name: 'Farm', cat: 'eco', size: [2, 2], cost: { wood: 60 }, time: 12, age: 0, food: 300, field: true, needs: 'mill', los: 1,
    desc: 'A wheat field. One villager farms it for 300 food; it is replanted automatically if you have the wood.' },
  fishery: { name: 'Fishing pier', cat: 'eco', size: [1, 1], cost: { wood: 75 }, time: 20, drop: ['food'], age: 0, coast: true, fish: 600, los: 4,
    desc: 'Must touch the sea. Up to three villagers fish from it, and it takes food.' },
  road: { name: 'Cobbled road', cat: 'civic', size: [1, 1], cost: { stone: 2 }, time: 3, age: 0, paint: true, flat: true, los: 1,
    desc: 'Paved street. Villagers walk faster on roads.' },
  garden: { name: 'Cypress garden', cat: 'civic', size: [1, 1], cost: { wood: 20 }, time: 8, age: 0, los: 1, desc: 'Decoration.' },

  market: { name: 'Market (Çarşı)', cat: 'eco', size: [2, 2], cost: { wood: 175 }, time: 45, age: 1, trade: true, los: 6,
    desc: 'Buy and sell food, wood and stone for gold.' },
  mescit: { name: 'Mescit', cat: 'civic', size: [2, 2], cost: { wood: 150, stone: 50 }, time: 45, age: 1, los: 6,
    desc: 'A neighbourhood mosque. Villagers within reach gather 10% faster.', aura: 9 },
  bakery: { name: 'Bakery (Fırın)', cat: 'eco', size: [1, 1], cost: { wood: 120, stone: 30 }, time: 35, age: 1, drop: ['food'], los: 4,
    desc: 'Takes food. Farms gather 15% faster while you own one.' },
  fountain: { name: 'Sebil fountain', cat: 'civic', size: [1, 1], cost: { stone: 60 }, time: 20, age: 1, los: 3, desc: 'Decoration.' },

  tower: { name: 'Watch tower', cat: 'military', size: [1, 1], cost: { wood: 25, stone: 125 }, time: 50, age: 1, los: 11,
    desc: 'A tall wooden lookout. Sees far across the land; in the Golden Age it is rebuilt in stone and sees even further.' },
  hamam: { name: 'Hamam', cat: 'civic', size: [2, 2], cost: { wood: 200, stone: 150 }, time: 60, age: 2, los: 6,
    desc: 'A bath house. Villagers walk 10% faster.' },
  port: { name: 'Spice harbour', cat: 'eco', size: [2, 2], cost: { wood: 250, stone: 100 }, time: 60, age: 2, coast: true, los: 8,
    desc: 'Trading ships bring 1 gold every 2 seconds.', income: { gold: 0.5 } },
  topkapi: { name: 'Topkapı Palace', cat: 'monument', size: [5, 4], cost: { wood: 600, stone: 800, gold: 400 }, time: 240, age: 2, unique: true, pop: 20, los: 10,
    desc: 'The Sultan\'s palace. +20 population and 2 gold a second in taxes.', income: { gold: 2 } },
  suleymaniye: { name: 'Süleymaniye Mosque', cat: 'monument', size: [5, 5], cost: { wood: 1000, stone: 2000, gold: 1000 }, time: 400, age: 3, unique: true, los: 12,
    desc: 'Mimar Sinan\'s masterpiece, the crown of your city.' },
};
export const CATS = [
  { key: 'eco', name: 'Economy', icon: 'c_farm' },
  { key: 'civic', name: 'City', icon: 'c_homes' },
  { key: 'military', name: 'Defence', icon: 'flag' },
  { key: 'monument', name: 'Monuments', icon: 'c_monument' },
];
export const POP_MAX = 200;

// Guided goals in the spirit of a campaign's opening.
export const GOALS = [
  { text: 'Build two houses', check: s => s.countDone('house') >= 2, reward: { wood: 50 } },
  { text: 'Send villagers to pick fruit and build a mill near the bushes', check: s => s.countDone('mill') >= 1, reward: { food: 100 } },
  { text: 'Build a lumber camp by the forest', check: s => s.countDone('lumber') >= 1, reward: { wood: 100 } },
  { text: 'Train villagers until you have 10', check: s => s.units.filter(u => u.type === 'villager').length >= 10, reward: { food: 100 } },
  { text: 'Build a mining camp next to stone or gold', check: s => s.countDone('quarry') >= 1, reward: { gold: 50 } },
  { text: 'Advance to the Age of Rise', check: s => s.s.age >= 1, reward: { gold: 100 } },
  { text: 'Build a market and a mescit', check: s => s.countDone('market') >= 1 && s.countDone('mescit') >= 1, reward: { gold: 150 } },
  { text: 'Reach 25 villagers', check: s => s.units.filter(u => u.type === 'villager').length >= 25, reward: { food: 200, wood: 200 } },
  { text: 'Advance to the Golden Age', check: s => s.s.age >= 2, reward: { gold: 300 } },
  { text: 'Build Topkapı Palace', check: s => s.countDone('topkapi') >= 1, reward: { gold: 500 } },
  { text: 'Advance to the Tulip Era', check: s => s.s.age >= 3, reward: { gold: 500 } },
  { text: 'Raise the Süleymaniye Mosque', check: s => s.countDone('suleymaniye') >= 1, reward: { gold: 1000 } },
];
