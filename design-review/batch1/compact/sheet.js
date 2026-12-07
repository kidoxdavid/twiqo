// usage: node sheet.js out.png title mode item1 item2 ...   mode: cmp (old|new pairs) or new (new only)
const { chromium } = require('playwright');
const fs = require('fs');
const base = '/home/user/twiqo/design-review/batch1/compact/';
const [out, title, mode, ...items] = process.argv.slice(2);
const scale = mode === 'cmp' ? 0.62 : 0.8;
let cells = '';
for (const it of items) {
  const [name, label] = it.split('=');
  if (mode === 'cmp') {
    cells += `<div class="pair"><div class="lab">${label || name}</div><div class="row"><figure><img src="old/${name}.png"><figcaption>BEFORE</figcaption></figure><figure><img src="out/${name}.png"><figcaption>COMPACT</figcaption></figure></div></div>`;
  } else {
    cells += `<figure class="one"><img src="out/${name}.png"><figcaption>${label || name}</figcaption></figure>`;
  }
}
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:24px;background:#DDE4F2;font-family:system-ui,sans-serif;color:#14213D}
h1{font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#5B6784;margin:0 0 14px}
.wrap{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}
.pair .lab{font-weight:800;font-size:13px;margin-bottom:6px}.row{display:flex;gap:10px}
figure{margin:0}figure img{display:block;width:${Math.round(406 * scale)}px;height:auto}
figcaption{font-size:10px;font-weight:800;letter-spacing:.08em;color:#5B6784;margin-top:4px;text-align:center}
.one{width:${Math.round(406 * scale)}px}</style><h1>${title}</h1><div class="wrap">${cells}</div>`;
fs.writeFileSync(base + 'sheet_tmp.html', html);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2100, height: 900 } });
  await p.goto('file://' + base + 'sheet_tmp.html');
  await p.waitForTimeout(400);
  await p.screenshot({ path: base + out, fullPage: true });
  await b.close();
})();
