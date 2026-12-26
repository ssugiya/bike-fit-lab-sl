# bIKe Fit Lab SL

**IKマネキンで乗車姿勢をシミュレーションする、ロードバイク・フィッティングツール**

フレームのジオメトリとライダーの体型を入力すると、実寸（1 unit = 1 mm）の3DモデルとIKマネキンが表示されます。マネキンは実際にペダリングし、クランク1周の中で膝・股関節・肘の角度がどう変わるかを評価します。

- 🔴 **赤** — 物理的に無理な角度（届かない、関節の可動域を超える）
- 🟡 **黄** — 乗れるが苦しくて維持できない角度
- 🟢 **緑** — 自然に維持できる角度

ジオメトリの寸法比較だけでなく、「そのフレームに乗ったとき、自分の体がどうなるか」を確認できるのが特徴です。スペック表のジオメトリを入れて身長に合うフレームサイズを選んだり、今乗っているバイクとのフィッティング比較に使えます。

> SL = Simulator Lab

## 使い方

ブラウザで開くだけで使えます（インストール不要）。

1. フレームモデルとサイズを選ぶ（有名メーカー42モデル・289サイズを収録）
2. 身長などの体型を入力する
3. サドル高・セットバック、ステム長・スペーサーなどのポジションを調整する
4. HUDの関節角度と警告を確認する

ジオメトリの数値はスライダーで直接編集もできるので、収録されていないモデルはスペック表の値を入れてください。設定はURLで共有できます。

## 収録データについて

フレームジオメトリは各メーカーの公式ジオメトリ表に基づきます（出典URLは `frames.json` の各モデルに記載）。公式表に無い項目は推測で埋めず、必要に応じて一般的な値で補っています。

## 免責事項

- 本ツールはフィッティングの目安を提供するもので、専門のフィッターによる診断の代替ではありません
- ジオメトリの数値は購入前に必ずメーカー公式スペックで確認してください
- 身体の痛みや不調がある場合は、医療機関や専門家に相談してください
- 本プロジェクトは各自転車メーカーとは無関係です。ブランド名・モデル名は識別のために使用しています

## 開発

Three.js製の静的Webアプリです。ビルド不要で、`index.html` を開くか、任意の静的サーバーで配信してください。

```bash
python3 -m http.server 8000
# http://localhost:8000 を開く
```

- `app.js` — UIと3D描画
- `kinematics.js` — ジオメトリ計算、IK、関節判定
- `frames.json` — フレームジオメトリDB

## ライセンス

[MIT License](LICENSE)

---

## English summary

**bIKe Fit Lab SL** is a road bike fitting simulator with an IK mannequin. Enter frame geometry and rider body dimensions to see a real-scale 3D bike and a pedaling mannequin. Joint angles (knee, hip, elbow) are evaluated over a full crank revolution: red means physically impossible, yellow means painful to sustain, green means naturally maintainable. Includes geometry data for 42 models / 289 sizes from major manufacturers' official geometry charts.

This tool provides fitting guidance only and does not replace a professional bike fit. Always verify geometry against the manufacturer's official specifications before purchasing. This project is not affiliated with any bicycle manufacturer.
