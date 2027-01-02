/**
 * Trains what the bots like (PREFERENCE in sim/ai.ts) on coins, so that they go where people who want coins would go (see
 * *Trained bots* in balanceGuide.md). It learns one number per game: how many times more every personality likes it than now.
 *
 * In each round every bot of every game gets likings of its own, a random bit off the current ones. What those who earned more
 * than others of their type have in common moves the current ones (an evolution strategy). The average of the later rounds is the
 * result. Then, on maps it did not train on, half of the bots play with the trained likings and half with those of the code, and
 * each seed is played twice, with the halves swapped.
 *
 * Usage: npm run train:bots [-- zones, comma separated]   (default: Meadows, Midland and Frozen Hell; one set of likings for all of them)
 *   ROUNDS=6; GAMES=5: games a zone in each round; TEST=3: test maps a zone; JOBS=8: games at a time; SEED=1000: the first map
 *   SHARES=shares.json: also writes how the playing time of the trained bots divides (%), to compare with balanceGuide.md
 *   FROM='{"ball":1.5}': start from these multipliers; with ROUNDS=0 it only tests them
 *   PAY=shoot,golf: does not train, but tells how many times as much these games should pay for bots to like them just as they do now
 *     (with FROM: as much as that says). Set how much they should be played with the likings, get the pay, change it, and train to check.
 *   AIM=aims.json (from score-chart.mjs --aims), with one zone: does not train on coins, but finds the likings with which games take the
 *     share of time we want. What they should pay for it, PAY then tells, with these likings in FROM.
 *   WARMUP=1200: seconds a game goes on before it counts (60). Towns and stables take 5 to 15 minutes to come, and with them trade,
 *     wolves and cattle: to see how the playing time divides, rather than to train, take long enough.
 * Coins count after what others take, and without what is spent.
 */
import { fork } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DT = 1 / 20;
const WARMUP = Number(process.env.WARMUP ?? 60);
const SPREAD = 0.5; // How far off the likings of each bot are (standard deviation of their logarithm).
const STEP = 6; // How far a round moves: this times the slope, in standard deviations of income.
const MAX_STEP = 0.6;
/** What pays in which game: the functions of the sim in which its coins change hands. */
const SOURCES = { hunt: ['completePick'], shoot: ['hitPigeon'], golf: ['finishBall'], ball: ['catchBall'], crown: ['stepCrowns', 'takeCrown'] };
/** What bots do that is no game: left out of SHARES. */
const ERRANDS = ['ghost', 'left', 'arm', 'shoe', 'shop', 'keep', 'contract', 'hide', 'decorate', 'kite', 'totem', 'survive'];
const self = fileURLToPath(import.meta.url);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

if (process.send) {
  const sim = await import(pathToFileURL(process.argv[2]).href);
  process.on('message', (job) => process.send(play(sim, job)));
} else await main();

/** Plays one game, and returns what every bot earned a minute, and how its likings were off. */
function play({ AIDirector, botType, playersIn, populate, PREFERENCE, Sim, World, worldOptionsFor, zoneOf }, job) {
  const { zone: id, seed, theta, half, seconds } = job;
  const zone = zoneOf(id);
  const bots = playersIn(zone);
  const sim = new Sim(new World(seed, undefined, zone), seed + 1, worldOptionsFor(bots));
  const ai = new AIDirector(sim, seed + 2);
  sim.removePlayer(populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots }).id);
  const keys = Object.keys(PREFERENCE);
  const random = dice(seed);
  const scaled = (l, k) => (typeof l === 'number' ? l * k : Object.fromEntries(Object.entries(l).map(([at, x]) => [at, scaled(x, k)])));
  const out = new Map();
  ai.brains.forEach((b, i) => {
    const trained = half === undefined || half === 2 || i % 2 === half; // (2: all of them, just as theta says)
    const off = keys.map(() => (half === undefined ? normal(random) : 0));
    if (trained) b.likes = Object.fromEntries(keys.map((k, j) => [k, scaled(PREFERENCE[k], Math.exp(theta[j] + SPREAD * off[j]))]));
    out.set(b.player.id, { type: botType(b.personality), trained, off, coins: 0, time: {}, earned: {}, from: {} });
  });
  let on = false;
  let source = 'other';
  for (const [game, names] of Object.entries(SOURCES)) {
    for (const name of names) {
      if (typeof sim[name] !== 'function') throw new Error(`the sim has no ${name} (see SOURCES)`);
      const f = sim[name].bind(sim);
      sim[name] = (...a) => {
        const was = source;
        source = game;
        try {
          return f(...a);
        } finally {
          source = was;
        }
      };
    }
  }
  const earn = (p, coins) => {
    const o = out.get(p.id);
    if (!on || !o) return;
    o.coins += coins;
    o.from[source] = (o.from[source] ?? 0) + (coins * 60) / seconds;
    const m = doing(ai.brainFor(p.id));
    o.earned[m] = (o.earned[m] ?? 0) + coins;
  };
  const award = sim.award.bind(sim);
  sim.award = (p, coins, kind) => {
    earn(p, coins);
    award(p, coins, kind);
  };
  const take = sim.takeCoins.bind(sim);
  sim.takeCoins = (from, to, most, ...rest) => {
    const coins = take(from, to, most, ...rest);
    earn(from, -coins);
    earn(to, coins);
    return coins;
  };
  for (let n = 0; n < (WARMUP + seconds) / DT; n++) {
    on = n * DT >= WARMUP;
    ai.update(DT);
    sim.step(DT);
    if (on && n % 20 === 0) for (const b of ai.brains) {
      const o = out.get(b.player.id);
      if (o) o.time[doing(b)] = (o.time[doing(b)] ?? 0) + 1;
    }
  }
  return { ...job, bots: [...out.values()].map((o) => ({ ...o, coins: (o.coins * 60) / seconds })) };
}

/** What a bot does, and for what walks to a game or totem count too. */
function doing(b) {
  if (!b) return 'left';
  if (b.player.ghost) return 'ghost';
  if (b.player.quest) return b.player.quest.kind;
  if (b.player.duel) return 'duel';
  if (b.mode === 'totem' && b.goal?.kind === 'totem') return b.goal.totem.kind;
  return b.mode === 'range' ? 'shoot' : b.mode;
}

/** Random numbers from 0 to 1, the same for the same seed (mulberry32). */
function dice(seed) {
  let a = Math.imul(seed, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(random) {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

async function main() {
  const chosen = process.argv[2]?.split(',');
  const [rounds, games, test, jobs, first] = [['ROUNDS', 6], ['GAMES', 5], ['TEST', 3], ['JOBS', 8], ['SEED', 1000]].map(([k, d]) => Number(process.env[k] ?? d));
  const { rolldown } = await import('rolldown');
  const dir = mkdtempSync(join(tmpdir(), 'train-bots-'));
  const entry = join(dir, 'entry.ts');
  const src = (file) => JSON.stringify(resolve(dirname(self), '../src/sim', file));
  writeFileSync(entry, ['ai', 'roster', 'sim', 'world', 'zones'].map((f) => `export * from ${src(f)};`).join('\n'));
  const bundle = join(dir, 'sim.mjs');
  await (await rolldown({ input: entry, logLevel: 'silent' })).write({ file: bundle, format: 'esm' });
  const { PREFERENCE, ZONES } = await import(pathToFileURL(bundle).href);
  const zones = chosen ?? ['start', 'average', 'warzone'];
  const keys = Object.keys(PREFERENCE);
  const workers = Array.from({ length: jobs }, () => fork(self, [bundle]));
  const run = async (queue) => {
    const results = [];
    await Promise.all(
      workers.map(async (w) => {
        for (let job; (job = queue.shift()); ) {
          results.push(
            await new Promise((ok, no) => {
              const died = () => no(new Error(`a game ended early: ${JSON.stringify(job)}`));
              w.once('exit', died);
              w.once('message', (r) => {
                w.off('exit', died);
                ok(r);
              });
              w.send(job);
            }),
          );
        }
      }),
    );
    return results;
  };
  try {
    const from = JSON.parse(process.env.FROM ?? '{}');
    for (const k of Object.keys(from)) if (!keys.includes(k)) throw new Error(`no such game: ${k} (there are ${keys.join(', ')})`);
    let theta = keys.map((k) => Math.log(from[k] ?? 1));
    const show = (t) => keys.map((k, i) => `${k} ${Math.exp(t[i]).toFixed(2)}`).join(', ');
    if (process.env.AIM) {
      const aims = JSON.parse(readFileSync(process.env.AIM, 'utf8'))[zones[0]];
      const recent = [];
      for (let round = 0; round < rounds; round++) {
        const bots = (await run(Array.from({ length: games }, (_, i) => ({ zone: zones[0], seed: first + round * 100 + i, theta, half: 2, seconds: 240 })))).flatMap((g) => g.bots);
        const time = {};
        for (const b of bots) for (const [k, n] of Object.entries(b.time)) if (!ERRANDS.includes(k)) time[k] = (time[k] ?? 0) + n;
        const all = Object.values(time).reduce((a, n) => a + n, 0);
        const is = (a) => (100 * a.modes.reduce((x, m) => x + (time[m] ?? 0), 0)) / all;
        console.log(`round ${round + 1}, share > aim (liking ×): ${Object.entries(aims).map(([k, a]) => `${k} ${is(a).toFixed(1)} > ${a.aim} (${Math.exp(theta[keys.indexOf(k)]).toFixed(2)})`).join(', ')}`);
        if (round >= rounds / 2) recent.push(theta);
        theta = theta.map((t, i) => (aims[keys[i]] ? Math.max(-4, Math.min(3, t + Math.max(-1, Math.min(1, 0.8 * Math.log(aims[keys[i]].aim / Math.max(0.3, is(aims[keys[i]]))))))) : t));
      }
      theta = keys.map((_, i) => mean([...recent, theta].map((t) => t[i])));
      console.log(JSON.stringify(Object.fromEntries(keys.map((k, i) => [k, Number(Math.exp(theta[i]).toFixed(3))]))));
      return;
    }
    if (process.env.PAY) {
      const pays = process.env.PAY.split(',');
      for (const k of pays) if (!SOURCES[k]) throw new Error(`cannot tell what ${k} pays (see SOURCES)`);
      const played = await run(zones.flatMap((zone, z) => Array.from({ length: games * Math.max(1, rounds) }, (_, i) => ({ zone, seed: first + z * 1000 + i, theta, seconds: 240 }))));
      showPay(played, keys, pays, zones);
      return;
    }
    // The result is the average of the second half of the rounds: each one wanders a little by chance.
    const late = [];
    for (let round = 0; round < rounds; round++) {
      const played = await run(zones.flatMap((zone, z) => Array.from({ length: games }, (_, i) => ({ zone, seed: first + round * 1000 + z * 100 + i, theta, seconds: 240 }))));
      const slopes = zones.map((zone) => slopesOf(played.filter((g) => g.zone === zone).flatMap((g) => g.bots), keys.length));
      const error = Math.sqrt(mean(slopes.map((s) => 1 / s.n)) / zones.length);
      const slope = keys.map((_, i) => mean(slopes.map((s) => s.slope[i])));
      console.log(`round ${round + 1}: ${zones.map((z, i) => `${z} ${slopes[i].income.toFixed(0)}`).join(', ')} coins a minute`);
      console.log(`  pull, in standard errors: ${keys.map((k, i) => `${k} ${(slope[i] / error).toFixed(1)} (${slopes.map((s) => (s.slope[i] * Math.sqrt(s.n)).toFixed(1)).join(' ')})`).join(', ')}`);
      theta = theta.map((t, i) => t + Math.max(-MAX_STEP, Math.min(MAX_STEP, STEP * slope[i])));
      console.log(`  likings ×: ${show(theta)}`);
      if (round >= rounds / 2) late.push(theta);
    }
    if (late.length) theta = keys.map((_, i) => mean(late.map((t) => t[i])));
    // (With nothing trained there is nothing to swap: then every game is on a map of its own.)
    const same = theta.every((t) => t === 0);
    const tested = await run(zones.flatMap((zone) => Array.from({ length: 2 * test }, (_, i) => ({ zone, seed: 90000 + (same ? i : i >> 1), half: i % 2, theta, seconds: 480 }))));
    console.log(`trained (×): ${show(theta)}`);
    const shares = {};
    for (const zone of zones) {
      const mine = tested.filter((g) => g.zone === zone);
      if (!mine.length) continue;
      const income = (bots, trained) => mean(bots.filter((b) => b.trained === trained).map((b) => b.coins));
      const maps = [...new Set(mine.map((g) => g.seed))].map((seed) => mine.filter((g) => g.seed === seed).flatMap((g) => g.bots));
      const gains = maps.map((bots) => income(bots, true) - income(bots, false));
      const gain = mean(gains);
      const error = Math.sqrt(mean(gains.map((g) => (g - gain) ** 2)) / Math.max(1, gains.length - 1));
      console.log(`${zone}, ${maps.length} new maps: ${income(maps.flat(), false).toFixed(0)} coins a minute as in the code, trained ${gain >= 0 ? '+' : ''}${gain.toFixed(0)} (± ${error.toFixed(0)}), better on ${gains.filter((g) => g > 0).length}`);
      const sum = (trained, what, k) => maps.flat().filter((b) => b.trained === trained).reduce((a, b) => a + (b[what][k] ?? 0), 0);
      const all = [...new Set(maps.flat().flatMap((b) => Object.keys(b.time)))];
      const [t0, t1] = [false, true].map((t) => all.reduce((a, k) => a + sum(t, 'time', k), 0));
      const rows = all.map((k) => ({ k, now: sum(false, 'time', k) / t0, then: sum(true, 'time', k) / t1, pays: ((sum(false, 'earned', k) + sum(true, 'earned', k)) * 60) / (sum(false, 'time', k) + sum(true, 'time', k)) }));
      const games = rows.filter((r) => r.then && !ERRANDS.includes(r.k)).sort((a, b) => b.then - a.then);
      const playing = games.reduce((a, r) => a + r.then, 0);
      shares[zone] = Object.fromEntries(games.map((r) => [r.k, Number(((100 * r.then) / playing).toFixed(2))]));
      const shown = rows.filter((r) => Math.max(r.now, r.then) >= 0.01).sort((a, b) => b.now - a.now);
      console.log(`  time, in the code > trained (coins a minute): ${shown.map((r) => `${r.k} ${(100 * r.now).toFixed(0)}% > ${(100 * r.then).toFixed(0)}% (${r.pays.toFixed(0)})`).join(', ')}`);
    }
    if (process.env.SHARES) writeFileSync(process.env.SHARES, `{\n${Object.entries(shares).map(([z, s]) => `  ${JSON.stringify(z)}: ${JSON.stringify(s)}`).join(',\n')}\n}\n`);
  } finally {
    for (const w of workers) {
      w.removeAllListeners('exit');
      w.kill();
    }
    rmSync(dir, { recursive: true });
  }
}

/** How income goes with each liking: the slope per SPREAD, in standard deviations of income, among bots of the same type. */
function slopesOf(bots, size) {
  const types = Map.groupBy(bots, (b) => b.type);
  const rest = bots.map((b) => b.coins - mean(types.get(b.type).map((q) => q.coins)));
  const sd = Math.sqrt(mean(rest.map((x) => x * x)));
  return { n: bots.length, income: mean(bots.map((b) => b.coins)), slope: Array.from({ length: size }, (_, i) => mean(bots.map((b, j) => (b.off[i] * rest[j]) / sd))) };
}

/**
 * For which pay nobody gains by liking these games more or less than they do: with income = the sum of what each game pays, that is
 * where the slopes of income along their likings are 0. They are linear in the pay, as long as bots play the same way for it.
 */
function showPay(played, keys, pays, zones) {
  const games = played.map((g) => ({ zone: g.zone, bots: g.bots }));
  const solve = (sample) => {
    // (Each zone counts alike: in shares of what bots earn there.)
    const slope = (k, what) =>
      mean(
        zones.map((zone) => {
          const bots = sample.filter((g) => g.zone === zone).flatMap((g) => g.bots);
          if (!bots.length) return 0;
          const types = Map.groupBy(bots, (b) => b.type);
          const avg = new Map([...types].map(([t, list]) => [t, mean(list.map(what))]));
          return mean(bots.map((b) => b.off[keys.indexOf(k)] * (what(b) - avg.get(b.type)))) / mean(bots.map((b) => b.coins));
        }),
      );
    const m = pays.map((k) => [...pays.map((g) => slope(k, (b) => b.from[g] ?? 0)), -slope(k, (b) => b.coins - pays.reduce((a, g) => a + (b.from[g] ?? 0), 0))]);
    return { own: pays.map((_, i) => m[i][i]), rest: m.map((row) => row.at(-1)), times: gauss(m.map((row) => [...row])) };
  };
  const best = solve(games);
  // How far off it may be: the same with games drawn at random from these, over and over.
  const random = dice(7);
  const again = Array.from({ length: 300 }, () => solve(zones.flatMap((zone) => {
    const mine = games.filter((g) => g.zone === zone);
    return mine.map(() => mine[Math.floor(random() * mine.length)]);
  })));
  const at = (list, q) => list.sort((a, b) => a - b)[Math.floor(q * list.length)];
  for (const zone of zones) {
    const bots = games.filter((g) => g.zone === zone).flatMap((g) => g.bots);
    const all = bots.reduce((a, b) => a + Object.values(b.time).reduce((x, y) => x + y, 0), 0);
    console.log(`${zone}: ${mean(bots.map((b) => b.coins)).toFixed(0)} coins a minute; time on ${[...new Set(['hunt', 'ball', ...pays])].map((k) => `${k} ${((100 * bots.reduce((a, b) => a + (b.time[k] ?? 0), 0)) / all).toFixed(1)}%`).join(', ')}`);
  }
  pays.forEach((k, i) => {
    const times = again.map((a) => a.times[i]);
    const own = again.map((a) => a.own[i]);
    console.log(`${k} should pay × ${best.times[i].toFixed(2)} (80% between ${at(times, 0.1).toFixed(2)} and ${at(times, 0.9).toFixed(2)}); liking it more brings in ${(100 * best.own[i]).toFixed(1)}% there (80% between ${(100 * at(own, 0.1)).toFixed(1)} and ${(100 * at(own, 0.9)).toFixed(1)}), and costs ${(100 * best.rest[i]).toFixed(1)}% elsewhere`);
  });
}

/** Solves linear equations: each row has its factors, and then what they should add up to. */
function gauss(m) {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    const pivot = m.reduce((b, row, j) => (j >= i && Math.abs(row[i]) > Math.abs(m[b][i]) ? j : b), i);
    [m[i], m[pivot]] = [m[pivot], m[i]];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const f = m[j][i] / m[i][i];
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}
