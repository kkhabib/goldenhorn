// Game content. Everything here is data so new chains, tiers and eras can be added later.

export const GOODS = {
  wood:  { name: 'Timber',       color: '#9a6a3c' },
  stone: { name: 'Stone',        color: '#b9b2a4' },
  fish:  { name: 'Fish',         color: '#6fa7c4' },
  grain: { name: 'Wheat',        color: '#e0b451' },
  flour: { name: 'Flour',        color: '#efe6d2' },
  bread: { name: 'Bread',        color: '#c98a3f' },
  wool:  { name: 'Wool',         color: '#ebe3d3' },
  cloth: { name: 'Kaftan cloth', color: '#b8333a' },
  olives:{ name: 'Olives',       color: '#7b8a3a' },
  soap:  { name: 'Olive soap',   color: '#d9d48f' },
  beans: { name: 'Coffee beans', color: '#6b3f22' },
  coffee:{ name: 'Coffee',       color: '#4a2a17' },
};
export const GOOD_ORDER = ['wood','stone','fish','grain','flour','bread','wool','cloth','olives','soap','beans','coffee'];

// Population tiers. needs: goods consumed per resident per minute, services by radius.
export const TIERS = [
  { key: 'reaya',  name: 'Peasants',  plural: 'Peasants',  max: 8,  tax: 0.5,
    goods: { fish: 0.035 }, services: ['mescit'], upgrade: { wood: 2 } },
  { key: 'esnaf',  name: 'Artisans',  plural: 'Artisans',  max: 14, tax: 1.1,
    goods: { fish: 0.02, bread: 0.03, cloth: 0.02 }, services: ['mescit', 'hamam'], upgrade: { wood: 2, stone: 3 } },
  { key: 'tuccar', name: 'Merchants', plural: 'Merchants', max: 20, tax: 2.4,
    goods: { bread: 0.03, cloth: 0.025, coffee: 0.025, soap: 0.015 }, services: ['mescit', 'hamam'], upgrade: null },
];

export const ERAS = [
  { year: 1453, name: 'The Conquest',      sub: 'Era of Fatih Sultan Mehmed' },
  { year: 1520, name: 'The Golden Age',    sub: 'Era of Süleyman the Magnificent', need: { esnaf: 150 } },
  { year: 1718, name: 'The Tulip Era',     sub: 'Coming in a future update', need: { tuccar: 99999 } },
];

// size: [w, d] in tiles. cost: one-off. upkeep: akçe/min. workers: {tier: n}.
// cycle: seconds per output. in/out: goods per cycle.
export const BUILDINGS = {
  house: { name: 'Residence', cat: 'homes', size: [1,1], cost: { akce: 40, wood: 1 }, paint: true,
    desc: 'Home for peasants. Supply their needs and it grows into an artisan or merchant house.' },
  road: { name: 'Cobbled road', cat: 'homes', size: [1,1], cost: { akce: 5 }, paint: true,
    desc: 'Cobbled street. Pure beauty for now, it makes your quarters look like a city.' },
  garden: { name: 'Cypress garden', cat: 'homes', size: [1,1], cost: { akce: 30 }, paint: true,
    desc: 'Cypresses and a fountain. Decoration.' },

  fishery: { name: 'Fishery', cat: 'farm', size: [1,1], cost: { akce: 120, wood: 3 }, upkeep: 4, coast: true,
    workers: { reaya: 3 }, cycle: 20, out: { fish: 1 }, desc: 'Must touch the sea. Catches fish.' },
  lumber: { name: 'Woodcutter', cat: 'farm', size: [1,1], cost: { akce: 80 }, upkeep: 3, trees: true,
    workers: { reaya: 3 }, cycle: 18, out: { wood: 1 }, desc: 'Needs forest nearby. More trees, faster work.' },
  quarry: { name: 'Stone quarry', cat: 'farm', size: [2,2], cost: { akce: 220, wood: 6 }, upkeep: 8, steep: true,
    workers: { reaya: 5 }, cycle: 26, out: { stone: 1 }, desc: 'Cuts stone from the hills.' },
  grainfarm: { name: 'Wheat farm', cat: 'farm', size: [3,3], cost: { akce: 160, wood: 4 }, upkeep: 4,
    workers: { reaya: 3 }, cycle: 24, out: { grain: 1 }, unlock: { reaya: 40 }, desc: 'Grows wheat for the mills.' },
  mill: { name: 'Windmill', cat: 'farm', size: [1,1], cost: { akce: 260, wood: 6, stone: 2 }, upkeep: 6,
    workers: { reaya: 2 }, cycle: 20, in: { grain: 1 }, out: { flour: 1 }, unlock: { reaya: 40 }, desc: 'Grinds wheat into flour.' },
  sheep: { name: 'Sheep farm', cat: 'farm', size: [2,2], cost: { akce: 140, wood: 4 }, upkeep: 4,
    workers: { reaya: 2 }, cycle: 26, out: { wool: 1 }, unlock: { reaya: 40 }, desc: 'Raises sheep for wool.' },
  bakery: { name: 'Bakery (Fırın)', cat: 'craft', size: [1,1], cost: { akce: 380, wood: 4, stone: 5 }, upkeep: 10,
    workers: { esnaf: 3 }, cycle: 20, in: { flour: 1 }, out: { bread: 1 }, unlock: { reaya: 80 }, desc: 'Bakes bread from flour.' },
  weaver: { name: 'Weaver', cat: 'craft', size: [1,1], cost: { akce: 380, wood: 6, stone: 3 }, upkeep: 10,
    workers: { esnaf: 3 }, cycle: 30, in: { wool: 1 }, out: { cloth: 1 }, unlock: { reaya: 80 }, desc: 'Weaves wool into kaftan cloth.' },
  olivegrove: { name: 'Olive grove', cat: 'farm', size: [2,2], cost: { akce: 300, wood: 6 }, upkeep: 6, island: true,
    workers: { reaya: 3 }, cycle: 28, out: { olives: 1 }, unlock: { esnaf: 100 }, desc: 'Olives only grow on the Princes\' Islands.' },
  soapery: { name: 'Soap boiler', cat: 'craft', size: [1,1], cost: { akce: 700, wood: 8, stone: 8 }, upkeep: 18,
    workers: { esnaf: 4 }, cycle: 30, in: { olives: 1 }, out: { soap: 1 }, unlock: { esnaf: 100 }, desc: 'Boils olive oil into fine soap.' },
  port: { name: 'Spice harbour', cat: 'craft', size: [2,2], cost: { akce: 1600, wood: 14, stone: 12 }, upkeep: 40, coast: true,
    workers: { esnaf: 4 }, cycle: 20, out: { beans: 1 }, buy: { akce: 6 }, era: 1, desc: 'Buys Yemeni coffee beans from passing ships (6 akçe each).' },
  roaster: { name: 'Coffee roaster', cat: 'craft', size: [1,1], cost: { akce: 900, wood: 6, stone: 10 }, upkeep: 20,
    workers: { tuccar: 4 }, cycle: 20, in: { beans: 1 }, out: { coffee: 1 }, era: 1, desc: 'Roasts beans into coffee.' },

  market: { name: 'Market (Çarşı)', cat: 'public', size: [2,2], cost: { akce: 400, wood: 8, stone: 4 }, upkeep: 10, radius: 13, storage: 40,
    desc: 'Homes within its reach get goods. Adds storage.' },
  mescit: { name: 'Mescit', cat: 'public', size: [2,2], cost: { akce: 300, wood: 6, stone: 6 }, upkeep: 8, radius: 12, service: 'mescit',
    desc: 'A small mosque. Homes in reach have faith.' },
  hamam: { name: 'Hamam', cat: 'public', size: [2,2], cost: { akce: 800, wood: 8, stone: 14 }, upkeep: 20, radius: 12, service: 'hamam', unlock: { reaya: 80 },
    desc: 'A bath house with domes. Artisans need it.' },
  fountain: { name: 'Sebil fountain', cat: 'public', size: [1,1], cost: { akce: 250, stone: 4 }, upkeep: 2, radius: 6, beauty: 1,
    desc: 'Beautiful public fountain. +Happiness nearby.' },

  topkapi: { name: 'Topkapı Palace', cat: 'monument', size: [5,4], cost: { akce: 9000, wood: 80, stone: 120 }, upkeep: 60, monument: 'taxes', unlock: { reaya: 120 }, unique: true,
    desc: 'The Sultan\'s new palace. +15% taxes across the city.' },
  suleymaniye: { name: 'Süleymaniye Mosque', cat: 'monument', size: [5,5], cost: { akce: 30000, wood: 150, stone: 400 }, upkeep: 120, radius: 40, service: 'mescit', monument: 'happy', era: 1, unique: true,
    desc: 'Masterpiece of Mimar Sinan. Huge faith reach, everyone happier.' },
};

export const CATS = [
  { key: 'homes',    name: 'Homes' },
  { key: 'farm',     name: 'Raw goods' },
  { key: 'craft',    name: 'Crafts' },
  { key: 'public',   name: 'Public' },
  { key: 'monument', name: 'Monuments' },
];

export const REGION_COST = {
  peninsula: 0, galata: 1500, eyup: 2500, yedikule: 2000, besiktas: 4000, rumeli: 6000,
  uskudar: 3500, kadikoy: 4500, anadolu: 7000, maltepe: 6000,
  kinaliada: 3000, burgazada: 3500, heybeliada: 4500, buyukada: 6000, sedefadasi: 2500,
  yassiada: 1500, sivriada: 1200, kasikadasi: 1000, tavsanadasi: 1000,
};

export const QUESTS = [
  { id: 'q1', text: 'Build 6 residences near the bazaar', check: s => s.count('house') >= 12, reward: { akce: 300, wood: 10 } },
  { id: 'q2', text: 'Build a fishery on the shore', check: s => s.count('fishery') >= 2, reward: { akce: 200 } },
  { id: 'q3', text: 'Build a woodcutter by a forest', check: s => s.count('lumber') >= 1, reward: { akce: 200, wood: 5 } },
  { id: 'q4', text: 'Build a Mescit so peasants have faith', check: s => s.count('mescit') >= 1, reward: { akce: 400 } },
  { id: 'q5', text: 'Reach 80 peasants', check: s => s.pop.reaya >= 80, reward: { akce: 600, stone: 10 } },
  { id: 'q6', text: 'Build a stone quarry', check: s => s.count('quarry') >= 1, reward: { akce: 300 } },
  { id: 'q7', text: 'Make bread: wheat farm, windmill, bakery', check: s => s.count('bakery') >= 1 && s.count('mill') >= 1, reward: { akce: 800 } },
  { id: 'q8', text: 'Make cloth: sheep farm and weaver', check: s => s.count('weaver') >= 1, reward: { akce: 800 } },
  { id: 'q9', text: 'Claim Galata across the Golden Horn', check: s => s.owned('galata'), reward: { akce: 1000 } },
  { id: 'q10', text: 'Build a Hamam', check: s => s.count('hamam') >= 1, reward: { akce: 800, stone: 10 } },
  { id: 'q11', text: 'Reach 50 artisans', check: s => s.pop.esnaf >= 50, reward: { akce: 1500 } },
  { id: 'q12', text: 'Build Topkapı Palace', check: s => s.count('topkapi') >= 1, reward: { akce: 3000 } },
  { id: 'q13', text: 'Claim one of the Princes\' Islands', check: s => ['kinaliada','burgazada','heybeliada','buyukada'].some(k => s.owned(k)), reward: { akce: 2000 } },
  { id: 'q14', text: 'Reach 150 artisans to begin the Golden Age', check: s => s.era >= 1, reward: { akce: 5000 } },
  { id: 'q15', text: 'Open a spice harbour and roast coffee', check: s => s.count('roaster') >= 1, reward: { akce: 3000 } },
  { id: 'q16', text: 'Reach 100 merchants', check: s => s.pop.tuccar >= 100, reward: { akce: 8000 } },
  { id: 'q17', text: 'Build the Süleymaniye Mosque', check: s => s.count('suleymaniye') >= 1, reward: { akce: 20000 } },
];
