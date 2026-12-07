const { chromium } = require('playwright');
const fs = require('fs');
const base = '/home/user/twiqo/design-review/batch1/compact/';
const sizes = [[320, 640], [375, 812], [390, 844], [430, 932]];
const pages = ['01_home', '02_market', '09_move_landing', '13_booking'];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 1100 } });
  fs.mkdirSync(base + 'vm', { recursive: true });
  const rows = [];
  for (const pg of pages) {
    for (const [w, h] of sizes) {
      await p.goto('file://' + base + pg + '.html');
      await p.waitForTimeout(200);
      const r = await p.evaluate(([w, h]) => {
        const e = document.querySelector('.phone');
        e.style.width = w + 16 + 'px'; e.style.height = h + 16 + 'px';
        const pr = e.getBoundingClientRect();
        const bad = [];
        e.querySelectorAll('*').forEach((x) => {
          const r = x.getBoundingClientRect();
          if (r.width && r.right > pr.right - 7.5 && !x.closest('.chips') && !x.closest('.scrim')) bad.push(String(x.className).slice(0, 18));
        });
        const sc = e.querySelector('.scroll');
        const nav = e.querySelector('.bnav');
        return { bad: bad.slice(0, 3), nav: nav ? Math.round(nav.getBoundingClientRect().height) : 0 };
      }, [w, h]);
      await p.waitForTimeout(100);
      await (await p.$('.phone')).screenshot({ path: `${base}vm/${pg}_${w}.png` });
      rows.push(`${pg} ${w}x${h} nav=${r.nav} overflow=${r.bad.join(',') || 'none'}`);
    }
  }
  console.log(rows.join('\n'));
  let cells = '';
  for (const pg of pages) {
    cells += `<div class="r"><div class="l">${pg}</div>` + sizes.map(([w, h]) => `<figure><img src="vm/${pg}_${w}.png"><figcaption>${w}×${h}</figcaption></figure>`).join('') + '</div>';
  }
  fs.writeFileSync(base + 'vm_tmp.html', `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:24px;background:#DDE4F2;font-family:system-ui;color:#14213D}h1{font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#5B6784;margin:0 0 14px}.r{display:flex;gap:16px;align-items:flex-start;margin-bottom:22px}.l{writing-mode:vertical-rl;font-weight:800;font-size:12px;width:16px}figure{margin:0}img{display:block;height:480px;width:auto}figcaption{font-size:11px;font-weight:800;color:#5B6784;text-align:center;margin-top:4px}</style><h1>Compact · screen-size test (320×640 · 375×812 · 390×844 · 430×932)</h1>${cells}`);
  const q = await b.newPage({ viewport: { width: 1500, height: 900 } });
  await q.goto('file://' + base + 'vm_tmp.html');
  await q.waitForTimeout(400);
  await q.screenshot({ path: base + 'sheetMatrix.png', fullPage: true });
  await b.close();
})();
