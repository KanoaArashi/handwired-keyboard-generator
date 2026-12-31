// 把 src/ 和 vendor/ 合併成單一檔案 index.html。用法：node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const at = p => new URL(p, import.meta.url), read = p => readFileSync(at(p), 'utf8'), next = '</script><script>', calc = '</script><script data-e>'; // data-e：頁面和背景執行緒共用的計算程式
const skip = (s, n) => s.split('\n').slice(n).join('\n');
const html = read('src/page.head.html') + read('src/core.js') + read('src/tilt.js') + read('src/kle.js')
  + calc + '/* earcut 3.3.0, ISC License, Copyright (c) 2026, Mapbox. https://github.com/mapbox/earcut\n' + skip(read('vendor/earcut.LICENSE'), 2) + '*/\n' + read('vendor/earcut.min.js') + '\n'
  + calc + '/* Clipper 6.4.2 (clipper-lib), http://www.angusj.com, Copyright (c) 2010-2017 Angus Johnson, JavaScript port by Timo\n' + read('vendor/clipper.LICENSE') + '*/\n' + read('vendor/clipper.min.js')
  + calc + '\n' + read('src/solid.js') + read('src/form.js') + read('src/case.js') + read('src/ball.js') + read('src/strength.js') + read('src/engine.js')
  + next + '/* three.js 0.188.0, https://threejs.org\n' + read('vendor/three.LICENSE') + '*/\n' + read('vendor/three-lite.min.js')
  + next + '\n' + read('src/view3d.js') + next + '\n' + read('src/page.ui.js') + '</script></body></html>\n';
writeFileSync(at('index.html'), html);
console.log('index.html', Buffer.byteLength(html), 'bytes');
