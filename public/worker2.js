// PoE2: symulacje w tle.
import { makeCtx, evaluate } from './engine2.js';
import { makePrice } from './prices2.js';

let D = null;
const ready = (async () => {
  const [bases, mods, extras] = await Promise.all(['bases', 'mods', 'extras'].map(n => fetch(`data2/${n}.json`).then(r => r.json())));
  D = { bases, mods, extras };
})();

onmessage = async e => {
  const { job, baseId, ilvl, targets, P, overrides, extra } = e.data;
  try {
    await ready;
    const ctx = makeCtx(D, D.bases.find(b => b.id === baseId), extra);
    const res = evaluate(ctx, ilvl, targets, makePrice(P, overrides), t => postMessage({ job, prog: t }));
    postMessage({ job, res });
  } catch (err) {
    postMessage({ job, error: String(err && err.message || err) });
  }
};
