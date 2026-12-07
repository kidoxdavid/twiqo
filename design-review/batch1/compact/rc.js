const { chromium } = require('playwright');
const fs = require('fs');
const base = '/home/user/twiqo/design-review/batch1/';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2400, height: 1000 } });
  fs.mkdirSync(base + 'compact/out', { recursive: true });
  fs.mkdirSync(base + 'compact/old', { recursive: true });
  const files = fs.readdirSync(base + 'compact').filter((f) => /^[0-3]\d_.*\.html$/.test(f));
  const over = [];
  for (const [dir, tag] of [['compact/', 'out'], ['', 'old']]) {
    for (const f of files) {
      await p.goto('file://' + base + dir + f);
      await p.waitForTimeout(250);
      const ph = await p.$$('.phone');
      for (let i = 0; i < ph.length; i++) {
        await ph[i].screenshot({ path: base + 'compact/' + tag + '/' + f.replace('.html', '') + '_' + i + '.png' });
        if (tag === 'out') {
          const o = await ph[i].evaluate((e) => {
            const pr = e.getBoundingClientRect();
            const bad = [];
            e.querySelectorAll('*').forEach((x) => {
              const r = x.getBoundingClientRect();
              if (r.width && r.right > pr.right - 7 && !x.closest('.chips') && !x.closest('.scrim')) bad.push(String(x.className).slice(0, 20));
            });
            return bad.slice(0, 3);
          });
          if (o.length) over.push(f + '#' + i + ' ' + o.join(','));
        }
      }
    }
  }
  console.log(over.join('\n') || 'no overflow');
  await b.close();
})();
