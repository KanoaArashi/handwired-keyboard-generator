#!/bin/bash
# 用法：build-vial.sh 韌體資料包.zip 輸出資料夾
# 把產生器匯出的韌體資料包編成 Vial 韌體（UF2）。分離式會得到左右兩個檔。Linux 用。
# 需要：git make gcc-arm-none-eabi libnewlib-arm-none-eabi python3-venv unzip
set -e
Z=$(realpath "$1"); O=$(realpath -m "$2"); mkdir -p "$O"
V=${VIAL_QMK:-$HOME/ref/vial-qmk-src}; E=${QMK_VENV:-$HOME/qv}; C=dd43959ae5c08d8a28d38a1acf7b04e86b14a344   # 測過的 vial-qmk 版本
if [ ! -d "$V/.git" ]; then
  mkdir -p "$V"; git -C "$V" init -q; git -C "$V" remote add origin https://github.com/vial-kb/vial-qmk.git
  git -C "$V" fetch -q --depth 1 origin $C; git -C "$V" checkout -q FETCH_HEAD
  git -C "$V" submodule update --init --depth 1 --jobs 4 lib/chibios lib/chibios-contrib lib/pico-sdk lib/printf lib/lufa
fi
[ -d "$E" ] || { python3 -m venv "$E"; "$E/bin/pip" -q install qmk -r "$V/requirements.txt"; }
. "$E/bin/activate"; export QMK_HOME="$V" SKIP_GIT=yes; cd "$V"
# 只接受資料包該有的路徑
K=$(unzip -Z1 "$Z" | sed -n 's#^keyboards/handwired/\([a-z0-9_]*\)/keyboard.json$#\1#p'); [ -n "$K" ] || { echo "這不是韌體資料包"; exit 1; }
unzip -Z1 "$Z" | grep -vE "^keyboards/handwired/$K/(keyboard\.json|config\.h|rules\.mk|halconf\.h|mcuconf\.h|keymaps/(default|vial)/(keymap\.json|vial\.json|config\.h|rules\.mk))$" && { echo "資料包裡有不認得的檔案，停止"; exit 1; }
rm -rf "keyboards/handwired/$K" ".build/obj_handwired_${K}_vial"; unzip -DD -qo "$Z" -d .   # 不沿用上一把同名鍵盤的編譯結果
one() { make -j"$(nproc)" "handwired/$K:vial" SKIP_GIT=yes $2 > "/tmp/$K$3.log" 2>&1 || { tail -30 "/tmp/$K$3.log"; exit 1; }; cp ".build/handwired_${K}_vial.uf2" "$O/$1"; echo "完成 $O/$1"; }
if grep -q '"split"' "keyboards/handwired/$K/keyboard.json"; then
  one "左半.uf2" EXTRAFLAGS=-DINIT_EE_HANDS_LEFT l; one "右半.uf2" EXTRAFLAGS=-DINIT_EE_HANDS_RIGHT r
else one "鍵盤.uf2" "" s; fi
