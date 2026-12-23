# ロードバイク 3Dジオメトリ＆フィッティングシミュレーター 設計書

本ドキュメントは、ロードバイクのジオメトリ表の数値およびライダーの体型データ（身長・股下・腕の長さ等）を入力し、**実寸比率の3Dモデル**と**簡易マネキン（IK連動）**をブラウザ上でリアルタイムに可視化・操作するWebアプリケーションの実装仕様書である。

---

## 1. プロジェクト概要・コンセプト

* **目的:** フレーム購入前やパーツ変更前に、実寸3Dモデル上でポジションの妥当性やシルエット（ディープリム化、スペーサー厚、ステム長など）を確認できるツール。
* **ターゲット:** ロードバイク愛好家、機材オタク、購入サイズで迷っているユーザー。
* **開発方針:**
  * 外部の3Dモデルファイル（`.glb` / `.fbx`）は使用せず、**すべてプログラムによるプロシージャル生成（円柱・直方体・トーラス等のプリミティブ組み合わせ）**で完結させる。
  * インストール不要のWebアプリ（HTML/CSS/JS または React + Three.js）として実装する。
  * まずは「単一ファイルで動作するプロトタイプ」から構築し、段階的に機能拡張（比較ゴースト表示、ジオメトリ表コピペパーサー等）を行う。

---

## 2. 推奨技術スタック

* **言語:** TypeScript または JavaScript (ES Modules)
* **3D描画:** Three.js（`OrbitControls` による回転・ズーム・パン操作）
* **UI:** HTML/CSS（または React + Tailwind CSS）
* **座標系と単位:**
  * **右手座標系**（X: 前方+, Y: 上方+, Z: 右方向+）
  * **単位:** `1 unit = 1 mm`（実寸そのまま扱う。カメラの `near`/`far` は適切に設定する 例: `near=10, far=20000`）
  * **原点 `(0, 0, 0)`:** BB（ボトムブラケット）中心

---

## 3. データ構造（内部正規化スキーマ）

メーカーごとに異なるジオメトリ表の表記ゆれ（Pinarelloのイタリア式、Trekのcm表記、Specializedの独自項目など）を吸収するため、3Dエンジン側は以下の**正規化データ（すべて `mm` および `deg`）**のみを受け取る。

### 3.1 フレームジオメトリ (`FrameGeometry`)
```typescript
interface FrameGeometry {
  name: string;             // 表示名・プリセット名
  stack: number;            // スタック (mm)
  reach: number;            // リーチ (mm)
  headTubeAngle: number;    // ヘッド角 (deg)
  headTubeLength: number;   // ヘッドチューブ長 (mm)
  seatTubeAngle: number;    // シート角 (deg)
  seatTubeLength: number;   // シートチューブ長 C-T (mm)
  bbDrop: number;           // BBドロップ (mm) ※BB中心からハブ軸までの下がり量
  chainstayLength: number;  // チェーンステー長 (mm)
  forkOffset: number;       // フォークオフセット / レイク (mm)
}
```

### 3.2 ポジション・パーツ設定 (`BikeSetup`)
```typescript
interface BikeSetup {
  wheelOuterRadius: number; // タイヤ外径の半径 (mm) 例: 700x28C ≈ 342mm
  rimOuterRadius: number;   // リム外径の半径 (mm) 例: 700C標準 = 311mm
  rimHeight: number;        // リムハイト (mm) 可変範囲: 20〜80mm
  crankLength: number;      // クランク長 (mm) 例: 170mm
  saddleHeight: number;     // サドル高: BB中心〜サドル座面トップ (mm)
  saddleSetback: number;    // サドル前後位置: シートチューブ延長線からのオフセット (mm, 後ろ+)
  spacerHeight: number;     // コラムスペーサー厚 (mm) 可変範囲: 0〜50mm
  stemLength: number;       // ステム長 (mm) 可変範囲: 60〜140mm
  stemAngle: number;        // ステム角 (deg) 例: -6° 〜 -17°
  handleReach: number;      // ドロップハンドルリーチ (mm) 例: 80mm
  handleDrop: number;       // ドロップハンドルドロップ (mm) 例: 125mm
  handleWidth: number;      // ハンドル幅 (mm) 例: 400mm
  qFactor: number;          // ペダル間幅/Qファクター (mm) 例: 150mm
}
```

### 3.3 ライダー体型設定 (`RiderBody`)
```typescript
interface RiderBody {
  height: number;           // 身長 (mm) 可変範囲: 1500〜1950mm
  inseam: number;           // 股下 (mm) 初期値目安: height * 0.455
  armLength: number;        // 腕長: 肩〜手首 (mm) 初期値目安: height * 0.34
  torsoLength: number;      // 胴長: 股関節〜肩 (mm) 初期値目安: height * 0.30
  torsoAngle: number;       // 上半身の前傾角 (deg, 水平基準) 例: 35°〜55°
  shoulderWidth: number;    // 肩幅 (mm) 例: 400mm
  crankAngle: number;       // クランク回転角 (deg) 可変範囲: 0〜360° (0°=前方水平)
}
```

---

## 4. 座標計算（フレーム・パーツ生成アルゴリズム）

BB中心を `BB = (0, 0, 0)` とし、主にXY平面（側面図）で各節点の座標を算出する。

1. **ヘッドチューブ上端 (`HT_top`)**
   * `HT_top = (reach, stack)`
2. **ヘッドチューブ下端 (`HT_bottom`)**
   * 単位ベクトル（下向き）: `dirHT = (cos(headTubeAngle), -sin(headTubeAngle))`
   * `HT_bottom = HT_top + dirHT * headTubeLength`
   * ※ 角度はラジアン変換して計算すること。
3. **シートチューブ上端 (`ST_top`)**
   * 単位ベクトル（上向き）: `dirST = (-cos(seatTubeAngle), sin(seatTubeAngle))`
   * `ST_top = BB + dirST * seatTubeLength`
4. **リアハブ (`RearHub`)**
   * `y = bbDrop`
   * `x = -sqrt(chainstayLength^2 - bbDrop^2)`
   * `RearHub = (x, y)`
5. **フロントハブ (`FrontHub`)**
   * ヘッドチューブ軸（フォークステアラー延長線）上で、Y座標が `bbDrop` になる点から、ヘッドチューブ軸に垂直・前方へ `forkOffset` だけオフセットした点。
   * あるいは `HT_bottom` からヘッドチューブ角度で `y = bbDrop` まで下ろした交点を `P_axis` とし、垂直ベクトル `(sin(headTubeAngle), cos(headTubeAngle))` 方向に `forkOffset` を加算して求める。
6. **サドル座面トップ (`Saddle`)**
   * `BB` からシートチューブ延長線上に `saddleHeight` だけ進んだ点から、X軸負方向（後方）に `saddleSetback` を加算する。
7. **ステム先端・ブラケット (`StemTip`, `Hood`)**
   * `HT_top` からヘッドチューブ上向きベクトル（`-dirHT`）に沿って `spacerHeight` 進んだ点を `StemBase` とする。
   * `StemBase` からステム角度（地面基準: `90 - headTubeAngle + stemAngle`）と `stemLength` で進んだ点を `StemTip` とする。
   * `StemTip` から前方へ `handleReach`、上方へ僅かにオフセットした位置を `Hood`（ブラケット握り位置）とする。

### 4.1 3Dメッシュ生成ルール
* **フレームチューブ:** 2点間を結ぶ円柱（`CylinderGeometry`）を配置し、Quaternion または `lookAt` で向きを合わせる。
* **ホイール（リムハイト可変）:**
  * タイヤ: `TorusGeometry`（外径一定）
  * リム: `ExtrudeGeometry` または太めのリング状ジオメトリで、`rimOuterRadius` から内側へ `rimHeight` 分だけ厚みを持たせて描画する。
* **地面:** `y = bbDrop - wheelOuterRadius` の位置にグリッド（`GridHelper`）を配置し、タイヤが接地している視覚的リアリティを出す。

---

## 5. ライダー簡易3Dモデル（立方体＋2D/3D IK）

皮膚の変形（スキニング）は行わず、**関節ごとに独立した直方体（`BoxGeometry`）やカプセル（`CapsuleGeometry`）を2点間に配置する**方式とする。

### 5.1 2リンク逆運動学（余弦定理ソルバー）
始点 `A`、終点 `B`、リンク長 `L1`（上側）、`L2`（下側）から、中間関節 `C`（膝または肘）の座標を求める共通関数を実装する。

* `d = distance(A, B)`
* **到達不能判定（リーチオーバー / 脚の伸び切り）:**
  * `d >= L1 + L2` の場合、関節は一直線に伸びた状態とし、UI上に警告（該当パーツを赤色表示）を出す。
* **通常時（三角形が成立する場合）:**
  * `cos(alpha) = (L1^2 + d^2 - L2^2) / (2 * L1 * d)`
  * 膝の場合は**前方（X+）**に曲がる解、肘の場合は**後方・下方（X-, Y-）**に曲がる解を選択する。

### 5.2 各部位の割り当て
* **脚（左右対称、Z軸方向に `± qFactor / 2` オフセット）:**
  * 股関節（始点）: `Saddle`
  * ペダル（終点）: `BB` を中心に `crankLength`, `crankAngle` で回転（左右で位相差180°）
  * 分割比率: 太もも `L1 = inseam * 0.53`、スネ `L2 = inseam * 0.47`
* **胴体・頭:**
  * 股関節から `torsoAngle`（水平基準）の方向へ `torsoLength` 進んだ点を肩関節（`Shoulder`）とする。
  * 頭（ヘルメット風楕円）は肩から前方・上方へオフセット配置。
* **腕（左右対称、Z軸方向に `± handleWidth / 2` 付近へ接続）:**
  * 肩関節（始点）: `Shoulder`
  * ブラケット（終点）: `Hood`
  * 分割比率: 上腕 `L1 = armLength * 0.48`、前腕 `L2 = armLength * 0.52`

---

## 6. UI/UX 仕様

### 6.1 画面レイアウト
* **左側（約70%）:** 3Dビューポート
  * マウス操作: 左ドラッグ（回転）、ホイール（ズーム）、右ドラッグ（パン）
  * カメラプリセットボタン: `[真横]` `[斜め]` `[正面]` `[真上]`
* **右側（約30%）:** コントロールパネル（タブ切り替え式）
  1. **ライダー体型:** 身長（動かすと股下・腕・胴長が標準比率で連動）、股下、腕長、胴長、上半身前傾角、クランク角（＋自動回転チェックボックス）
  2. **フレーム:** プリセット選択（Pinarello / Trek / Specialized等のサンプル）、スタック、リーチ、ヘッド角、シート角、BBドロップ、チェーンステー長、フォークオフセット
  3. **ポジション・パーツ:** サドル高、サドル前後、スペーサー厚、ステム長、ステム角、リムハイト（20〜80mm）

### 6.2 リアルタイム計測・警告表示（HUD）
3D画面の隅に、以下の実測計算値をリアルタイム表示する。
* **サドル〜ハンドル落差 (mm):** `Saddle.y - StemTip.y`
* **サドル先端〜ブラケット距離 (mm)**
* **膝角度 (deg):** 現在のクランク角度における角度。下死点付近で `140°〜150°` を緑、それ以外を黄/赤で表示。
* **肘角度 (deg):** `15°〜35°` の余裕があれば緑、伸び切り（`10°`未満または到達不能）なら赤で警告し、3Dモデルの腕パーツを赤くハイライトする。

---

## 7. 拡張ロードマップ（Phase 2以降）

1. **ジオメトリ表コピペ一括パーサー:**
   * メーカーサイトの表テキストを貼り付けると、正規表現とエイリアス辞書（`CF`→`seatTubeLength`、`Frame reach`→`reach` 等）および単位自動判別（`100`未満ならcm→mm変換）で一括読み込みする機能。
2. **比較ゴースト表示:**
   * 現在のバイクを半透明のグレーで固定表示し、新しいフレームを重ねて差分を確認できる機能。
3. **URL共有:**
   * 全パラメータをURLクエリパラメータ（またはBase64ハッシュ）にエンコードし、URLを貼るだけで同じセッティングを他人に共有できる機能。