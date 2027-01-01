# 手工飛線鍵盤產生器

把鍵帽排列轉成手工飛線鍵盤的全套圖檔：3D 列印定位板和底殼、漆包線走線圖、裁線表、QMK 與 Vial 韌體設定。整個工具是一個網頁檔，不用安裝。

**直接使用：<https://kanoaarashi.github.io/handwired-keyboard-generator/>**

![3D 預覽，M8 航插版](docs/preview-front.png)

![3D 預覽，拇指側墊高 10 度](docs/preview-side.png)

![3D 預覽，底面看得到走線](docs/preview-back.png)

## 使用

1. 用 Chrome 或 Edge 打開上面的網址。要離線使用，就下載 [`index.html`](index.html)，再用瀏覽器打開。
2. 「1 排列」：選範例，拖曳按鍵，設定每顆鍵的功能。已經在 [keyboard-layout-editor.com](https://www.keyboard-layout-editor.com/) 排好的話，按「匯入 KLE」，貼上「Raw data」的文字，或選下載的 `.json` 檔。斜的鍵和直的 2u 鍵照原本的角度放，旋鈕要自己加。點一顆鍵可以輸入角度或左右轉，按「多選」可以好幾顆一起拖、一起轉。
3. 「2 定位板」：點「底殼」選左右互連的接口、腳座位置和拇指側墊高角度，再按「存 3D 列印檔」。壓縮檔裡有定位板、底殼、腳座、試片、零件表和組裝步驟。先印試片，再印整塊。
4. 「3 走線與焊接」：存走線圖和韌體資料包。
5. 「4 3D 預覽」：看成品樣子，圖上標出外殼的長、寬、高。

排列、走線或鏤空風格改過以後，定位板、底殼、走線圖、韌體要一起重新存檔，不能混用新舊檔案。

## 支援的零件

| 零件 | 規格 |
|---|---|
| 主控 | Raspberry Pi Pico（RP2040），有線。每片用 4 顆 M2 × 6 圓頭螺絲和 4 顆 M2 螺帽鎖在定位板背面 |
| 排針 | 2.54 mm 單排，只焊有用到的腳位 |
| 軸體 | 凱華 Choc V2 三腳軸（矮軸、十字軸心）。MX 和 Choc V1 不能用 |
| 二極體 | 1N4148，DO-35 玻璃封裝 |
| 銅線 | 可直焊的聚氨酯漆包線，建議 0.8 mm |
| 旋鈕 | EC11，帶按壓、M7 螺牙軸套 |
| 左右互連接口 | M8 三孔母座（A 編碼、焊線式、從面板外面裝、面板孔 8 mm、螺帽對邊 10 mm），整個收在外殼的高度裡，鎖在定位板背面的立板上。尺寸和腳號照 [Tensility 54-00296](https://tensility.s3.us-west-2.amazonaws.com/uploads/pdffiles/54-00296.pdf) 的原廠圖 |
| 腳座 | 分開列印，每個用 2 顆 M3 × 10 鎖進側牆的 M3 熱熔銅螺母，再裝 M6 調整腳。每半 2 個 |
| 腳墊 | 每半 4 個，板子寬的時候 6 個。拆掉腳座就能平放 |
| 底殼螺絲 | M2，從正面鎖，螺帽藏在底殼下面 |

### 主控怎麼固定

Pico 有零件的那一面朝前，從定位板的窗口看得到。兩排針腳被定位板蓋住，從正面摸不到。排針焊在背面，銅線在排針旁邊往上折 90 度，貼著針焊。

![從正面看 Pico](docs/preview-pico.png)

### 左右兩片 Pico 的接法

三條線，左右同腳號相接：第 39 腳 VSYS、第 38 腳 GND、第 6 腳 GP4。同時只插一邊的 USB，插拔連接線之前先拔 USB。這三條線也用漆包線走，走線圖和線表裡都有。

![背面的排針、接口和它的三條銅線](docs/preview-link.png)

### 底殼的強度

底面固定鏤空 48%。改過排列以後，網頁會估算每顆鍵按下去 30 N 時下沉多少，超過 1.6 mm 就自動補強：軟的鍵旁邊加支撐柱、中間加腳墊、底面加厚到 4 mm。補強以後還是太軟的鍵，會用橘色框標出來。

### 軸體方向

三腳軸只焊 ① 和 ②。第三支腳剪到和軸體底部齊平，否則會擋到銅線。

![軸體方向](docs/switch-pins.png)

## 範例

[`examples/分離42-仿生`](examples/分離42-仿生)：分離式 42 鍵、仿生鏤空、二極體在按鍵上方、M8 航插。內容有定位板、底殼和腳座 STL、試片、走線圖、線表、韌體資料包。

## 編譯韌體

需要 Linux。Windows 請用 WSL（沒有測試過）。

```sh
sudo apt install git make gcc-arm-none-eabi libnewlib-arm-none-eabi python3-venv unzip
bash tools/build-vial.sh 韌體資料包.zip 輸出資料夾
```

分離式會得到左右兩個 UF2 檔，左半燒左半的，右半燒右半的。

## 修改原始碼

需要 Node.js 18 以上，不用裝其他套件。

```sh
node build.mjs        # 合併成 index.html
node test/check.mjs   # 檢查走線、軸腳、定位板和底殼網格、外殼高度、航插裝不裝得進去、強度，約 2 分鐘
```

| 檔案 | 內容 |
|---|---|
| `src/core.js` | 排列、矩陣、走線、檢查、DXF、韌體輸出 |
| `src/tilt.js` | 轉過角度的鍵：是否重疊、孔的位置、銅線接到轉過的接腳 |
| `src/kle.js` | 讀 keyboard-layout-editor.com 的排列 |
| `src/form.js` | 定位板外框、鏤空、螺絲位置 |
| `src/solid.js` | 定位板的 3D 列印模型 |
| `src/case.js` | 底殼、側壁鏤空、接口和它的銅線、腳座、零件表 |
| `src/strength.js` | 估算按鍵下沉多少，太軟就補強 |
| `src/engine.js` | 頁面和背景執行緒共用的計算入口，算穩固度和 3D 模型時畫面不會停住 |
| `src/view3d.js` | 3D 預覽 |
| `src/page.head.html`、`src/page.ui.js` | 頁面和操作 |
| `vendor/` | 第三方程式庫與授權 |

不要直接改 `index.html`，它會被 `build.mjs` 覆蓋。

## 目前狀態與限制

- 走線、強度、網格都只用程式檢查過。範例韌體可以編譯。**還沒有實際列印、焊接、燒錄過。** 先印試片，焊一小塊測試，再做整把。
- 主控只支援 Pico。還沒有 nRF52840、軌跡球開孔。
- 2u 以上的鍵沒有衛星軸，按邊緣會傾斜。
- 鍵可以轉任意角度。轉過的鍵附近銅線會自動改道，改不過去時會顯示走線不合格，不讓你匯出走線圖和韌體。旋鈕不能轉。
- 定位板底下要有支撐：用產生的底殼，或自己做平底的外殼。
- 所有外殼最多 15 mm 高，不含腳、軟墊和鍵帽。
- M8 插座的尺寸取自一份原廠圖，不同廠牌會差一點。買到後先量螺帽對邊（10 mm）和螺帽厚度（2.3 mm 以內），再印定位板。
- 左右兩半的 M8 插座要轉到不同的方向，1、3、4 號腳才會對到同一條線。方向看「3 走線與焊接」最下面的「兩半之間的連線」。
- 主控可以放在按鍵的上、下、左、右，不能插在一體式鍵盤的左右兩群按鍵中間。

## 第三方授權

- [three.js](https://threejs.org) 0.188.0，MIT，[`vendor/three.LICENSE`](vendor/three.LICENSE)
- [earcut](https://github.com/mapbox/earcut) 3.3.0，ISC，[`vendor/earcut.LICENSE`](vendor/earcut.LICENSE)
- [Clipper](http://www.angusj.com) 6.4.2（clipper-lib），Boost，[`vendor/clipper.LICENSE`](vendor/clipper.LICENSE)
- 測試用的軸腳座標取自 [kiswitch](https://github.com/kiswitch/kiswitch) 的 Choc V2 焊盤檔
