export const CHUNK = 84;
export const ROAD = 3.8;
export const SHORE_CENTER = -24.5;
export const SHORE_WAVES = [[2.65, .028], [2, .011]];

export function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const ROAD_WAVES = [[4.8, .0033], [1.42, .0107]];
const waveOffset = (waves, s) => waves[0][0] * Math.sin(s * waves[0][1]) + waves[1][0] * Math.sin(s * waves[1][1]);
export const roadCenter = (s) => waveOffset(ROAD_WAVES, s);
export const shoreOffset = (s) => SHORE_CENTER + waveOffset(SHORE_WAVES, s);
export const roadGLSL = (s) => ROAD_WAVES.map(([height, frequency]) => `${height}*sin(${s}*${frequency})`).join('+');
export const shoreGLSL = (s) => [SHORE_CENTER, ...SHORE_WAVES.map(([height, frequency]) => `${height.toFixed(2)}*sin(${s}*${frequency})`)].join('+');

const smooth = (t) => {
  const n = Math.max(0, Math.min(t, 1));
  return n * n * (3 - 2 * n);
};

const cycle = (position) => ((position % 12) + 12) % 12;
export const districtIndex = (chunk) => cycle(chunk);

// The port belongs to the town, the cape to the wild coast. Their lengths
// and the position of the lighthouse vary between twelve-chunk stretches.
export function landmarkAt(index) {
  const lap=Math.floor(index/12), phase=districtIndex(index);
  const pattern=((lap%5)+5)%5;
  const marina=pattern%2===0?2:1;
  const cape=pattern%3===0?6:7;
  if(phase>=marina && phase<marina+2+(pattern===2?1:0))
    return {kind:'marina',part:phase-marina};
  if(phase>=cape && phase<cape+2+(pattern===0?1:0))
    return {kind:'cape',part:phase-cape,anchor:pattern%2};
  return null;
}

export function districtAt(distance) {
  const index=Math.floor(distance/CHUNK), area=landmarkAt(index);
  if(area) return area.kind==='marina'?'Яхтенная марина':'Мыс Маячный';
  const phase = districtIndex(index);
  if (phase <= 2 || phase >= 11) return 'Городской пляж';
  if (phase === 3 || phase === 10) return 'Пальмовая аллея';
  if (phase >= 6 && phase <= 8) return 'Дикий берег';
  return 'Прибрежные дюны';
}

function duneBlend(s) {
  const phase = cycle(s / CHUNK);
  return smooth((phase - 3.48) / 1.28) * smooth((10.50 - phase) / 1.15);
}

export function groundHeight(lateral, s) {
  const shore = shoreOffset(s);
  // Keep the wet beach below the swash plane as it curves between terrain vertices.
  const beach = smooth((lateral - shore + 2.4) / 8.2);
  const outside = smooth((Math.abs(lateral) - ROAD - .16) / 4.1);
  const ripples = .065 * Math.sin(lateral * .79 + s * .24) + .046 * Math.sin(lateral * 1.33 - s * .15);
  const blend = duneBlend(s);

  // Small foredunes stay clear of the water and the riding area.
  const beachWidth = -shore - 8.8;
  const ridgeCenter = -8.8 - beachWidth * (.40 + .13 * Math.sin(s * .066));
  const ridge = Math.exp(-((lateral - ridgeCenter) ** 2) / 14);
  const coastalDune = blend * ridge * (.73 + 1.52 * (1 + Math.sin(s * .094 + .75 * Math.sin(s * .026))) * .5);
  const higherBeach = smooth((lateral - shore - 1.4) / 6);

  // The landward side consists of overlapping ridges, with a steep slip face
  // and a gentle approach. Their crests meander across the landscape.
  const lead = 16.4 + 4.1 * Math.sin(s * .047) + 2.9 * Math.cos(s * .019);
  const trail = 33.5 + 6.6 * Math.cos(s * .036 + .8) + 3.9 * Math.sin(s * .016);
  const crest = (center, breast, back) => Math.exp(-(((lateral - center) / (lateral < center ? breast : back)) ** 2));
  const firstDune = crest(lead, 6.5, 8.1) * (3.05 + 2.12 * (.5 + .5 * Math.cos(s * .079 + Math.sin(s * .029))));
  const secondDune = crest(trail, 11.8, 15) * (5.03 + 3.06 * (.5 + .5 * Math.sin(s * .057 + 1.7)));
  const backDunes = crest(68 + 12 * Math.cos(s * .028), 23, 31) * (5.4 + 3.6 * Math.sin(s * .023) ** 2);
  const inland = smooth((lateral - 5.7) / 5.8);
  const duneHeight = (firstDune + secondDune + backDunes) * blend * inland;
  const stableBank = .21 * ridge * (1 - blend) * higherBeach;
  const base = -.78 * (1 - beach);
  return base + outside * ((.042 + ripples) * beach + stableBank + coastalDune * higherBeach + duneHeight);
}
