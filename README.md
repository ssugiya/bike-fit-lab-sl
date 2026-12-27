# bIKe Fit Lab SL

**A road bike fitting simulator with a pedaling IK mannequin.**

Enter a frame's geometry and a rider's body dimensions, and you get a real-scale (1 unit = 1 mm) 3D bike with an inverse-kinematics mannequin that actually pedals. Joint angles — knee, hip, elbow — are evaluated over a full crank revolution:

- 🔴 **Red** — physically impossible (cannot reach, beyond joint range of motion)
- 🟡 **Yellow** — rideable, but painful or impossible to sustain
- 🟢 **Green** — naturally maintainable

Most geometry tools compare frame dimensions. This one shows what happens to *your body* on that frame: pick a size that fits your height from spec-sheet geometry, or compare a candidate bike against the one you already ride.

> SL = Simulator Lab

**▶ Try it: https://ssugiya.github.io/bike-fit-lab-sl/**

![bIKe Fit Lab SL](docs/demo.gif)

## Features

- **132 models / 786 sizes** from major manufacturers (Trek, Giant, Specialized, Cannondale, Pinarello, Canyon, Scott, BMC, Colnago, Bianchi, Orbea, Cervélo, Liv, BRIDGESTONE, FOCUS, PARDUS, Winspace, TIME, ICAN, LOOK, MERIDA, XDS X-LAB, DE ROSA, FACTOR), based on official geometry charts
- Real-scale procedural 3D bike and IK mannequin (Three.js), orbit camera with axis gizmo
- Joint-fit evaluation over the full pedal stroke: max/min knee angle, min hip angle, elbow flexion, with red/yellow/green status and reasons
- Adjustable saddle height/setback, stem, spacers, handlebar, crank length, grip position (hoods / tops / drops)
- Frame geometry editable by sliders — enter spec-sheet values for models not in the database
- Shareable URL with your full setup, a garage for up to 6 saved bikes, color options for the bike, helmet and kit, 10 languages

## How to use

Just open the link above — no install.

1. Pick a frame model and size
2. Enter your height and body dimensions
3. Adjust saddle, stem, and cockpit position
4. Check the joint angles and warnings in the HUD

## Data sources

Frame geometry comes from each manufacturer's official geometry table (source URL recorded per model in `frames.json`). Some rendering dimensions use typical values. The `derived` field records calculated dimensions and their inputs. MERIDA and XDS X-LAB fork offsets are calculated from wheelbase. For the FACTOR OSTRO VAM V1, head tube length is estimated assuming a 373 mm fork length along the steering axis and no headset gap.

Selecting a size sets the crank length when the manufacturer lists it for the reference build (468 sizes). Otherwise the current setting stays in place. You can override it manually. Saved setups and shared links retain their own crank length.

Each size may include `crankLength` in mm. See the model’s `crankSource` when it differs from the geometry `source`. Specifications can vary by build and region. A null `year` means the model year was unconfirmed. The catalog includes earlier models and builds that share geometry.

## Disclaimer

- This tool provides fitting guidance only; it does not replace a professional bike fit
- Always verify geometry against the manufacturer's official specifications before purchasing
- If you have pain or physical issues, consult a medical professional
- This project is not affiliated with any bicycle manufacturer. Brand and model names are used for identification only

## Development

A static Three.js web app — no build step. Open `index.html` or serve the directory:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Run the tests (Node.js 22 or later, no dependencies to install):

```bash
npm test
```

- `app.js` — UI and 3D rendering
- `defaults.js` — default setup and height-based rider proportions
- `share.js` — share URL encoding
- `kinematics.js` — geometry math, IK, joint-fit evaluation
- `frames.json` — frame geometry database

## License

[MIT License](LICENSE)

---

## 日本語

**bIKe Fit Lab SL** は、ペダリングするIKマネキンで乗車姿勢をシミュレーションするロードバイク・フィッティングツールです。フレームジオメトリと体型を入力すると実寸3Dモデルが表示され、クランク1周の中で膝・股関節・肘の角度を評価します（赤=物理的に無理、黄=苦しくて維持できない、緑=自然に維持できる）。24ブランドの132モデル・786サイズを収録。うち468サイズは、選択時に完成車のクランク長を自動で反映します。未掲載のサイズでは現在の設定を維持します。スペック表から身長に合うサイズを選んだり、今のバイクとのフィッティング比較に使えます。

各モデルの公式表は `frames.json` の `source` から確認できます。`derived` には計算で補った項目と元の数値を記録しています。MERIDAとXDS X-LABのフォークオフセットはホイールベースから逆算しました。FACTOR OSTRO VAM V1のヘッドチューブ長はフォークの軸方向の長さを373 mm、ヘッドセットの隙間を0 mmと仮定した推定値です。

本ツールはフィッティングの目安であり、専門のフィッターによる診断の代替ではありません。購入前に必ずメーカー公式スペックで数値を確認してください。各メーカーとは無関係です。
