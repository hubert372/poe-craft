// Liczenie w tle, żeby strona się nie zacinała podczas symulacji.
import { makeCtx, evaluate } from './engine.js';
import { makePrice } from './prices.js';

let D = null;
const ready = (async () => {
  const [bases, mods, extras] = await Promise.all(['bases', 'mods', 'extras'].map(n => fetch(`data/${n}.json`).then(r => r.json())));
  D = { bases, mods, extras };
})();

onmessage = async e => {
  const { job, baseId, influences, ilvl, targets, ex, overrides } = e.data;
  try {
    await ready;
    const ctx = makeCtx(D, D.bases.find(b => b.id === baseId), influences);
    const res = evaluate(ctx, ilvl, targets, makePrice(ex, overrides), t => postMessage({ job, prog: t }));
    postMessage({ job, res });
  } catch (err) {
    postMessage({ job, error: String(err && err.message || err) });
  }
};
