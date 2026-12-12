const G = require('../js/gen.js');
const N = +process.argv[2] || 200;
const out = [];
for (const g of G.list) for (let s = 1; s <= N; s++) { const o = G.make(g.id, s); out.push({id: g.id, seed: s, check: o.check}); }
process.stdout.write(JSON.stringify(out));
