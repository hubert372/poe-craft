// Regex do wyszukiwarki w grze (stash): podświetla przedmiot, gdy ma mod o wartości co najmniej
// z najniższego akceptowanego tieru. Jeden regex na mod; kilka naraz łączy się spacją (= wszystkie muszą pasować).
const TOKEN = /\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)|\d+(?:\.\d+)?/g;
const first = text => { TOKEN.lastIndex = 0; const m = TOKEN.exec(text); return m ? { m, lo: m[1] ?? m[0], hi: m[2] ?? m[0] } : null; };

// wyrażenie pasujące do liczby całkowitej >= n (do maxLen cyfr)
export function geNum(n, maxLen) {
  const s = String(n), L = s.length, alts = [];
  for (let i = L - 1; i >= 0; i--) {
    const lo = i === L - 1 ? +s[i] : +s[i] + 1;
    if (lo > 9) continue;
    alts.push(s.slice(0, i) + (lo === 9 ? '9' : lo === 0 ? '\\d' : `[${lo}-9]`) + '\\d'.repeat(L - 1 - i));
  }
  for (let k = L + 1; k <= maxLen; k++) alts.push('[1-9]' + '\\d'.repeat(k - 1));
  return alts.length === 1 ? alts[0] : '(' + alts.join('|') + ')';
}

const escRe = s => s.replace(/[.+*?()[\]{}|^$\\]/g, '\\$&');
function tail(rest, max = 26) {
  // pozostałe liczby w tekście zastępujemy \d+, tekst skracamy na granicy słowa
  let out = '';
  for (const part of rest.split(/(\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|\d+(?:\.\d+)?)/)) {
    const piece = /^\(?\d/.test(part) ? '\\d+' : escRe(part.toLowerCase());
    if (out.length + piece.length > max) {
      if (!/^\\d/.test(piece)) { const cut = piece.slice(0, max - out.length); out += cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : (out ? '' : cut); }
      break;
    }
    out += piece;
  }
  return out.replace(/\\$/, '').trimEnd();
}

// t = cel z resolveTargets(); zwraca { re, exact } albo null
export function modRegex(t) {
  if (!t.acc.length) return null;
  const worst = t.acc[t.acc.length - 1].m.x.split('\n')[0], best = t.acc[0].m.x.split('\n')[0];
  const fw = first(worst), fb = first(best);
  if (!fw) return { re: `"${tail(worst)}"`, exact: true };
  const before = escRe(worst.slice(0, fw.m.index).toLowerCase()).replace(/^\\\+/, '');
  const rest = worst.slice(fw.m.index + fw.m[0].length);
  const whole = x => /^\d+$/.test(x);
  const rising = fb && whole(fw.lo) && whole(fb.hi) && +fb.hi >= +fw.lo;
  const num = rising ? geNum(+fw.lo, Math.max(String(fb.hi).length, String(fw.lo).length)) : '[\\d.]+';
  return { re: `"${before}${num}${tail(rest)}"`, exact: !!rising };
}
