// The twelve fish of Dawnwater Cove: rarity, size, worth, and the colours
// the renderer paints them with. Spots and hours bend the odds.
export const RARITY = {
  common:    { label: 'Common',    color: '#b8d4de', weight: 100 },
  uncommon:  { label: 'Uncommon',  color: '#7fd08c', weight: 46 },
  rare:      { label: 'Rare',      color: '#6db3f2', weight: 18 },
  epic:      { label: 'Epic',      color: '#c792ea', weight: 6 },
  legendary: { label: 'Legendary', color: '#ffcf5c', weight: 1.6 },
};

export const SPECIES = [
  { id: 'sardine',  name: 'Silver Sardine',  rarity: 'common',    kg: [0.1, 0.4],  coins: 6,   body: '#c9d8dd', belly: '#f2f6f4', fin: '#7d99a3', pattern: 'plain',   spots: [0, 1, 2], fight: 0.5 },
  { id: 'perch',    name: 'Ember Perch',     rarity: 'common',    kg: [0.3, 1.1],  coins: 11,  body: '#e08a4c', belly: '#f7d9ae', fin: '#a8542a', pattern: 'bars',    spots: [0, 1],    fight: 0.7 },
  { id: 'mullet',   name: 'Grey Mullet',     rarity: 'common',    kg: [0.5, 1.8],  coins: 14,  body: '#8fa3a8', belly: '#e6ecea', fin: '#5d737a', pattern: 'plain',   spots: [0, 2],    fight: 0.8 },
  { id: 'bream',    name: 'Golden Bream',    rarity: 'uncommon',  kg: [0.6, 2.2],  coins: 24,  body: '#e3b94e', belly: '#fbeec2', fin: '#b98a24', pattern: 'scales',  spots: [0, 1],    fight: 0.9 },
  { id: 'mackerel', name: 'Ribbon Mackerel', rarity: 'uncommon',  kg: [0.4, 1.4],  coins: 27,  body: '#3f7f9e', belly: '#e8f2f0', fin: '#26586e', pattern: 'stripes', spots: [1, 2],    fight: 1.1 },
  { id: 'snapper',  name: 'Coral Snapper',   rarity: 'uncommon',  kg: [0.8, 3.0],  coins: 34,  body: '#e56b5d', belly: '#fbd9c8', fin: '#b23f34', pattern: 'plain',   spots: [1, 2],    fight: 1.0 },
  { id: 'bass',     name: 'Lantern Bass',    rarity: 'rare',      kg: [1.2, 4.5],  coins: 58,  body: '#4c6b4f', belly: '#dfe8c8', fin: '#2f4a33', pattern: 'spots',   spots: [1],       fight: 1.3 },
  { id: 'tuna',     name: 'Bluefin Runner',  rarity: 'rare',      kg: [3.0, 11],   coins: 95,  body: '#2e5f8a', belly: '#dcebf2', fin: '#1c4066', pattern: 'stripes', spots: [2],       fight: 1.6 },
  { id: 'koi',      name: 'Moon Koi',        rarity: 'rare',      kg: [0.7, 2.6],  coins: 88,  body: '#f4ede0', belly: '#ffffff', fin: '#d97b4f', pattern: 'patches', spots: [0, 1],    fight: 0.9 },
  { id: 'eel',      name: 'Violet Eel',      rarity: 'epic',      kg: [1.0, 3.8],  coins: 140, body: '#6d4c9e', belly: '#cdbcf0', fin: '#46306e', pattern: 'eel',     spots: [1, 2],    fight: 1.5 },
  { id: 'marlin',   name: 'Dawn Marlin',     rarity: 'epic',      kg: [6, 22],     coins: 230, body: '#33518f', belly: '#e9eef7', fin: '#e08a4c', pattern: 'marlin',  spots: [2],       fight: 1.9 },
  { id: 'levi',     name: 'Old Dawnwater',   rarity: 'legendary', kg: [14, 40],    coins: 650, body: '#b98a2e', belly: '#f7e3ac', fin: '#7d5a16', pattern: 'scales',  spots: [2],       fight: 2.3 },
];

export const SPOTS = [
  { name: 'Old Pier',     note: 'calm shallows · perch & bream',   depth: 0.35 },
  { name: 'Kelp Beds',    note: 'green shade · bass & snapper',    depth: 0.62 },
  { name: 'Deep Channel', note: 'cold blue · tuna & legends',      depth: 1.0 },
];

// Weighted pick: spot pool, lure luck, and dawn/dusk feeding frenzies.
export function rollFish(spotIndex, luck, hour, rand) {
  const frenzy = hour < 8 || hour > 16.5 ? 1.7 : 1;
  const pool = SPECIES.filter((s) => s.spots.includes(spotIndex));
  let total = 0;
  const weights = pool.map((s) => {
    let w = RARITY[s.rarity].weight;
    if (s.rarity !== 'common') w *= luck * frenzy;
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[0];
}

export function rollWeight(species, rand) {
  const [lo, hi] = species.kg;
  const t = Math.pow(rand(), 1.6); // most fish modest, a few true giants
  return +(lo + (hi - lo) * t).toFixed(2);
}

export function fishValue(species, kg) {
  const sizeBonus = 1 + (kg / species.kg[1]) * 1.4;
  return Math.max(2, Math.round(species.coins * sizeBonus));
}
