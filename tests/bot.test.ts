import { afterEach, describe, it, expect } from 'vitest';
import { HOLES, botPlay, rng } from '../src/engine';

// A breath between holes, so the test runner can report progress during the long sums.
afterEach(() => new Promise(r => setTimeout(r, 20)));

// The bot aims perfectly, so it shows every hole can be finished within par.
describe('every hole is playable within par', () => {
  for (const h of HOLES) it(h.name, () => { expect(botPlay(h)).toBeLessThanOrEqual(h.par); }, 60000);
});

// Slow check, run with PAR_CHECK=1: a bot whose shots are a little off (like a careful player)
// averages close to par on every hole. Used to set the pars.
describe.runIf(process.env.PAR_CHECK)('par is fair for a slightly shaky bot', () => {
  for (const [i, h] of HOLES.entries()) it(h.name, () => {
    const runs = [1, 2, 3, 4, 5, 6].map(k => botPlay(h, 7, rng(k * 97 + i)));
    const avg = runs.reduce((a, b) => a + b) / runs.length;
    console.log(h.name, h.par, runs.join(''), avg.toFixed(2));
    expect(avg).toBeLessThanOrEqual(h.par + 0.75);
  }, 120000);
});
