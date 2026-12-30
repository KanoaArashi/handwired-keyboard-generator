# 手工飛線鍵盤產生器

把鍵帽排列轉成手工飛線鍵盤的全套圖檔：3D 列印定位板和底殼、漆包線走線圖、裁線表、QMK 與 Vial 韌體設定。整個工具是一個網頁檔，不用安裝。

**直接使用：<https://kanoaarashi.github.io/handwired-keyboard-generator/>**

![3D 預覽，三孔航插版](docs/preview-front.png)

![3D 預覽，拇指側墊高 10 度](docs/preview-side.png)

![3D 預覽，底面看得到走線](docs/preview-back.png)

## 使用

1. 用 Chrome 或 Edge 打開上面的網址。要離線使用，就下載 [`index.html`](index.html)，再用瀏覽器打開。
2. 「1 排列」：選範例，拖曳按鍵，設定每顆鍵的功能。
3. 「2 定位板」：點「底殼」選左右互連的接口和拇指側墊高角度，再按「存 3D 列印檔」。壓縮檔裡有定位板、底殼、試片、零件表和組裝步驟。先印試片，再印整塊。
4. 「3 走線與焊接」：存走線圖和韌體資料包。
5. 「4 3D 預覽」：看成品樣子。

排列、走線或鏤空風格改過以後，定位板、底殼、走線圖、韌體要一起重新存檔，不能混用新舊檔案。

## 支援的零件

| 零件 | 規格 |
|---|---|
| 主控 | Raspberry Pi Pico（RP2040），有線 |
| 軸體 | 凱華 Choc V2 三腳軸（矮軸、十字軸心）。MX 和 Choc V1 不能用 |
| 二極體 | 1N4148，DO-35 玻璃封裝 |
| 銅線 | 可直焊的聚氨酯漆包線，建議 0.8 mm |
| 旋鈕 | EC11，帶按壓、M7 螺牙軸套 |

| 左右互連接口 | GX12 三孔航空插座，或 Type-C 母座轉接板（預設 20.4 × 14 mm，可以改） |
| 調整腳 | M6，每半 2 支，在拇指側 |
| 固定螺絲 | M2，從正面鎖，螺帽藏在底殼下面 |

### 左右兩片 Pico 的接法

三條線，左右同腳號相接：第 39 腳 VSYS、第 38 腳 GND、第 1 腳 GP0。同時只插一邊的 USB，插拔連接線之前先拔 USB。選 Type-C 時，這個孔只連左右兩半，**不能插電腦或充電器**。

![Type-C 版](docs/preview-usbc.png)

### 軸體方向

三腳軸只焊 ① 和 ②。第三支腳剪到和軸體底部齊平，否則會擋到銅線。

![軸體方向](docs/switch-pins.png)

## 範例

[`examples/分離42-仿生`](examples/分離42-仿生)：分離式 42 鍵、仿生鏤空、二極體在按鍵上方、三孔航插。內容有定位板和底殼 STL、試片、走線圖、線表、韌體資料包。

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
node test/check.mjs   # 檢查走線、軸腳、定位板和底殼網格，約 40 秒
```

| 檔案 | 內容 |
|---|---|
| `src/core.js` | 排列、矩陣、走線、檢查、DXF、韌體輸出 |
| `src/form.js` | 定位板外框、鏤空、螺絲位置 |
| `src/solid.js` | 定位板的 3D 列印模型 |
| `src/case.js` | 底殼、側壁鏤空、接口、調整腳、零件表 |
| `src/view3d.js` | 3D 預覽 |
| `src/page.head.html`、`src/page.ui.js` | 頁面和操作 |
| `vendor/` | 第三方程式庫與授權 |

不要直接改 `index.html`，它會被 `build.mjs` 覆蓋。

## 目前狀態與限制

- 走線、強度、網格都只用程式檢查過。範例韌體可以編譯。**還沒有實際列印、焊接、燒錄過。** 先印試片，焊一小塊測試，再做整把。
- 主控只支援 Pico。還沒有 nRF52840、軌跡球開孔。
- 不支援旋轉的按鍵。2u 以上的鍵沒有衛星軸，按邊緣會傾斜。
- 定位板底下要有支撐：用產生的底殼，或自己做平底的外殼。
- 底殼高度由接口決定：三孔航插約 24 mm，Type-C 約 15 mm，不含腳。每個底殼（分離 42 鍵的一半）用切片軟體估算要印 7 到 12 小時。

## 第三方授權

- [three.js](https://threejs.org) 0.188.0，MIT，[`vendor/three.LICENSE`](vendor/three.LICENSE)
- [earcut](https://github.com/mapbox/earcut) 3.3.0，ISC，[`vendor/earcut.LICENSE`](vendor/earcut.LICENSE)
- [Clipper](http://www.angusj.com) 6.4.2（clipper-lib），Boost，[`vendor/clipper.LICENSE`](vendor/clipper.LICENSE)
- 測試用的軸腳座標取自 [kiswitch](https://github.com/kiswitch/kiswitch) 的 Choc V2 焊盤檔
