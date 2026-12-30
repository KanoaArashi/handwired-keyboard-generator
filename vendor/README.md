# 第三方程式庫

| 檔案 | 來源 | 授權 |
|---|---|---|
| `earcut.min.js` | npm `earcut` 3.3.0 | ISC |
| `clipper.min.js` | npm `clipper-lib` 6.4.2 | Boost |
| `three-lite.min.js` | npm `three` 0.188.0，只打包用到的部分 | MIT |

`three-lite.min.js` 由 `three-lite.src.js` 打包。要重新產生：

```sh
npm install three@0.188.0 esbuild
npx esbuild three-lite.src.js --bundle --minify --format=iife --global-name=T3 --outfile=three-lite.min.js
```
