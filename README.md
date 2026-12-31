# BikeRideLab

**Build a road bike, see how your body fits it, then ride it against your own garage.**

BikeRideLab is a browser app with a real-scale (1 unit = 1 mm) 3D bike and a rider who actually pedals. Change the frame, the saddle or the stem while the rider keeps pedaling, and watch the joint angles respond. Save the bikes you like, then take one out on the road and race the others.

**▶ Try it: https://ssugiya.github.io/bikeridelab/** — no install, works on phones and desktops.

![BikeRideLab](docs/bikeridelab1.png)
![BikeRideLab](docs/bikeridelab2.png)

[日本語](#日本語)

## The garage: build and fit

- **133 models / 792 sizes from 24 brands**, based on the manufacturers' geometry charts. Switching models picks the size closest to the one you had.
- **Adjust while pedaling** — saddle height and setback, stem length, spacers, handlebar width, crank length, wheel depth (or a rear disc) and clip-on aero bars.
- **See what changed** — a blue silhouette shows the previous position, and the drop and torso angle show the difference.
- **Joint angles on the body** — a fan over the knee or back shows where you are in the range.
- **Your body** — set your height, one of two body types and how far you lean. Limb lengths, torso and shoulder width can be set in the detailed settings (⋯).
- **Colors** — 21 color sets, a random generator, and a color for each part.
- **My bikes** — save up to 30 bikes, name them, reorder them and switch between them. They are stored only in your browser.
- **Share** — send the current bike as a URL. Whoever opens it can save it to their own garage. Bike names are not included.

For a frame that is not in the list, enter its geometry in the detailed settings.

### How the fit is judged

The knee and hip angles are checked over a full crank revolution, and the elbow in the current riding position.

| | Meaning |
|---|---|
| 🟢 Green | You can hold it naturally |
| 🟡 Yellow | Rideable, but hard to sustain |
| 🔴 Red | Physically unreasonable: out of reach, locked out, or at the limit of the joint |

The angles are always those of the seated position. Standing and attacking are visual only.

## The road: ride and race

Press **Go ride** and your saved bikes come past, each with its own fit and colors. You need at least one saved bike other than the one you are riding.

- **Catch on** — when a rival is passing you, attack or spin at 120 rpm or more to start a duel.
- **One rule** — ride hard to move ahead, ease off to recover behind. Sitting behind the rival costs less energy.
- **Stamina** — empty the rival's bar first and drop them to win. Run out yourself and you coast for 3 seconds.
- **Watch for attacks** — a rested rival attacks, and so does one who sees you nearly stop at the front, and their name tag turns red.
- **Fight side by side** — while you are level, attack to push back a passing rival. Against a rival's attack, the higher your cadence, the better you hold them off.
- **Keep pedaling** — below 80 rpm you slip back, and below 40 rpm the rival rides away. Press **PEDAL** to stop pedaling and coast: you roll on, slowing down little by little, and fall back as your speed drops. At the front, the rival comes past right away.
- **Lower is faster** — a low torso saves energy at the front but recovers more slowly.

A small bike computer shows speed (gauge, km/h), power (bolt, W), heart rate (heart, bpm), cadence (crank, rpm), total distance (road, km) and your total wins (crown) while you ride. Speed, power and heart rate are calculated from how you pedal: power jumps right away, speed builds a moment later and heart rate follows last. A low torso makes you a little faster, and behind a rival you keep your speed with less power. They are for show only and do not affect stamina.

Each rival has a personality, picked at random when a duel starts: an all-rounder, a follower who sits on your wheel, an escaper who keeps trying to get away, a diesel with a big tank who recovers slowly, or a sprinter with a small tank and sharp attacks. Easing off at the front does not always bring them past you. Rivals also talk during a duel, in your language, and what they say hints at when they are tired or about to attack. The lines are in `docs/rival-lines.*.md`.

Rivals get tougher as you win. Your total distance and wins are kept in your browser. Press and hold the bike computer to reset distance and wins to zero.

### Controls

| Action | On screen | Keyboard |
|---|---|---|
| Lean up / down | D-pad ▲ ▼ | W / S |
| Seated → standing → attack | D-pad left | A |
| Hand position | D-pad right | D |
| Cadence (0–220 rpm) | − / ＋ | ↓ / ↑ |
| Pedal / coast (stop in the garage) | Center button | Space |
| Open saved bike 1–9 | Card list | 1–9 |
| Undo (bike and body changes) | — | Ctrl / Cmd + Z |

The interface is available in English, Japanese, Simplified and Traditional Chinese, Korean, French, Italian, Spanish, German and Dutch.

## Data

Frame geometry comes from each manufacturer's geometry chart. The source URL is recorded per model in `frames.json`. Some dimensions used only for drawing are typical values.

Brands: Bianchi, BMC, BRIDGESTONE, Cannondale, Canyon, Cervélo, Colnago, DE ROSA, FACTOR, FOCUS, Giant, ICAN, Liv, LOOK, MERIDA, Orbea, PARDUS, Pinarello, Scott, Specialized, TIME, Trek, Winspace, XDS X-LAB.

- **Crank length** — selecting a size sets the crank length when the manufacturer lists it for the reference build (474 sizes). Otherwise, switching models goes back to the length you had before browsing, and switching sizes leaves it as it is. Saved bikes and shared links keep their own.
- **Calculated values** — `derived` records calculated dimensions and their inputs. MERIDA and XDS X-LAB fork offsets are calculated from the wheelbase. The FACTOR OSTRO VAM V1 head tube length is an estimate that assumes a 373 mm fork along the steering axis and no headset gap.
- **Model year** — a null `year` means it was not confirmed. The list includes earlier models and builds that share geometry. Specifications can vary by build and region.

## Disclaimer

- BikeRideLab gives fitting guidance only. It does not replace a professional bike fit.
- Check the geometry against the manufacturer's official specifications before buying.
- If you have pain or a physical condition, consult a medical professional.
- This project is not affiliated with any bicycle manufacturer. Brand and model names are used for identification only.

## Development

A static web app built with [Three.js](https://threejs.org/), which is loaded from a CDN. There is no build step, but the files must be served over HTTP:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Run the tests with Node.js 22 or later. There is nothing to install:

```bash
npm test
```

The code is in `src/`, and the tests are in `test/`.

| Files | Role |
|---|---|
| `app.js` | State, 3D scene and camera |
| `kinematics.js`, `defaults.js` | Bike geometry, inverse kinematics, fit evaluation, body proportions |
| `mobile-dock.js`, `action-pad.js` | Controls in the garage and on the road |
| `garage.js`, `garage-strip.js`, `garage-sort.js` | Saved bikes |
| `rivals.js`, `racer.js`, `duel.js`, `persona.js`, `pace.js` | Rivals and the rules of a duel |
| `bike-computer.js`, `head-unit.js` | The bike computer: display, and the power and heart rate behind it |
| `head-labels.js` | Names and stamina above the riders |
| `saddle.js`, `crank.js`, `wheel.js`, `fork.js`, `cockpit.js` | Shapes of the bike parts |
| `dance.js`, `sway.js` | Standing, attacking and upper-body motion |
| `share.js` | Share URLs |
| `i18n.js` | Translations |
| `frames.json` (top level) | Frame geometry |

## License

[MIT License](LICENSE)

---

## 日本語

**ロードバイクを組み、体に合うかを確かめ、自分の愛車たちと走って競うアプリです。**

ブラウザの中に、実寸の3D自転車と、実際にペダルを漕ぐ乗り手がいます。漕いだままフレームやサドル、ステムを変えると、関節の角度がその場で変わります。気に入った1台は愛車として残し、道に出て、ほかの愛車と競えます。

**▶ 使ってみる: https://ssugiya.github.io/bikeridelab/** (インストール不要。スマホでもパソコンでも動きます)

### ガレージ: 組んで、合わせる

- **24ブランド、133モデル、792サイズ**を、各メーカーの寸法表をもとに収録。モデルを替えると、直前の大きさに一番近いサイズを選びます。
- **漕ぎながら調整:** サドルの高さと前後、ステム長、スペーサー、ハンドル幅、クランク長、ホイールの深さ(後輪ディスクも可)、TTバー。
- **変化が見える:** 直前の姿が青い影で残り、落差と前傾角には差が出ます。
- **関節の角度:** 膝や背中に扇を重ね、今の角度が範囲のどこかを示します。
- **ライダー:** 身長と2種類の体型、上体の前傾を選べます。手足や胴の長さ、肩幅は詳細設定(⋯)で変えられます。
- **色:** 21種類の配色セットと「おまかせ」に加え、部品ごとにも選べます。
- **愛車:** 30台まで保存でき、名前を付けたり並べ替えたりできます。保存先はお使いのブラウザの中だけです。
- **共有:** 表示中の1台をURLで送れます。受け取った人は「保存」で自分の愛車に加えられます。付けた名前は送られません。

収録していないフレームは、詳細設定に寸法を入れて試せます。

#### 判定の見方

膝と股関節はクランク1周の中で、肘は今の乗車姿勢で判定します。

| | 意味 |
|---|---|
| 🟢 緑 | 自然に維持できる |
| 🟡 黄 | 乗れるが、続けるのは苦しい |
| 🔴 赤 | 物理的に無理がある(届かない、伸び切る、可動域の限界) |

角度は、いつも座った姿勢のものです。ダンシングとアタックの姿勢は、角度の判定に入りません。

### 道: 走って、競う

「走りに出る」を押すと、保存した愛車が、それぞれの姿勢と色で走ってきます。いま乗っている1台のほかに、1台以上の保存が必要です。

- **坂:** 平地から始まり、3〜15%の上りや下りへランダムに変わります。上りは遅く、下りは速くなります。
- **食いつく:** 抜かれている間に、アタックするか120rpm以上で回すと勝負が始まります。上りでは、ダンシングするだけでも始まります。
- **上りは立つ:** 上りでダンシングすると、60rpm以上で前へ出られます。体力の減りはアタックの半分で、後ろの相手も休みにくくなります。立って前へ出てから、アタックで引き離すのが強い手です。
- **ルールは1つ:** 速く漕ぐと前へ出て、緩めると後ろで休めます。相手の後ろでは体力の減りが少なくなります。
- **体力:** 相手の体力を先に使い切らせ、引き離せば勝ちです。自分が尽きると、3秒間は足が止まります。
- **相手のアタック:** 休んだ相手は仕掛けてきます。前で足を止めかけたときも、その隙を突かれます。名前の札が赤くなるのが合図です。
- **並んだら競り合う:** 抜かれかけても、アタックすれば押し返せます。相手のアタックには、速く回すほど持ちこたえられます。
- **足を止めない:** 80rpmを下回ると少しずつ離され、40rpmを下回ると一気に逃げられます。「PEDAL」を押すと、足を止めて惰性で進みます。だんだん遅くなり、速さが落ちた分だけ離されます。前にいるときは、相手がすぐに抜きにきます。
- **低い姿勢:** 前を走るときの消耗は減りますが、休んだときの回復は遅くなります。

走っている間は、サイクルコンピューター風の液晶に、速さ(メーター、km/h)・パワー(稲妻、W)・心拍数(ハート、bpm)・ケイデンス(クランク、rpm)・通算の距離(道、km)・斜度(三角、%)・通算の勝ち数(王冠)が出ます。速さ・パワー・心拍数は漕ぎ方から計算した演出用の数字です。パワーはすぐに、速さは少し遅れて、心拍数はもっと遅れて変わります。低く伏せると少し速くなり、相手の後ろではパワーが下がっても速さは落ちません。体力には影響しません。

相手には性格があり、勝負が始まるたびに変わります。万能型、ずっと後ろに付いてくる型、何度も逃げようとする型、体力は多いが戻りの遅い型、体力は少ないが鋭く仕掛ける型の5つです。前で緩めても、相手が前へ出てくれるとは限りません。相手は勝負の間、選んでいる言語でひとこと話します。疲れたときや仕掛けるときの合図にもなります。セリフは `docs/rival-lines.md` にあり、1行ずつ書き換えられます。

勝つほど相手は手ごわくなります。通算の勝ち数は、お使いのブラウザに残ります。サイクルコンピューターを長押しすると、距離と勝ち数を0に戻せます。

#### 操作

| 動き | 画面 | キーボード |
|---|---|---|
| 上体を起こす・倒す | 十字の ▲ ▼ | W / S |
| 座る → ダンシング → アタック | 十字の左 | A |
| 手の位置 | 十字の右 | D |
| ケイデンス(0〜220rpm) | − / ＋ | ↓ / ↑ |
| 漕ぐ・足を止める(ガレージでは止まる) | 中央のボタン | スペース |
| 愛車の1〜9台目を出す | カードの一覧 | 1〜9 |
| 元に戻す(自転車と体型の変更) | なし | Ctrl / Cmd + Z |

表示は、日本語、英語、中国語(簡体字・繁体字)、韓国語、フランス語、イタリア語、スペイン語、ドイツ語、オランダ語に対応しています。

### データについて

- 各モデルの寸法表のURLは、`frames.json` の `source` にあります。描画だけに使う寸法の一部は、一般的な値です。
- 474サイズは、選ぶと完成車のクランク長を反映します。値がないときは、モデルの切り替えなら見始める前の長さに戻し、サイズの切り替えなら今の長さのままにします。
- 計算で補った項目と元の数値は、`derived` に記録しています。MERIDAとXDS X-LABのフォークオフセットは、ホイールベースから逆算しました。FACTOR OSTRO VAM V1のヘッドチューブ長は、フォークの軸方向の長さを373mm、ヘッドセットの隙間を0mmと仮定した推定値です。

### 注意

- フィッティングの目安です。専門のフィッターによる診断の代わりにはなりません。
- 購入前に、メーカーの公式スペックで寸法を確かめてください。
- 痛みや体の不調があるときは、医療の専門家に相談してください。
- 各自転車メーカーとは関係ありません。ブランド名とモデル名は、識別のためだけに使っています。

開発の手順とファイルの役割は、上の [Development](#development) にあります。
