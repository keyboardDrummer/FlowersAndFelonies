/**
 * How many villages the start zone has, and how they compete (see balanceGuide.md), over many games.
 * Usage: npm run tune:villages [-- seeds, comma separated]   (JOBS=8: games at a time; VILLAGES=off: bots build where they
 * happen to be; ROADS=off: they lay no roads; DECOR=off: artists do not decorate;
 * CRATES=off: towns put out no crates; WAGONS=off: bots drive no wagons; WALLS=open: every town gets a ring of walls with its gates open, WALLS=closed: with the gates closed to strangers, WALLS=bots: bots build them in Frozen Hell, which they do not for now; HOVELS=off: they build no hovels; HITS=3: shops in a town take that many hits; MEASURE=600: seconds measured, instead of 1800)
 */
import { spawn } from 'node:child_process';

const seeds = (process.argv[2] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const queue = [...seeds];
const rs = [];

function play(seed) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, VILLAGES: process.env.VILLAGES ?? 'on', SEED: String(seed) };
    const p = spawn('npx', ['vitest', 'run', 'test/villageEconomy.test.ts', '--reporter', 'verbose'], { env });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', reject);
    p.on('close', () => {
      const m = /RESULT (\{.*\})/.exec(out);
      if (m) resolve(JSON.parse(m[1]));
      else reject(new Error(`no result for seed ${seed}:\n${out}`));
    });
  });
}

await Promise.all(
  Array.from({ length: Number(process.env.JOBS ?? 8) }, async () => {
    for (let seed; (seed = queue.shift()) !== undefined; ) rs.push(await play(seed));
  }),
);
const sum = (k) => rs.reduce((a, r) => a + (r[k] ?? 0), 0);
const mean = (k) => sum(k) / rs.length;
const minutes = sum('minutes');
const pct = (x) => `${Math.round(100 * x)}%`;
console.log(`${rs.length} games: ${mean('villages').toFixed(1)} villages (none ${pct(mean('has0'))}, 1 ${pct(mean('has1'))}, 2 ${pct(mean('has2'))}, 3 ${pct(mean('has3'))}, 4 or more ${pct(mean('has4'))} of the time), run by ${mean('owners').toFixed(1)} owners, ${(sum('gap') / Math.max(1, sum('gaps'))).toFixed(0)} m to the next`);
console.log(`  two or more: ${pct(1 - mean('has0') - mean('has1'))} of the time; per game ${rs.map((r) => pct(1 - (r.has0 ?? 0) - (r.has1 ?? 0))).join(' ')}`);
console.log(`  three or more: ${pct(mean('has3') + mean('has4'))} of the time, the closest two of them ${(sum('closest') / Math.max(1, sum('closests'))).toFixed(0)} m apart; per game ${rs.map((r) => pct((r.has3 ?? 0) + (r.has4 ?? 0))).join(' ')}`);
console.log(`  ${mean('shops').toFixed(1)} shops, ${mean('lone').toFixed(1)} of them alone; the best selling village of a game sold ${pct(mean('top'))} of what villages sold`);
console.log(`  ${mean('roads').toFixed(1)} roads, ${mean('waypoints').toFixed(1)} waypoints, ${mean('roadMeters').toFixed(0)} m of road; with two villages or more, some are joined by road ${pct(sum('someJoined') / Math.max(1e-9, sum('several')))} of the time and all of them ${pct(sum('allJoined') / Math.max(1e-9, sum('several')))}; ${mean('onRoad').toFixed(2)} players on one; ${pct(mean('booted'))} in bought boots; ${(sum('income') / minutes / rs[0].players).toFixed(0)} coins a minute each from games`);
console.log(`  ${mean('towns').toFixed(1)} town squares; ${pct(sum('named') / Math.max(1e-9, sum('villages')))} of the villages have one`);
for (const k of [2, 3]) {
  const first = rs.map((r) => r[`first${k}`]).filter((x) => x !== undefined).sort((a, b) => a - b);
  console.log(`  ${k} villages at the same time in ${first.length} of ${rs.length} games${first.length ? `, for the first time after ${first[first.length >> 1].toFixed(0)} min (median)` : ''}`);
}
console.log(`  towns that stand for 5 minutes or longer: ${mean('settled').toFixed(1)} at a time, ${pct(sum('settledRoad') / Math.max(1e-9, sum('settled')))} of them have a road, ${(sum('settledRoads') / Math.max(1e-9, sum('settled'))).toFixed(1)} on average`);
console.log(`  roads: ${pct(sum('roadTowns') / Math.max(1e-9, sum('villages')))} of the villages have one leading to them; ${pct(sum('tripsToRoad') / Math.max(1, sum('trips')))} of ${(sum('trips') / minutes).toFixed(1)} trips to a shop a minute go to a place with a road, ${pct(sum('tripsByRoad') / Math.max(1, sum('trips')))} along one (saving ${(sum('saved') / Math.max(1, sum('tripsByRoad'))).toFixed(0)} m), and ${pct(sum('drawn') / Math.max(1, sum('tripsByRoad')))} of those to a shop they would not have picked without it; on a road at a time: ${mean('shoppersOnRoad').toFixed(2)} shoppers, ${mean('othersOnRoad').toFixed(2)} others`);
for (const kind of ['boots', 'fun', 'melee', 'ranged']) {
  const stood = sum(`stood ${kind}`) / 60;
  const life = stood / Math.max(1, sum(`lost ${kind}`));
  const earns = sum(`earned ${kind}`) / stood;
  console.log(`  ${kind}: ${(stood / minutes).toFixed(1)} standing, price ${(sum(`price ${kind}`) / 60 / stood).toFixed(2)}, ${(sum(`sales ${kind}`) / minutes).toFixed(0)} spent a minute, each lasts ${life.toFixed(1)} min and earns ${earns.toFixed(0)} a minute: profit after upkeep ${((earns - rs[0].upkeep) * life - rs[0].cost).toFixed(0)}`);
}
if (sum('sided'))
  console.log(`  packs: ${mean('pack packs').toFixed(1)} a game, of ${(sum('pack members') / Math.max(1, sum('pack packs'))).toFixed(1)} devils, ${pct(sum('pack big') / Math.max(1, sum('pack packs')))} of 3 or more; ${pct(sum('pack arrived') / Math.max(1, sum('pack raids')))} of the ${mean('pack raids').toFixed(1)} with somewhere to go got there; ${mean('packed').toFixed(1)} devils and ${mean('defending').toFixed(1)} defenders at a time; ${(sum('devilKills') / minutes).toFixed(1)} of ${(sum('kill') / minutes).toFixed(1)} kills a minute are by devils, ${(sum('villageKills') / minutes).toFixed(1)} of someone of another village; ${mean('ghosts').toFixed(0)} are ghosts; ${(sum('shackDown') / minutes).toFixed(2)} buildings lost a minute, ${(sum('devilWrecks') / minutes).toFixed(2)} to devils; ${mean('sided').toFixed(0)} of ${rs[0].players} belong to a village, the biggest has ${(sum('big') / Math.max(1, sum('sides'))).toFixed(0)} and the next ${(sum('second') / Math.max(1, sum('sides'))).toFixed(0)}`);
if (sum('hovels')) {
  // What all shops of its town earn more with each hovel, against what it costs and how long it stands.
  const stood = sum('hovels') * (minutes / rs.length);
  const gain = (sum('hovelGain') + sum('makers')) / stood;
  const life = stood / Math.max(1, sum('hovelsWrecked') + sum('hovelsOut'));
  console.log(`  hovels: ${mean('hovels').toFixed(1)} standing, ${mean('hovelsInTown').toFixed(1)} of them by a town, for ${mean('goodTowns').toFixed(1)} towns of 3 shops or more; ${(sum('hovelsWrecked') / minutes).toFixed(3)} wrecked and ${(sum('hovelsOut') / minutes).toFixed(3)} fallen apart a minute; each lasts ${life.toFixed(1)} min and earns ${gain.toFixed(1)} a minute (${(sum('makers') / stood).toFixed(1)} of it for goods, the rest for the shops of its town): profit after upkeep ${((gain - rs[0].hovelUpkeep) * life - rs[0].hovelCost).toFixed(0)}, paid back in ${(rs[0].hovelCost / (gain - rs[0].hovelUpkeep)).toFixed(0)} min`);
}
for (const k of [0, 1, 2, 3, 4, 'small', 'big']) {
  const n = sum(`by ${k} time`);
  if (!n) continue;
  const each = (what) => sum(`by ${k} ${what}`) / n;
  console.log(`  ${typeof k === 'string' ? `${k} towns (${k === 'big' ? 'more hovels at work for others than any town does well with' : 'the others'})` : `towns that trade with ${k === 4 ? '4 or more' : k} others`}: ${(n / 60 / minutes).toFixed(2)} at a time, ${each('middle').toFixed(0)} m from the middle, with ${each('hovels').toFixed(1)} hovels, ${each('shops').toFixed(1)} shops of ${each('kinds').toFixed(1)} kinds that earn ${(each('earned') * 60).toFixed(0)} a minute, ${((each('earned') * 60) / Math.max(0.01, each('shops'))).toFixed(0)} each${typeof k === 'string' ? '' : `; ${(each('sold') * 60).toFixed(2)} of its crates are sold a minute, which pays its hovels ${(each('goods') * 60).toFixed(0)}`}`);
}
for (const [k, what] of [['raids', 'all'], ['small', '1 or 2 devils'], ['big', '3 or more'], ['hoveled', 'with hovels'], ['bare', 'without']]) {
  const n = sum(`${k} n`);
  if (n) console.log(`  raids on towns (${what}): ${n}, on ${(sum(`${k} shops`) / n).toFixed(1)} shops and ${(sum(`${k} hovels`) / n).toFixed(1)} hovels, took ${(sum(`${k} lost hovels`) / n).toFixed(2)} hovels, ${(sum(`${k} lost shops`) / n).toFixed(2)} shops and ${(sum(`${k} lost squares`) / n).toFixed(2)} squares each, nothing ${pct(sum(`${k} nothing`) / n)} of the time; after it ${pct(sum(`${k} stands`) / n)} still had a shop and ${pct(sum(`${k} village`) / n)} two or more`);
}
if (sum('devilWrecks')) console.log(`  devils bring down in 10 minutes: ${['hovel', 'townShop', 'town', 'otherShop', 'neutral', 'other'].map((k) => `${((10 * sum(`devils ${k}`)) / minutes).toFixed(2)} ${{ hovel: 'hovels', townShop: 'shops in a town', town: 'town squares', otherShop: 'other shops of players', neutral: 'neutral shops', other: 'other buildings' }[k]}`).join(', ')}`);
console.log(`  players hold ${mean('coins').toFixed(0)} coins on average`);
console.log(`  lightning: ${(sum('lightning') / minutes).toFixed(1)} bolts and ${(sum('struck') / minutes).toFixed(2)} deaths a minute, ${(sum('glass') / minutes).toFixed(2)} pieces of glass picked up; ${(sum('kite') / minutes).toFixed(2)} kites go up a minute`);
for (const kind of ['light', 'big'])
  console.log(`  ${kind} storms: burn ${(sum(`burned ${kind}`) / minutes).toFixed(2)} shops a minute, are pulled ${pct(mean(`pulled ${kind}`))} of the time by ${(sum(`crew ${kind}`) / Math.max(1, sum(`crews ${kind}`))).toFixed(1)}, and have kites that do not move them ${pct(mean(`stuck ${kind}`))}; every 10 minutes they come over ${((10 * sum(`pulled over ${kind}`)) / minutes).toFixed(1)} shops while pulled and ${((10 * sum(`blown over ${kind}`)) / minutes).toFixed(1)} on the wind`);
if (sum('cratesTaken'))
  console.log(`  crates: ${(sum('cratesTaken') / minutes).toFixed(2)} leave a square a minute and ${(sum('cratesSold') / minutes).toFixed(2)} are sold, for ${(sum('crateCoins') / Math.max(1, sum('cratesSold'))).toFixed(0)} coins each; ${(sum('cratesLost') / minutes).toFixed(2)} are lost a minute and ${(sum('cratesDown') / minutes).toFixed(2)} put down, ${pct(sum('cratesRobbed') / Math.max(1, sum('cratesSold')))} are sold by someone who took it later; a crate is ${(sum('crateSeconds') / Math.max(1, sum('cratesSold'))).toFixed(0)} s under way; ${mean('cratesWaiting').toFixed(1)} wait; ${mean('carriers').toFixed(2)} players carry one at a time, ${pct(sum('carriersOnRoad') / Math.max(1e-9, sum('carriers')))} of that on a road, for ${(sum('crateCoins') / minutes / Math.max(1e-9, mean('carriers'))).toFixed(0)} coins a minute each; ${mean('bandits').toFixed(2)} are out to rob one`);
if (sum('wagons') || sum('cartSold'))
  console.log(`  wagons: ${mean('wagons').toFixed(1)} bought a game, ${mean('carting').toFixed(2)} bots drive one at a time and ${mean('cartWalks').toFixed(2)} walk to one; they sell ${(sum('cartSold') / minutes).toFixed(2)} crates a minute; a wagon brings ${(sum('cartSold') / Math.max(1, sum('wagons'))).toFixed(1)} crates for ${(sum('cartCoins') / Math.max(1, sum('wagons'))).toFixed(0)} coins (it costs ${rs[0].wagonCost}); ${(sum('cartCoins') / minutes / Math.max(1e-9, mean('carting') + mean('cartWalks'))).toFixed(0)} coins a minute of driving and walking to it, before what it costs`);
console.log(`  upkeep: ${(sum('shopsOut') / minutes).toFixed(3)} shops and ${(sum('waypointsOut') / minutes).toFixed(2)} waypoints fall apart a minute`);
console.log(`  ${(sum('ms') / minutes).toFixed(0)} ms of computing for each minute of play`);
if (sum('walls')) {
  console.log(`  walls: ${mean('walls').toFixed(0)} pieces, ${mean('gates').toFixed(1)} of them gates; ${mean('closedRings').toFixed(1)} squares walled in, ${mean('openRings').toFixed(1)} not; ${(sum('wallDown') / minutes).toFixed(2)} pieces broken a minute`);
  if (sum('alarmShut') + sum('alarmOpen')) console.log(`  while devils are near, ${pct(sum('alarmShut') / (sum('alarmShut') + sum('alarmOpen')))} of the gates are closed`);
}
// The truths about villages and roads in balanceGuide.md (V1, V2, V4, V5). Single games differ a lot: judge them over 12 games or more.
const zone = process.env.ZONE ?? 'start';
const share = (k) => sum(k) / Math.max(1e-9, sum('several'));
const got3 = rs.filter((r) => r.first3 !== undefined).length / rs.length;
const truths = [
  ['V1', 'three villages or more, of the time', mean('has3') + mean('has4'), { start: 0.5 }[zone]],
  ['V2', 'two villages or more, of the time', 1 - mean('has0') - mean('has1'), 0.5],
  ['V4', 'towns of 5 minutes or older with a road', sum('settledRoad') / Math.max(1e-9, sum('settled')), 0.9],
  ['V4', 'some villages joined by road, of the time that there are more', share('someJoined'), { start: 0.8, average: 0.6, warzone: 0.45 }[zone]],
  ['V5', 'games with three villages at some moment', got3, 0.75],
];
for (const [id, what, x, least] of truths) if (least !== undefined) console.log(`  ${x >= least ? 'holds ' : 'BROKEN'} ${id}: ${what}: ${pct(x)} (at least ${pct(least)})`);
