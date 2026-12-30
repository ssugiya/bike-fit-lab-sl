// 自分で選んだ言語だけを残す。選んでいない人には、開くたびに端末の言語で表示する
const LANG_STORAGE_KEY = 'bikeFitLang_v2';
// 以前は、選んでいなくても初期値の en を保存していた。en 以外なら自分で選んだものとみなせる
const OLD_LANG_STORAGE_KEY = 'bikeFitLang_v1';

const DICT = {
  ja: {
    subtitle: '実寸ジオメトリ & IKシミュレーター',
    shareUrl: 'URL共有',
    hudTitle: 'リアルタイム計測',
    hudDrop: 'サドル〜ハンドル落差',
    hudReach: 'サドル先端〜ブラケット距離',
    hudKneeMax: '最大膝角度 (1周)',
    hudKneeMin: '最小膝角度 (上死点)',
    hudHipMin: '最小股関節角度',
    hudKnee: '現在膝角度 (参考)',
    hudElbow: '肘の余裕 (曲げ角)',
    hudWarning: '⚠️ リーチオーバー / 関節の伸び切りを検出',
    save: '保存',
    crankNote: 'このサイズの標準クランク長は情報なし',
    tabFrame: 'フレーム',
    tabParts: 'パーツ',
    tabColor: 'カラー',
    bikeColors: 'バイク',
    riderColors: 'ライダー',
    headingPosture: '姿勢',
    headingLimbs: '手足・胴の長さ',
    headingGeometry: 'ジオメトリ',
    labels: {
      body: '体型',
      height: '身長',
      inseam: '股下 (Inseam)',
      thighLength: '大腿長 (股関節〜膝)',
      shinLength: '下腿長 (膝〜足首)',
      armLength: '腕長 (肩〜握り)',
      upperArmLength: '上腕長 (肩〜肘)',
      forearmLength: '前腕長+手 (肘〜握り)',
      torsoLength: '胴長 (股関節〜肩)',
      shoulderWidth: '肩幅',
      frameModel: 'フレームモデル',
      frameSize: 'フレームサイズ',
      frameColor: 'フレーム',
      frameColor2: 'フレーム（2色目）',
      frameColorMode: 'カラーパターン',
      logoColor: 'ロゴ',
      barTapeColor: 'バーテープ',
      tireColor: 'タイヤ（側面）',
      helmetColor: 'ヘルメット',
      jerseyColor: 'ジャージ',
      shortsColor: 'パンツ',
      sockColor: 'ソックス',
      shoeColor: 'シューズ',
      stack: 'スタック (Stack)',
      reach: 'リーチ (Reach)',
      headTubeAngle: 'ヘッド角',
      headTubeLength: 'ヘッドチューブ長',
      seatTubeAngle: 'シート角',
      bbDrop: 'BBドロップ',
      chainstayLength: 'チェーンステー長',
      forkOffset: 'フォークオフセット',
      seatstayJoinPct: 'シートステイ接合位置',
      seatTubeLength: 'シートチューブ長',
      topTubeFrontDrop: 'トップチューブ前側の下げ幅',
      topTubeRearDrop: 'トップチューブ後ろ側の下げ幅',
      rimDiameter: 'リム径 (700C = 622)',
      tireWidth: 'タイヤ幅',
      autoRotate: 'ペダリング自動回転',
      torsoAngle: '上半身の前傾角',
      torsoAuto: '前傾角をハンドル位置に合わせる',
      crankAngle: 'クランク回転角',
      saddleHeight: 'サドル高 (BB〜座面)',
      noseSetback: 'サドル先端の後退量 (BBから)',
      saddleLength: 'サドル長',
      hipHeight: '股関節の高さ (座面から)',
      hipSetback: '座る位置 (サドル中央から後ろ)',
      spacerHeight: 'コラムスペーサー厚',
      stemLength: 'ステム長',
      stemAngle: 'ステム角',
      handleWidth: 'ハンドル幅',
      handleReach: 'ハンドルのリーチ',
      handleDrop: 'ハンドルのドロップ',
      handleAngle: 'ハンドル角（送り/しゃくり）',
      barType: 'ハンドルの形',
      barRise: 'フラットバーの高さ',
      barSweep: 'フラットバーの手前への曲がり',
      gripMode: 'グリップ位置',
      crankLength: 'クランク長',
      rimHeight: 'リムハイト',
    },
  },
  en: {
    subtitle: 'Geometry & IK Fit Simulator',
    shareUrl: 'Share URL',
    hudTitle: 'Live Measurements',
    hudDrop: 'Saddle–Bar Drop',
    hudReach: 'Saddle Nose–Hood Reach',
    hudKneeMax: 'Max Knee Angle',
    hudKneeMin: 'Min Knee Angle (TDC)',
    crankWarning: 'The cranks may be too long.',
    hudHipMin: 'Min Hip Angle',
    hudKnee: 'Current Knee Angle',
    hudElbow: 'Elbow Flexion',
    hudWarning: '⚠️ Overreach / full extension detected',
    save: 'Save',
    crankNote: 'No standard crank length data for this size',
    tabFrame: 'Frame',
    tabParts: 'Parts',
    tabColor: 'Colors',
    bikeColors: 'Bike',
    riderColors: 'Rider',
    headingPosture: 'Posture',
    headingLimbs: 'Limb Lengths',
    headingGeometry: 'Geometry',
    labels: {
      body: 'Body Type',
      height: 'Height',
      inseam: 'Inseam',
      thighLength: 'Thigh Length',
      shinLength: 'Shin Length',
      armLength: 'Arm Length',
      upperArmLength: 'Upper Arm Length',
      forearmLength: 'Forearm + Hand',
      torsoLength: 'Torso Length',
      shoulderWidth: 'Shoulder Width',
      frameModel: 'Frame Model',
      frameSize: 'Frame Size',
      frameColor: 'Frame',
      frameColor2: 'Frame (2nd color)',
      frameColorMode: 'Color Pattern',
      logoColor: 'Logo',
      barTapeColor: 'Bar tape',
      tireColor: 'Tire sidewall',
      helmetColor: 'Helmet',
      jerseyColor: 'Jersey',
      shortsColor: 'Shorts',
      sockColor: 'Socks',
      shoeColor: 'Shoes',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Head Tube Angle',
      headTubeLength: 'Head Tube Length',
      seatTubeAngle: 'Seat Tube Angle',
      bbDrop: 'BB Drop',
      chainstayLength: 'Chainstay Length',
      forkOffset: 'Fork Offset',
      seatstayJoinPct: 'Seatstay Junction',
      seatTubeLength: 'Seat Tube Length',
      topTubeFrontDrop: 'Top Tube Drop, Front',
      topTubeRearDrop: 'Top Tube Drop, Rear',
      rimDiameter: 'Rim Diameter (700C = 622)',
      tireWidth: 'Tire Width',
      autoRotate: 'Auto Pedaling',
      torsoAngle: 'Torso Angle',
      torsoAuto: 'Match torso angle to handlebar',
      crankAngle: 'Crank Angle',
      saddleHeight: 'Saddle Height',
      noseSetback: 'Saddle Nose Setback (from BB)',
      saddleLength: 'Saddle Length',
      hipHeight: 'Hip Joint Height (above saddle)',
      hipSetback: 'Sitting Position (behind saddle center)',
      spacerHeight: 'Spacer Height',
      stemLength: 'Stem Length',
      stemAngle: 'Stem Angle',
      handleWidth: 'Handlebar Width',
      handleReach: 'Handlebar Reach',
      handleDrop: 'Handlebar Drop',
      handleAngle: 'Handlebar Angle',
      barType: 'Handlebar Type',
      barRise: 'Flat Bar Rise',
      barSweep: 'Flat Bar Backsweep',
      gripMode: 'Grip Position',
      crankLength: 'Crank Length',
      rimHeight: 'Rim Depth',
    },
  },
  fr: {
    subtitle: 'Simulateur Géométrie & IK',
    shareUrl: 'Partager',
    hudTitle: 'Mesures en direct',
    hudDrop: 'Drop selle–cintre',
    hudReach: 'Bec de selle–cocottes',
    hudKneeMax: 'Angle genou max',
    hudKneeMin: 'Angle genou min (PMH)',
    crankWarning: 'Les manivelles sont peut-être trop longues.',
    hudHipMin: 'Angle hanche min',
    hudKnee: 'Angle genou actuel',
    hudElbow: 'Flexion du coude',
    hudWarning: '⚠️ Extension excessive détectée',
    save: 'Sauv.',
    crankNote: 'Longueur de manivelle standard inconnue pour cette taille',
    tabFrame: 'Cadre',
    tabParts: 'Pièces',
    tabColor: 'Couleurs',
    bikeColors: 'Vélo',
    riderColors: 'Cycliste',
    headingPosture: 'Position',
    headingLimbs: 'Membres',
    headingGeometry: 'Géométrie',
    labels: {
      body: 'Morphologie',
      height: 'Taille',
      inseam: 'Entrejambe',
      thighLength: 'Longueur cuisse',
      shinLength: 'Longueur tibia',
      armLength: 'Longueur bras',
      upperArmLength: 'Bras supérieur',
      forearmLength: 'Avant-bras + main',
      torsoLength: 'Longueur buste',
      shoulderWidth: 'Largeur épaules',
      frameModel: 'Modèle de cadre',
      frameSize: 'Taille du cadre',
      frameColor: 'Cadre',
      frameColor2: 'Cadre (2e couleur)',
      frameColorMode: 'Motif de couleur',
      logoColor: 'Logo',
      barTapeColor: 'Guidoline',
      tireColor: 'Flanc de pneu',
      helmetColor: 'Casque',
      jerseyColor: 'Maillot',
      shortsColor: 'Cuissard',
      sockColor: 'Chaussettes',
      shoeColor: 'Chaussures',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Angle direction',
      headTubeLength: 'Longueur douille',
      seatTubeAngle: 'Angle tube de selle',
      bbDrop: 'Drop boîtier',
      chainstayLength: 'Bases',
      forkOffset: 'Déport fourche',
      seatstayJoinPct: 'Jonction haubans',
      seatTubeLength: 'Longueur tube de selle',
      topTubeFrontDrop: 'Abaissement tube sup. avant',
      topTubeRearDrop: 'Abaissement tube sup. arrière',
      rimDiameter: 'Diamètre de jante (700C = 622)',
      tireWidth: 'Largeur de pneu',
      autoRotate: 'Pédalage auto',
      torsoAngle: 'Angle du buste',
      torsoAuto: 'Adapter le buste au cintre',
      crankAngle: 'Angle manivelle',
      saddleHeight: 'Hauteur de selle',
      noseSetback: 'Recul du bec de selle (depuis BB)',
      saddleLength: 'Longueur de selle',
      hipHeight: 'Hauteur de hanche (sur la selle)',
      hipSetback: 'Position assise (derrière le centre de la selle)',
      spacerHeight: 'Entretoises',
      stemLength: 'Longueur potence',
      stemAngle: 'Angle potence',
      handleWidth: 'Largeur cintre',
      handleReach: 'Reach du cintre',
      handleDrop: 'Drop du cintre',
      handleAngle: 'Inclinaison cintre',
      barType: 'Type de cintre',
      barRise: 'Hauteur cintre plat',
      barSweep: 'Recul cintre plat',
      gripMode: 'Position des mains',
      crankLength: 'Longueur manivelle',
      rimHeight: 'Hauteur jante',
    },
  },
  it: {
    subtitle: 'Simulatore Geometria & IK',
    shareUrl: 'Condividi',
    hudTitle: 'Misure in tempo reale',
    hudDrop: 'Dislivello sella–manubrio',
    hudReach: 'Punta sella–comandi',
    hudKneeMax: 'Angolo ginocchio max',
    hudKneeMin: 'Angolo ginocchio min',
    crankWarning: 'Le pedivelle potrebbero essere troppo lunghe.',
    hudHipMin: 'Angolo anca min',
    hudKnee: 'Angolo ginocchio attuale',
    hudElbow: 'Flessione gomito',
    hudWarning: '⚠️ Estensione eccessiva rilevata',
    save: 'Salva',
    crankNote: 'Lunghezza pedivella standard non disponibile per questa taglia',
    tabFrame: 'Telaio',
    tabParts: 'Parti',
    tabColor: 'Colori',
    bikeColors: 'Bici',
    riderColors: 'Ciclista',
    headingPosture: 'Posizione',
    headingLimbs: 'Arti',
    headingGeometry: 'Geometria',
    labels: {
      body: 'Corporatura',
      height: 'Altezza',
      inseam: 'Cavallo',
      thighLength: 'Lunghezza coscia',
      shinLength: 'Lunghezza tibia',
      armLength: 'Lunghezza braccio',
      upperArmLength: 'Braccio superiore',
      forearmLength: 'Avambraccio + mano',
      torsoLength: 'Lunghezza busto',
      shoulderWidth: 'Larghezza spalle',
      frameModel: 'Modello telaio',
      frameSize: 'Taglia telaio',
      frameColor: 'Telaio',
      frameColor2: 'Telaio (2° colore)',
      frameColorMode: 'Schema colore',
      logoColor: 'Logo',
      barTapeColor: 'Nastro manubrio',
      tireColor: 'Fianco gomma',
      helmetColor: 'Casco',
      jerseyColor: 'Maglia',
      shortsColor: 'Pantaloncini',
      sockColor: 'Calze',
      shoeColor: 'Scarpe',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Angolo sterzo',
      headTubeLength: 'Lunghezza tubo sterzo',
      seatTubeAngle: 'Angolo tubo sella',
      bbDrop: 'BB Drop',
      chainstayLength: 'Carro posteriore',
      forkOffset: 'Rake forcella',
      seatstayJoinPct: 'Giunzione foderi',
      seatTubeLength: 'Lunghezza tubo sella',
      topTubeFrontDrop: 'Abbass. tubo orizz. ant.',
      topTubeRearDrop: 'Abbass. tubo orizz. post.',
      rimDiameter: 'Diametro cerchio (700C = 622)',
      tireWidth: 'Larghezza copertone',
      autoRotate: 'Pedalata auto',
      torsoAngle: 'Angolo busto',
      torsoAuto: 'Adatta il busto al manubrio',
      crankAngle: 'Angolo pedivella',
      saddleHeight: 'Altezza sella',
      noseSetback: 'Arretramento punta sella (dal BB)',
      saddleLength: 'Lunghezza sella',
      hipHeight: 'Altezza anca (sopra la sella)',
      hipSetback: 'Posizione seduta (dietro il centro sella)',
      spacerHeight: 'Spessori',
      stemLength: 'Lunghezza attacco',
      stemAngle: 'Angolo attacco',
      handleWidth: 'Larghezza manubrio',
      handleReach: 'Reach manubrio',
      handleDrop: 'Drop manubrio',
      handleAngle: 'Angolo manubrio',
      barType: 'Tipo di manubrio',
      barRise: 'Rialzo manubrio piatto',
      barSweep: 'Arretramento manubrio piatto',
      gripMode: 'Posizione mani',
      crankLength: 'Lunghezza pedivella',
      rimHeight: 'Altezza cerchio',
    },
  },
  es: {
    subtitle: 'Simulador Geometría e IK',
    shareUrl: 'Compartir',
    hudTitle: 'Medidas en vivo',
    hudDrop: 'Caída sillín–manillar',
    hudReach: 'Punta sillín–manetas',
    hudKneeMax: 'Ángulo rodilla máx',
    hudKneeMin: 'Ángulo rodilla mín',
    crankWarning: 'Las bielas podrían ser demasiado largas.',
    hudHipMin: 'Ángulo cadera mín',
    hudKnee: 'Ángulo rodilla actual',
    hudElbow: 'Flexión de codo',
    hudWarning: '⚠️ Extensión excesiva detectada',
    save: 'Guardar',
    crankNote: 'Sin datos de la biela estándar para esta talla',
    tabFrame: 'Cuadro',
    tabParts: 'Partes',
    tabColor: 'Colores',
    bikeColors: 'Bicicleta',
    riderColors: 'Ciclista',
    headingPosture: 'Postura',
    headingLimbs: 'Medidas',
    headingGeometry: 'Geometría',
    labels: {
      body: 'Complexión',
      height: 'Altura',
      inseam: 'Entrepierna',
      thighLength: 'Longitud muslo',
      shinLength: 'Longitud tibia',
      armLength: 'Longitud brazo',
      upperArmLength: 'Brazo superior',
      forearmLength: 'Antebrazo + mano',
      torsoLength: 'Longitud torso',
      shoulderWidth: 'Ancho hombros',
      frameModel: 'Modelo de cuadro',
      frameSize: 'Talla del cuadro',
      frameColor: 'Cuadro',
      frameColor2: 'Cuadro (2.º color)',
      frameColorMode: 'Patrón de color',
      logoColor: 'Logo',
      barTapeColor: 'Cinta de manillar',
      tireColor: 'Flanco cubierta',
      helmetColor: 'Casco',
      jerseyColor: 'Maillot',
      shortsColor: 'Culotte',
      sockColor: 'Calcetines',
      shoeColor: 'Zapatillas',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Ángulo dirección',
      headTubeLength: 'Longitud pipa',
      seatTubeAngle: 'Ángulo tubo sillín',
      bbDrop: 'Caída pedalier',
      chainstayLength: 'Vainas',
      forkOffset: 'Avance horquilla',
      seatstayJoinPct: 'Unión tirantes',
      seatTubeLength: 'Longitud tubo sillín',
      topTubeFrontDrop: 'Bajada tubo sup. delantera',
      topTubeRearDrop: 'Bajada tubo sup. trasera',
      rimDiameter: 'Diámetro de llanta (700C = 622)',
      tireWidth: 'Ancho de cubierta',
      autoRotate: 'Pedaleo auto',
      torsoAngle: 'Ángulo del torso',
      torsoAuto: 'Ajustar el torso al manillar',
      crankAngle: 'Ángulo biela',
      saddleHeight: 'Altura de sillín',
      noseSetback: 'Retroceso punta del sillín (desde BB)',
      saddleLength: 'Longitud del sillín',
      hipHeight: 'Altura de cadera (sobre el sillín)',
      hipSetback: 'Posición sentada (detrás del centro del sillín)',
      spacerHeight: 'Espaciadores',
      stemLength: 'Longitud potencia',
      stemAngle: 'Ángulo potencia',
      handleWidth: 'Ancho manillar',
      handleReach: 'Reach del manillar',
      handleDrop: 'Drop del manillar',
      handleAngle: 'Ángulo manillar',
      barType: 'Tipo de manillar',
      barRise: 'Elevación manillar plano',
      barSweep: 'Retroceso manillar plano',
      gripMode: 'Posición de manos',
      crankLength: 'Longitud biela',
      rimHeight: 'Perfil de llanta',
    },
  },
  de: {
    subtitle: 'Geometrie- & IK-Simulator',
    shareUrl: 'Teilen',
    hudTitle: 'Live-Messwerte',
    hudDrop: 'Sattel–Lenker Überhöhung',
    hudReach: 'Sattelspitze–STI Abstand',
    hudKneeMax: 'Max. Kniewinkel',
    hudKneeMin: 'Min. Kniewinkel (OT)',
    crankWarning: 'Die Kurbeln könnten zu lang sein.',
    hudHipMin: 'Min. Hüftwinkel',
    hudKnee: 'Aktueller Kniewinkel',
    hudElbow: 'Ellenbogenbeugung',
    hudWarning: '⚠️ Überstreckung erkannt',
    save: 'Speich.',
    crankNote: 'Keine Angabe zur Standard-Kurbellänge für diese Größe',
    tabFrame: 'Rahmen',
    tabParts: 'Teile',
    tabColor: 'Farben',
    bikeColors: 'Rad',
    riderColors: 'Fahrer',
    headingPosture: 'Haltung',
    headingLimbs: 'Körpermaße',
    headingGeometry: 'Geometrie',
    labels: {
      body: 'Körpertyp',
      height: 'Körpergröße',
      inseam: 'Innenbeinlänge',
      thighLength: 'Oberschenkel',
      shinLength: 'Unterschenkel',
      armLength: 'Armlänge',
      upperArmLength: 'Oberarm',
      forearmLength: 'Unterarm + Hand',
      torsoLength: 'Oberkörper',
      shoulderWidth: 'Schulterbreite',
      frameModel: 'Rahmenmodell',
      frameSize: 'Rahmengröße',
      frameColor: 'Rahmen',
      frameColor2: 'Rahmen (2. Farbe)',
      frameColorMode: 'Farbmuster',
      logoColor: 'Logo',
      barTapeColor: 'Lenkerband',
      tireColor: 'Reifenflanke',
      helmetColor: 'Helm',
      jerseyColor: 'Trikot',
      shortsColor: 'Radhose',
      sockColor: 'Socken',
      shoeColor: 'Schuhe',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Steuerrohrwinkel',
      headTubeLength: 'Steuerrohrlänge',
      seatTubeAngle: 'Sitzrohrwinkel',
      bbDrop: 'Tretlagerabsenkung',
      chainstayLength: 'Kettenstrebe',
      forkOffset: 'Gabelvorlauf',
      seatstayJoinPct: 'Sitzstreben-Ansatz',
      seatTubeLength: 'Sitzrohrlänge',
      topTubeFrontDrop: 'Oberrohr-Absenkung vorne',
      topTubeRearDrop: 'Oberrohr-Absenkung hinten',
      rimDiameter: 'Felgendurchmesser (700C = 622)',
      tireWidth: 'Reifenbreite',
      autoRotate: 'Auto-Pedalieren',
      torsoAngle: 'Oberkörperwinkel',
      torsoAuto: 'Oberkörper an Lenker anpassen',
      crankAngle: 'Kurbelwinkel',
      saddleHeight: 'Sattelhöhe',
      noseSetback: 'Sattelspitze hinter Tretlager',
      saddleLength: 'Sattellänge',
      hipHeight: 'Hüftgelenkhöhe (über Sattel)',
      hipSetback: 'Sitzposition (hinter Sattelmitte)',
      spacerHeight: 'Spacer-Höhe',
      stemLength: 'Vorbaulänge',
      stemAngle: 'Vorbauwinkel',
      handleWidth: 'Lenkerbreite',
      handleReach: 'Lenker-Reach',
      handleDrop: 'Lenker-Drop',
      handleAngle: 'Lenkerneigung',
      barType: 'Lenkertyp',
      barRise: 'Flatbar-Rise',
      barSweep: 'Flatbar-Backsweep',
      gripMode: 'Griffposition',
      crankLength: 'Kurbellänge',
      rimHeight: 'Felgenhöhe',
    },
  },
  nl: {
    subtitle: 'Geometrie- & IK-simulator',
    shareUrl: 'Delen',
    hudTitle: 'Live metingen',
    hudDrop: 'Zadel–stuur drop',
    hudReach: 'Zadelpunt–shifter bereik',
    hudKneeMax: 'Max. kniehoek',
    hudKneeMin: 'Min. kniehoek (BDP)',
    crankWarning: 'De cranks zijn mogelijk te lang.',
    hudHipMin: 'Min. heuphoek',
    hudKnee: 'Huidige kniehoek',
    hudElbow: 'Elleboogbuiging',
    hudWarning: '⚠️ Overstrekking gedetecteerd',
    save: 'Opsl.',
    crankNote: 'Geen gegevens over standaard cranklengte voor deze maat',
    tabFrame: 'Frame',
    tabParts: 'Delen',
    tabColor: 'Kleuren',
    bikeColors: 'Fiets',
    riderColors: 'Renner',
    headingPosture: 'Houding',
    headingLimbs: 'Ledematen',
    headingGeometry: 'Geometrie',
    labels: {
      body: 'Lichaamstype',
      height: 'Lengte',
      inseam: 'Binnenbeenlengte',
      thighLength: 'Dijbeenlengte',
      shinLength: 'Scheenbeenlengte',
      armLength: 'Armlengte',
      upperArmLength: 'Bovenarm',
      forearmLength: 'Onderarm + hand',
      torsoLength: 'Romplengte',
      shoulderWidth: 'Schouderbreedte',
      frameModel: 'Framemodel',
      frameSize: 'Framemaat',
      frameColor: 'Frame',
      frameColor2: 'Frame (2e kleur)',
      frameColorMode: 'Kleurpatroon',
      logoColor: 'Logo',
      barTapeColor: 'Stuurlint',
      tireColor: 'Bandwang',
      helmetColor: 'Helm',
      jerseyColor: 'Shirt',
      shortsColor: 'Broek',
      sockColor: 'Sokken',
      shoeColor: 'Schoenen',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Balhoofdhoek',
      headTubeLength: 'Balhoofdbuis',
      seatTubeAngle: 'Zitbuishoek',
      bbDrop: 'BB Drop',
      chainstayLength: 'Achtervork',
      forkOffset: 'Vorksprong',
      seatstayJoinPct: 'Staande achtervork',
      seatTubeLength: 'Zitbuislengte',
      topTubeFrontDrop: 'Verlaging bovenbuis voor',
      topTubeRearDrop: 'Verlaging bovenbuis achter',
      rimDiameter: 'Velgdiameter (700C = 622)',
      tireWidth: 'Bandbreedte',
      autoRotate: 'Auto-trappen',
      torsoAngle: 'Romphoek',
      torsoAuto: 'Romp aanpassen aan stuur',
      crankAngle: 'Crankhoek',
      saddleHeight: 'Zadelhoogte',
      noseSetback: 'Zadelpunt achter trapas',
      saddleLength: 'Zadellengte',
      hipHeight: 'Heuphoogte (boven zadel)',
      hipSetback: 'Zitpositie (achter zadelmidden)',
      spacerHeight: 'Spacerhoogte',
      stemLength: 'Stuurpenlengte',
      stemAngle: 'Stuurpenhoek',
      handleWidth: 'Stuurbreedte',
      handleReach: 'Stuur-reach',
      handleDrop: 'Stuur-drop',
      handleAngle: 'Stuurhoek',
      barType: 'Type stuur',
      barRise: 'Hoogte recht stuur',
      barSweep: 'Terugbuiging recht stuur',
      gripMode: 'Handpositie',
      crankLength: 'Cranklengte',
      rimHeight: 'Velghoogte',
    },
  },
  'zh-CN': {
    subtitle: '几何与逆运动学拟合模拟器',
    shareUrl: '分享链接',
    hudTitle: '实时测量',
    hudDrop: '坐垫-车把落差',
    hudReach: '坐垫鼻端-手变距离',
    hudKneeMax: '最大膝角',
    hudKneeMin: '最小膝角 (上止点)',
    crankWarning: '曲柄可能过长。',
    hudHipMin: '最小髋角',
    hudKnee: '当前膝角',
    hudElbow: '肘部弯曲角',
    hudWarning: '⚠️ 检测到过度伸展',
    save: '保存',
    crankNote: '该尺寸无标准曲柄长度数据',
    tabFrame: '车架',
    tabParts: '配件',
    tabColor: '颜色',
    bikeColors: '自行车',
    riderColors: '骑手',
    headingPosture: '姿势',
    headingLimbs: '四肢长度',
    headingGeometry: '几何参数',
    labels: {
      body: '体型',
      height: '身高',
      inseam: '跨高 (Inseam)',
      thighLength: '大腿长',
      shinLength: '小腿长',
      armLength: '臂长',
      upperArmLength: '上臂长',
      forearmLength: '前臂 + 手',
      torsoLength: '躯干长',
      shoulderWidth: '肩宽',
      frameModel: '车架型号',
      frameSize: '车架尺码',
      frameColor: '车架',
      frameColor2: '车架（第二色）',
      frameColorMode: '配色方案',
      logoColor: 'Logo',
      barTapeColor: '把带',
      tireColor: '轮胎侧壁',
      helmetColor: '头盔',
      jerseyColor: '骑行服',
      shortsColor: '骑行裤',
      sockColor: '袜子',
      shoeColor: '锁鞋',
      stack: 'Stack (堆高)',
      reach: 'Reach (前伸)',
      headTubeAngle: '头管角度',
      headTubeLength: '头管长度',
      seatTubeAngle: '立管角度',
      bbDrop: '五通下沉量',
      chainstayLength: '后下叉长',
      forkOffset: '前叉偏移量',
      seatstayJoinPct: '后上叉连接位置',
      seatTubeLength: '立管长',
      topTubeFrontDrop: '上管前端下移',
      topTubeRearDrop: '上管后端下移',
      rimDiameter: '轮圈直径 (700C = 622)',
      tireWidth: '轮胎宽度',
      autoRotate: '自动踩踏',
      torsoAngle: '躯干角度',
      torsoAuto: '躯干角度随车把调整',
      crankAngle: '曲柄角度',
      saddleHeight: '坐垫高度',
      noseSetback: '坐垫鼻端后移量（距中轴）',
      saddleLength: '坐垫长度',
      hipHeight: '髋关节高度（距坐垫面）',
      hipSetback: '乘坐位置（坐垫中心后方）',
      spacerHeight: '垫圈高度',
      stemLength: '把立长度',
      stemAngle: '把立角度',
      handleWidth: '车把宽度',
      handleReach: '车把前伸量',
      handleDrop: '车把落差',
      handleAngle: '车把角度',
      barType: '车把类型',
      barRise: '平把上翘高度',
      barSweep: '平把后掠角',
      gripMode: '握把位置',
      crankLength: '曲柄长度',
      rimHeight: '轮框高度',
    },
  },
  'zh-TW': {
    subtitle: '幾何與逆運動學擬合模擬器',
    shareUrl: '分享連結',
    hudTitle: '即時量測',
    hudDrop: '坐墊-把手落差',
    hudReach: '坐墊鼻端-變把距離',
    hudKneeMax: '最大膝角',
    hudKneeMin: '最小膝角 (上死點)',
    crankWarning: '曲柄可能過長。',
    hudHipMin: '最小髖角',
    hudKnee: '目前膝角',
    hudElbow: '手肘彎曲角',
    hudWarning: '⚠️ 偵測到過度伸展',
    save: '儲存',
    crankNote: '此尺寸無標準曲柄長度資料',
    tabFrame: '車架',
    tabParts: '零件',
    tabColor: '顏色',
    bikeColors: '自行車',
    riderColors: '騎士',
    headingPosture: '姿勢',
    headingLimbs: '四肢長度',
    headingGeometry: '幾何參數',
    labels: {
      body: '體型',
      height: '身高',
      inseam: '跨高 (Inseam)',
      thighLength: '大腿長',
      shinLength: '小腿長',
      armLength: '臂長',
      upperArmLength: '上臂長',
      forearmLength: '前臂 + 手',
      torsoLength: '軀幹長',
      shoulderWidth: '肩寬',
      frameModel: '車架型號',
      frameSize: '車架尺寸',
      frameColor: '車架',
      frameColor2: '車架（第二色）',
      frameColorMode: '配色方案',
      logoColor: 'Logo',
      barTapeColor: '把帶',
      tireColor: '輪胎側壁',
      helmetColor: '安全帽',
      jerseyColor: '車衣',
      shortsColor: '車褲',
      sockColor: '襪子',
      shoeColor: '卡鞋',
      stack: 'Stack (堆高)',
      reach: 'Reach (前伸)',
      headTubeAngle: '頭管角度',
      headTubeLength: '頭管長度',
      seatTubeAngle: '立管角度',
      bbDrop: '五通下沉量',
      chainstayLength: '後下叉長',
      forkOffset: '前叉偏移量',
      seatstayJoinPct: '後上叉接合位置',
      seatTubeLength: '立管長',
      topTubeFrontDrop: '上管前端下移',
      topTubeRearDrop: '上管後端下移',
      rimDiameter: '輪圈直徑 (700C = 622)',
      tireWidth: '輪胎寬度',
      autoRotate: '自動踩踏',
      torsoAngle: '軀幹角度',
      torsoAuto: '軀幹角度隨車把調整',
      crankAngle: '曲柄角度',
      saddleHeight: '坐墊高度',
      noseSetback: '坐墊鼻端後移量（距中軸）',
      saddleLength: '坐墊長度',
      hipHeight: '髖關節高度（距坐墊面）',
      hipSetback: '乘坐位置（坐墊中心後方）',
      spacerHeight: '墊圈高度',
      stemLength: '龍頭長度',
      stemAngle: '龍頭角度',
      handleWidth: '把手寬度',
      handleReach: '把手前伸量',
      handleDrop: '把手落差',
      handleAngle: '把手角度',
      barType: '把手類型',
      barRise: '平把上翹高度',
      barSweep: '平把後掠角',
      gripMode: '握把位置',
      crankLength: '曲柄長度',
      rimHeight: '框高',
    },
  },
  ko: {
    subtitle: '지오메트리 & IK 피팅 시뮬레이터',
    shareUrl: 'URL 공유',
    hudTitle: '실시간 측정',
    hudDrop: '안장-핸들 낙차',
    hudReach: '안장 코-후드 거리',
    hudKneeMax: '최대 무릎 각도',
    hudKneeMin: '최소 무릎 각도 (상사점)',
    crankWarning: '크랭크가 너무 길 수 있습니다.',
    hudHipMin: '최소 고관절 각도',
    hudKnee: '현재 무릎 각도',
    hudElbow: '팔꿈치 굽힘',
    hudWarning: '⚠️ 과신전 / 도달 초과 감지',
    save: '저장',
    crankNote: '이 사이즈의 표준 크랭크 길이 정보 없음',
    tabFrame: '프레임',
    tabParts: '파츠',
    tabColor: '색상',
    bikeColors: '자전거',
    riderColors: '라이더',
    headingPosture: '자세',
    headingLimbs: '신체 치수',
    headingGeometry: '지오메트리',
    labels: {
      body: '체형',
      height: '신장',
      inseam: '인심 (Inseam)',
      thighLength: '허벅지 길이',
      shinLength: '종아리 길이',
      armLength: '팔 길이',
      upperArmLength: '상완 길이',
      forearmLength: '전완 + 손',
      torsoLength: '상체 길이',
      shoulderWidth: '어깨너비',
      frameModel: '프레임 모델',
      frameSize: '프레임 사이즈',
      frameColor: '프레임',
      frameColor2: '프레임 (두 번째 색)',
      frameColorMode: '색상 패턴',
      logoColor: '로고',
      barTapeColor: '바테이프',
      tireColor: '타이어 옆면',
      helmetColor: '헬멧',
      jerseyColor: '저지',
      shortsColor: '팬츠',
      sockColor: '양말',
      shoeColor: '슈즈',
      stack: '스택 (Stack)',
      reach: '리치 (Reach)',
      headTubeAngle: '헤드 튜브 각도',
      headTubeLength: '헤드 튜브 길이',
      seatTubeAngle: '시트 튜브 각도',
      bbDrop: 'BB 드롭',
      chainstayLength: '체인스테이 길이',
      forkOffset: '포크 오프셋',
      seatstayJoinPct: '시트스테이 접합 위치',
      seatTubeLength: '시트 튜브 길이',
      topTubeFrontDrop: '탑튜브 앞쪽 내림',
      topTubeRearDrop: '탑튜브 뒤쪽 내림',
      rimDiameter: '림 지름 (700C = 622)',
      tireWidth: '타이어 폭',
      autoRotate: '자동 페달링',
      torsoAngle: '상체 각도',
      torsoAuto: '상체 각도를 핸들바에 맞춤',
      crankAngle: '크랭크 각도',
      saddleHeight: '안장 높이',
      noseSetback: '안장 코 후퇴량 (BB 기준)',
      saddleLength: '안장 길이',
      hipHeight: '고관절 높이 (안장면 기준)',
      hipSetback: '앉는 위치 (안장 중심 뒤쪽)',
      spacerHeight: '스페이서 높이',
      stemLength: '스템 길이',
      stemAngle: '스템 각도',
      handleWidth: '핸들바 너비',
      handleReach: '핸들바 리치',
      handleDrop: '핸들바 드롭',
      handleAngle: '핸들바 각도',
      barType: '핸들바 종류',
      barRise: '플랫바 라이즈',
      barSweep: '플랫바 백스윕',
      gripMode: '그립 위치',
      crankLength: '크랭크 길이',
      rimHeight: '림 높이',
    },
  },
};

// 狭い画面の操作部で使う短い言葉
export const DOCK_TEXT = {
  ja: { sound: '音', resetConfirm: 'サイコンをリセットしますか？\n走行距離と勝った数が0に戻ります。', aero: 'TTバー', with: 'あり', without: 'なし', newBike: '新しい1台', toGarage: 'ガレージへ', toRoad: '走りに出る', raiseSaddle: 'サドルを上げるとよい：膝が曲がりすぎ', lowerSaddle: 'サドルを下げるとよい：膝が伸びすぎ', attack: 'アタック', stance: '姿勢', seated: '座る', standing: 'ダンシング', cadence: 'ケイデンス', slower: '遅く', faster: '速く', storeFailed: '保存できませんでした。閉じると消えます', holdToSort: '長押しで並べ替え', dragToSort: 'ドラッグで並べ替え', asShoulders: '肩幅と同じくらい', widerThanShoulders: '肩幅より {n} mm 広い', narrowerThanShoulders: '肩幅より {n} mm 狭い', handleWidth: '幅', narrower: '狭く', wider: '広く', sizeHint: 'サイズ{size}ならクランク{n}mm', rider: 'ライダー', lean: '前傾', hands: '手の位置', hoods: 'ブラケット', flat: '上ハンドル', drops: '下ハンドル', leanDown: '倒す', leanUp: '起こす', leanAuto: 'ハンドルに合った自然な角度', saveNew: '新しく保存', savedToGarage: '愛車に保存しました', rename: '名前を変える', renamePrompt: '名前（空にするとモデル名に戻ります）', copyUrl: '共有URLをコピー', togglePanel: '計測パネルを縮める・広げる', cameraAngle: 'カメラの角度', rim18: 'クラシック', disc: '後輪ディスク', discFront: '前輪 {n} mm', overwrite: '上書き', overwriteConfirm: '「{name}」を今の内容で上書きしますか？', pickCard: '入れ替えるカードを選ぶ', cancel: 'やめる', stay: 'ステイ', stayNote: 'シートステイの接合位置', bike: 'バイク', wheel: 'ホイール', post: 'ポスト', shallower: '浅く', deeper: '深く', rim25: 'ロープロファイル', rim35: 'ミドル', rim50: 'ディープ', rim65: '超ディープ', rim80: '極限ディープ', racy: 'レース寄り', relaxed: 'ゆったり', garage: '愛車', save: '保存', saved: '保存済み', garageFull: '{n}台まで', unsaved: '未保存', garageEmpty: '「保存」で今の1台を残せます', remove: '削除', removeConfirm: '「{name}」を愛車から削除しますか？', colorHint: '丸を押すと1か所ずつ変更', anyColor: '自由に選ぶ', color: '色', shuffle: 'おまかせ', play: '漕ぐ', coast: '足を止めて惰性で進む', stop: '止める', model: 'モデル', size: 'サイズ', share: '共有', copied: 'コピー済', details: '詳細設定', close: '閉じる', viewSide: '真横から見る', viewClose: 'アップで見る', previous: '前へ', next: '次へ', chooseBrand: 'ブランドを選ぶ', custom: 'カスタム', drop: '落差', torso: '前傾', saddle: 'サドル', saddleHeight: '高さ', lower: '低く', higher: '高く', kneeGood: '膝の伸びは自然', kneeLow: '低い：膝が曲がりすぎ', kneeHigh: '高い：膝が伸びすぎ', bar: 'ハンドル', stemLength: 'ステム長', spacerHeight: 'スペーサー', closer: '近く', farther: '遠く', elbowStraight: '遠い：肘が伸びすぎ', elbowBent: '近い：肘が曲がりすぎ', pedal: 'クランク', shorter: '短く', longer: '長く', bendGood: '膝の曲がりは自然', bendDeep: '膝の曲がりが深い', saddleLow: 'サドルが低く、膝の曲がりが深い', setback: '前後', backward: '後ろへ', forward: '前へ', kneeBehind: '膝はペダル軸の{n} mm後ろ', kneeAhead: '膝はペダル軸の{n} mm前', kneeOver: '膝はペダル軸の真上' },
  en: { sound: 'Sound', resetConfirm: 'Reset the bike computer?\nYour distance and wins go back to 0.', aero: 'Aero bars', with: 'Fitted', without: 'None', newBike: 'New bike', toGarage: 'Go to garage', toRoad: 'Go ride', raiseSaddle: 'Raise the saddle: knee stays bent', lowerSaddle: 'Lower the saddle: knee overextends', attack: 'Attack', stance: 'Style', seated: 'Seated', standing: 'Standing', cadence: 'Cadence', slower: 'Slower', faster: 'Faster', storeFailed: 'Couldn’t save. Lost when you close', holdToSort: 'Hold a card to reorder', dragToSort: 'Drag cards to reorder', asShoulders: 'About shoulder width', widerThanShoulders: '{n} mm wider than shoulders', narrowerThanShoulders: '{n} mm narrower than shoulders', handleWidth: 'Width', narrower: 'Narrower', wider: 'Wider', sizeHint: 'Size {size} has a {n} mm crank', rider: 'Rider', lean: 'Lean', hands: 'Hands', hoods: 'Hoods', flat: 'Tops', drops: 'Drops', leanDown: 'Lower', leanUp: 'Upright', leanAuto: 'Natural for this handlebar', saveNew: 'Save new', savedToGarage: 'Saved to My bikes', rename: 'Rename', renamePrompt: 'Name (leave empty to use the model name)', copyUrl: 'Copy share URL', togglePanel: 'Collapse or expand the panel', cameraAngle: 'Camera angle', rim18: 'Classic box rim', disc: 'Rear disc', discFront: 'Front {n} mm', overwrite: 'Replace', overwriteConfirm: 'Replace "{name}" with the current bike?', pickCard: 'Choose a card to replace', cancel: 'Cancel', stay: 'Stays', stayNote: 'Seatstay height', bike: 'Bike', wheel: 'Wheels', post: 'Seatpost', shallower: 'Shallower', deeper: 'Deeper', rim25: 'Low profile', rim35: 'Mid depth', rim50: 'Deep', rim65: 'Extra deep', rim80: 'Ultra deep', racy: 'Racy', relaxed: 'Relaxed', garage: 'My bikes', save: 'Save', saved: 'Saved', garageFull: 'Max {n}', unsaved: 'Not saved', garageEmpty: 'Tap “Save” to keep this bike', remove: 'Remove', removeConfirm: 'Remove "{name}" from My bikes?', colorHint: 'Tap a dot to change one part', anyColor: 'Pick any color', color: 'Colors', shuffle: 'Surprise me', play: 'Pedal', coast: 'Stop pedaling and coast', stop: 'Stop', model: 'Model', size: 'Size', share: 'Share', copied: 'Copied', details: 'Details', close: 'Close', viewSide: 'Side view', viewClose: 'Close-up', previous: 'Previous', next: 'Next', chooseBrand: 'Choose brand', custom: 'Custom', drop: 'Drop', torso: 'Torso', saddle: 'Saddle', saddleHeight: 'Height', lower: 'Lower', higher: 'Higher', kneeGood: 'Knee extension looks natural', kneeLow: 'Too low: knee stays bent', kneeHigh: 'Too high: knee overextends', bar: 'Bars', stemLength: 'Stem', spacerHeight: 'Spacers', closer: 'Closer', farther: 'Farther', elbowStraight: 'Too far: elbows too straight', elbowBent: 'Too close: elbows too bent', pedal: 'Crank', shorter: 'Shorter', longer: 'Longer', bendGood: 'Knee bend looks natural', bendDeep: 'Knee bends deeply', saddleLow: 'The saddle may be too low.', setback: 'Fore-aft', backward: 'Back', forward: 'Forward', kneeBehind: 'Knee {n} mm behind pedal axle', kneeAhead: 'Knee {n} mm ahead of pedal axle', kneeOver: 'Knee right over pedal axle' },
  fr: { sound: 'Son', resetConfirm: 'Réinitialiser le compteur ?\nLa distance et les victoires reviennent à 0.', aero: 'Prolongateurs', with: 'Avec', without: 'Sans', newBike: 'Nouveau vélo', toGarage: 'Au garage', toRoad: 'En route', raiseSaddle: 'Montez la selle : genou trop plié', lowerSaddle: 'Baissez la selle : genou trop tendu', attack: 'Attaque', stance: 'Style', seated: 'Assis', standing: 'Danseuse', cadence: 'Cadence', slower: 'Ralentir', faster: 'Accélérer', storeFailed: 'Échec. Sera perdu à la fermeture', holdToSort: 'Appui long pour réorganiser', dragToSort: 'Glissez pour réorganiser', asShoulders: 'Largeur des épaules', widerThanShoulders: '{n} mm de plus que les épaules', narrowerThanShoulders: '{n} mm de moins que les épaules', handleWidth: 'Largeur', narrower: 'Étroit', wider: 'Large', sizeHint: 'Taille {size} : manivelle {n} mm', rider: 'Cycliste', lean: 'Buste', hands: 'Mains', hoods: 'Cocottes', flat: 'Haut du cintre', drops: 'Bas du cintre', leanDown: 'Pencher', leanUp: 'Redresser', leanAuto: 'Angle naturel pour ce cintre', saveNew: 'Nouveau', savedToGarage: 'Enregistré dans Mes vélos', rename: 'Renommer', renamePrompt: 'Nom (laissez vide pour afficher le modèle)', copyUrl: 'Copier l’URL de partage', togglePanel: 'Réduire ou agrandir le panneau', cameraAngle: 'Angle de la caméra', rim18: 'Classique', disc: 'Lenticulaire', discFront: 'Avant {n} mm', overwrite: 'Remplacer', overwriteConfirm: 'Remplacer « {name} » par le vélo actuel ?', pickCard: 'Choisissez la carte à remplacer', cancel: 'Annuler', stay: 'Haubans', stayNote: 'Hauteur des haubans', bike: 'Vélo', wheel: 'Roues', post: 'Tige', shallower: 'Bas', deeper: 'Haut', rim25: 'Profil bas', rim35: 'Profil moyen', rim50: 'Profil haut', rim65: 'Très haut', rim80: 'Extrême', racy: 'Sportif', relaxed: 'Détendu', garage: 'Mes vélos', save: 'Garder', saved: 'Gardé', garageFull: 'Max. {n}', unsaved: 'Non enregistré', garageEmpty: 'Touchez « Garder » pour ce vélo', remove: 'Supprimer', removeConfirm: 'Supprimer « {name} » de Mes vélos ?', colorHint: 'Touchez un rond pour changer une partie', anyColor: 'Choisir une couleur', color: 'Couleurs', shuffle: 'Au hasard', play: 'Pédaler', coast: 'Arrêter de pédaler, rouler en roue libre', stop: 'Arrêter', model: 'Modèle', size: 'Taille', share: 'Partager', copied: 'Copié', details: 'Détails', close: 'Fermer', viewSide: 'Vue de côté', viewClose: 'Gros plan', previous: 'Précédent', next: 'Suivant', chooseBrand: 'Choisir la marque', custom: 'Personnalisé', drop: 'Dénivelé', torso: 'Buste', saddle: 'Selle', saddleHeight: 'Hauteur', lower: 'Baisser', higher: 'Monter', kneeGood: 'Extension du genou naturelle', kneeLow: 'Trop basse : genou trop plié', kneeHigh: 'Trop haute : genou trop tendu', bar: 'Cintre', stemLength: 'Potence', spacerHeight: 'Entretoises', closer: 'Près', farther: 'Loin', elbowStraight: 'Trop loin : coudes trop tendus', elbowBent: 'Trop près : coudes trop pliés', pedal: 'Manivelle', shorter: 'Court', longer: 'Long', bendGood: 'Flexion naturelle', bendDeep: 'Genou très plié', saddleLow: 'La selle est peut-être trop basse.', setback: 'Recul', backward: 'Reculer', forward: 'Avancer', kneeBehind: 'Genou {n} mm derrière l’axe', kneeAhead: 'Genou {n} mm devant l’axe', kneeOver: 'Genou à l’aplomb de l’axe' },
  it: { sound: 'Audio', resetConfirm: 'Azzerare il ciclocomputer?\nDistanza e vittorie tornano a 0.', aero: 'Appendici', with: 'Con', without: 'Senza', newBike: 'Nuova bici', toGarage: 'In garage', toRoad: 'In strada', raiseSaddle: 'Alza la sella: ginocchio troppo piegato', lowerSaddle: 'Abbassa la sella: ginocchio troppo teso', attack: 'Scatto', stance: 'Stile', seated: 'Seduto', standing: 'In piedi', cadence: 'Cadenza', slower: 'Rallenta', faster: 'Accelera', storeFailed: 'Non salvato. Si perde alla chiusura', holdToSort: 'Tieni premuto per riordinare', dragToSort: 'Trascina per riordinare', asShoulders: 'Come le spalle', widerThanShoulders: '{n} mm più largo delle spalle', narrowerThanShoulders: '{n} mm più stretto delle spalle', handleWidth: 'Larghezza', narrower: 'Stretto', wider: 'Largo', sizeHint: 'Taglia {size}: pedivella {n} mm', rider: 'Ciclista', lean: 'Busto', hands: 'Mani', hoods: 'Leve', flat: 'Presa alta', drops: 'Presa bassa', leanDown: 'Abbassa', leanUp: 'Alza', leanAuto: 'Angolo naturale per il manubrio', saveNew: 'Nuova', savedToGarage: 'Salvata in Le mie bici', rename: 'Rinomina', renamePrompt: 'Nome (lascia vuoto per usare il modello)', copyUrl: 'Copia l’URL di condivisione', togglePanel: 'Riduci o espandi il pannello', cameraAngle: 'Angolo della camera', rim18: 'Classico', disc: 'Lenticolare', discFront: 'Anteriore {n} mm', overwrite: 'Sostituisci', overwriteConfirm: 'Sostituire "{name}" con la bici attuale?', pickCard: 'Scegli la scheda da sostituire', cancel: 'Annulla', stay: 'Foderi', stayNote: 'Altezza foderi alti', bike: 'Bici', wheel: 'Ruote', post: 'Reggisella', shallower: 'Basso', deeper: 'Alto', rim25: 'Profilo basso', rim35: 'Profilo medio', rim50: 'Profilo alto', rim65: 'Molto alto', rim80: 'Estremo', racy: 'Sportiva', relaxed: 'Rilassata', garage: 'Le mie bici', save: 'Salva', saved: 'Salvata', garageFull: 'Max {n}', unsaved: 'Non salvata', garageEmpty: 'Tocca «Salva» per tenere la bici', remove: 'Elimina', removeConfirm: 'Eliminare "{name}" da Le mie bici?', colorHint: 'Tocca un cerchio per cambiare una parte', anyColor: 'Scegli un colore', color: 'Colori', shuffle: 'A caso', play: 'Pedala', coast: 'Smetti di pedalare e vai a ruota libera', stop: 'Ferma', model: 'Modello', size: 'Taglia', share: 'Condividi', copied: 'Copiato', details: 'Dettagli', close: 'Chiudi', viewSide: 'Vista laterale', viewClose: 'Primo piano', previous: 'Precedente', next: 'Successivo', chooseBrand: 'Scegli il marchio', custom: 'Personalizzata', drop: 'Dislivello', torso: 'Busto', saddle: 'Sella', saddleHeight: 'Altezza', lower: 'Abbassa', higher: 'Alza', kneeGood: 'Estensione naturale', kneeLow: 'Bassa: ginocchio troppo piegato', kneeHigh: 'Alta: ginocchio troppo teso', bar: 'Manubrio', stemLength: 'Attacco', spacerHeight: 'Spessori', closer: 'Vicino', farther: 'Lontano', elbowStraight: 'Lontano: gomiti troppo tesi', elbowBent: 'Vicino: gomiti troppo piegati', pedal: 'Pedivella', shorter: 'Corta', longer: 'Lunga', bendGood: 'Flessione naturale', bendDeep: 'Ginocchio molto piegato', saddleLow: 'La sella potrebbe essere troppo bassa.', setback: 'Arretramento', backward: 'Indietro', forward: 'Avanti', kneeBehind: 'Ginocchio {n} mm dietro il perno', kneeAhead: 'Ginocchio {n} mm davanti al perno', kneeOver: 'Ginocchio sopra il perno' },
  es: { sound: 'Sonido', resetConfirm: '¿Reiniciar el ciclocomputador?\nLa distancia y las victorias vuelven a 0.', aero: 'Acoples', with: 'Con', without: 'Sin', newBike: 'Nueva bici', toGarage: 'Al garaje', toRoad: 'A rodar', raiseSaddle: 'Sube el sillín: rodilla muy flexionada', lowerSaddle: 'Baja el sillín: rodilla muy estirada', attack: 'Ataque', stance: 'Estilo', seated: 'Sentado', standing: 'De pie', cadence: 'Cadencia', slower: 'Lento', faster: 'Rápido', storeFailed: 'No se guardó. Se perderá al cerrar', holdToSort: 'Mantén pulsado para ordenar', dragToSort: 'Arrastra para ordenar', asShoulders: 'Como los hombros', widerThanShoulders: '{n} mm más que los hombros', narrowerThanShoulders: '{n} mm menos que los hombros', handleWidth: 'Ancho', narrower: 'Estrecho', wider: 'Ancho', sizeHint: 'Talla {size}: biela {n} mm', rider: 'Ciclista', lean: 'Torso', hands: 'Manos', hoods: 'Manetas', flat: 'Parte alta', drops: 'Parte baja', leanDown: 'Bajar', leanUp: 'Subir', leanAuto: 'Ángulo natural para el manillar', saveNew: 'Nueva', savedToGarage: 'Guardada en Mis bicis', rename: 'Cambiar nombre', renamePrompt: 'Nombre (déjalo vacío para usar el modelo)', copyUrl: 'Copiar la URL para compartir', togglePanel: 'Contraer o ampliar el panel', cameraAngle: 'Ángulo de la cámara', rim18: 'Clásico', disc: 'Lenticular', discFront: 'Delantera {n} mm', overwrite: 'Reemplazar', overwriteConfirm: '¿Reemplazar "{name}" por la bici actual?', pickCard: 'Elige la tarjeta a reemplazar', cancel: 'Cancelar', stay: 'Tirantes', stayNote: 'Altura de los tirantes', bike: 'Bici', wheel: 'Ruedas', post: 'Tija', shallower: 'Bajo', deeper: 'Alto', rim25: 'Perfil bajo', rim35: 'Perfil medio', rim50: 'Perfil alto', rim65: 'Muy alto', rim80: 'Extremo', racy: 'Deportiva', relaxed: 'Relajada', garage: 'Mis bicis', save: 'Guardar', saved: 'Guardada', garageFull: 'Máx. {n}', unsaved: 'Sin guardar', garageEmpty: 'Toca «Guardar» para esta bici', remove: 'Eliminar', removeConfirm: '¿Eliminar "{name}" de Mis bicis?', colorHint: 'Toca un círculo para cambiar una parte', anyColor: 'Elegir un color', color: 'Colores', shuffle: 'Al azar', play: 'Pedalear', coast: 'Dejar de pedalear y rodar por inercia', stop: 'Detener', model: 'Modelo', size: 'Talla', share: 'Compartir', copied: 'Copiado', details: 'Detalles', close: 'Cerrar', viewSide: 'Vista lateral', viewClose: 'Ver de cerca', previous: 'Anterior', next: 'Siguiente', chooseBrand: 'Elegir marca', custom: 'Personalizada', drop: 'Desnivel', torso: 'Torso', saddle: 'Sillín', saddleHeight: 'Altura', lower: 'Bajar', higher: 'Subir', kneeGood: 'Extensión natural', kneeLow: 'Bajo: rodilla muy flexionada', kneeHigh: 'Alto: rodilla muy estirada', bar: 'Manillar', stemLength: 'Potencia', spacerHeight: 'Espaciadores', closer: 'Cerca', farther: 'Lejos', elbowStraight: 'Lejos: codos muy estirados', elbowBent: 'Cerca: codos muy flexionados', pedal: 'Biela', shorter: 'Corta', longer: 'Larga', bendGood: 'Flexión natural', bendDeep: 'Rodilla muy flexionada', saddleLow: 'El sillín podría estar demasiado bajo.', setback: 'Retroceso', backward: 'Atrás', forward: 'Adelante', kneeBehind: 'Rodilla {n} mm detrás del eje', kneeAhead: 'Rodilla {n} mm delante del eje', kneeOver: 'Rodilla sobre el eje' },
  de: { sound: 'Ton', resetConfirm: 'Radcomputer zurücksetzen?\nStrecke und Siege werden auf 0 gesetzt.', aero: 'Aerolenker', with: 'Mit', without: 'Ohne', newBike: 'Neues Rad', toGarage: 'Zur Garage', toRoad: 'Losfahren', raiseSaddle: 'Sattel höher: Knie zu gebeugt', lowerSaddle: 'Sattel tiefer: Knie zu gestreckt', attack: 'Attacke', stance: 'Stil', seated: 'Sitzen', standing: 'Wiegetritt', cadence: 'Kadenz', slower: 'Langsamer', faster: 'Schneller', storeFailed: 'Nicht gesichert. Nur bis zum Schließen da', holdToSort: 'Zum Sortieren gedrückt halten', dragToSort: 'Zum Sortieren ziehen', asShoulders: 'Etwa schulterbreit', widerThanShoulders: '{n} mm breiter als die Schultern', narrowerThanShoulders: '{n} mm schmaler als die Schultern', handleWidth: 'Breite', narrower: 'Schmaler', wider: 'Breiter', sizeHint: 'Größe {size}: Kurbel {n} mm', rider: 'Fahrer', lean: 'Neigung', hands: 'Hände', hoods: 'Bremsgriffe', flat: 'Oberlenker', drops: 'Unterlenker', leanDown: 'Tiefer', leanUp: 'Aufrecht', leanAuto: 'Passt natürlich zum Lenker', saveNew: 'Neu', savedToGarage: 'In „Meine Räder“ gesichert', rename: 'Umbenennen', renamePrompt: 'Name (leer lassen für den Modellnamen)', copyUrl: 'Link zum Teilen kopieren', togglePanel: 'Bereich ein- oder ausklappen', cameraAngle: 'Kamerawinkel', rim18: 'Klassisch', disc: 'Scheibe hinten', discFront: 'Vorne {n} mm', overwrite: 'Ersetzen', overwriteConfirm: '„{name}“ durch das aktuelle Rad ersetzen?', pickCard: 'Karte zum Ersetzen wählen', cancel: 'Abbrechen', stay: 'Streben', stayNote: 'Höhe der Sitzstreben', bike: 'Rad', wheel: 'Laufräder', post: 'Stütze', shallower: 'Flacher', deeper: 'Tiefer', rim25: 'Flach', rim35: 'Mittelhoch', rim50: 'Hochprofil', rim65: 'Sehr hoch', rim80: 'Extrem hoch', racy: 'Sportlich', relaxed: 'Entspannt', garage: 'Meine Räder', save: 'Sichern', saved: 'Gesichert', garageFull: 'Max. {n}', unsaved: 'Nicht gesichert', garageEmpty: '„Sichern“ antippen, um das Rad zu behalten', remove: 'Entfernen', removeConfirm: '„{name}“ aus „Meine Räder“ entfernen?', colorHint: 'Punkt antippen, um ein Teil zu ändern', anyColor: 'Farbe frei wählen', color: 'Farben', shuffle: 'Zufällig', play: 'Treten', coast: 'Nicht mehr treten und rollen lassen', stop: 'Anhalten', model: 'Modell', size: 'Größe', share: 'Teilen', copied: 'Kopiert', details: 'Details', close: 'Schließen', viewSide: 'Seitenansicht', viewClose: 'Nahansicht', previous: 'Zurück', next: 'Weiter', chooseBrand: 'Marke wählen', custom: 'Benutzerdefiniert', drop: 'Überhöhung', torso: 'Rumpf', saddle: 'Sattel', saddleHeight: 'Höhe', lower: 'Tiefer', higher: 'Höher', kneeGood: 'Kniestreckung natürlich', kneeLow: 'Zu tief: Knie zu gebeugt', kneeHigh: 'Zu hoch: Knie zu gestreckt', bar: 'Lenker', stemLength: 'Vorbau', spacerHeight: 'Spacer', closer: 'Näher', farther: 'Weiter', elbowStraight: 'Zu weit: Ellbogen zu gestreckt', elbowBent: 'Zu nah: Ellbogen zu gebeugt', pedal: 'Kurbel', shorter: 'Kürzer', longer: 'Länger', bendGood: 'Kniebeugung natürlich', bendDeep: 'Knie stark gebeugt', saddleLow: 'Der Sattel ist möglicherweise zu tief.', setback: 'Versatz', backward: 'Zurück', forward: 'Vor', kneeBehind: 'Knie {n} mm hinter der Pedalachse', kneeAhead: 'Knie {n} mm vor der Pedalachse', kneeOver: 'Knie über der Pedalachse' },
  nl: { sound: 'Geluid', resetConfirm: 'Fietscomputer resetten?\nAfstand en overwinningen gaan terug naar 0.', aero: 'Ligstuur', with: 'Met', without: 'Zonder', newBike: 'Nieuwe fiets', toGarage: 'Naar garage', toRoad: 'Gaan rijden', raiseSaddle: 'Zadel hoger: knie te gebogen', lowerSaddle: 'Zadel lager: knie te gestrekt', attack: 'Aanval', stance: 'Stijl', seated: 'Zittend', standing: 'Staand', cadence: 'Cadans', slower: 'Trager', faster: 'Sneller', storeFailed: 'Niet bewaard. Weg na sluiten', holdToSort: 'Houd ingedrukt om te ordenen', dragToSort: 'Sleep om te ordenen', asShoulders: 'Ongeveer schouderbreed', widerThanShoulders: '{n} mm breder dan de schouders', narrowerThanShoulders: '{n} mm smaller dan de schouders', handleWidth: 'Breedte', narrower: 'Smaller', wider: 'Breder', sizeHint: 'Maat {size}: crank {n} mm', rider: 'Renner', lean: 'Romp', hands: 'Handen', hoods: 'Shifters', flat: 'Bovenop', drops: 'Onderin', leanDown: 'Lager', leanUp: 'Rechtop', leanAuto: 'Natuurlijk bij dit stuur', saveNew: 'Nieuw', savedToGarage: 'Bewaard in Mijn fietsen', rename: 'Naam wijzigen', renamePrompt: 'Naam (laat leeg voor de modelnaam)', copyUrl: 'Deel-URL kopiëren', togglePanel: 'Paneel in- of uitklappen', cameraAngle: 'Camerahoek', rim18: 'Klassiek', disc: 'Dicht achterwiel', discFront: 'Voor {n} mm', overwrite: 'Vervang', overwriteConfirm: '"{name}" vervangen door de huidige fiets?', pickCard: 'Kies een kaart om te vervangen', cancel: 'Annuleer', stay: 'Achtervork', stayNote: 'Hoogte van de achtervork', bike: 'Fiets', wheel: 'Wielen', post: 'Zadelpen', shallower: 'Lager', deeper: 'Hoger', rim25: 'Laag profiel', rim35: 'Middelhoog', rim50: 'Hoog profiel', rim65: 'Extra hoog', rim80: 'Extreem hoog', racy: 'Sportief', relaxed: 'Ontspannen', garage: 'Mijn fietsen', save: 'Bewaar', saved: 'Bewaard', garageFull: 'Max. {n}', unsaved: 'Niet bewaard', garageEmpty: 'Tik op ‘Bewaar’ voor deze fiets', remove: 'Verwijderen', removeConfirm: '"{name}" uit Mijn fietsen verwijderen?', colorHint: 'Tik op een stip om één deel te wijzigen', anyColor: 'Kies een kleur', color: 'Kleuren', shuffle: 'Willekeurig', play: 'Trappen', coast: 'Stop met trappen en laat rollen', stop: 'Stoppen', model: 'Model', size: 'Maat', share: 'Delen', copied: 'Gekopieerd', details: 'Details', close: 'Sluiten', viewSide: 'Zijaanzicht', viewClose: 'Close-up', previous: 'Vorige', next: 'Volgende', chooseBrand: 'Merk kiezen', custom: 'Aangepast', drop: 'Drop', torso: 'Romp', saddle: 'Zadel', saddleHeight: 'Hoogte', lower: 'Lager', higher: 'Hoger', kneeGood: 'Kniestrekking natuurlijk', kneeLow: 'Te laag: knie te gebogen', kneeHigh: 'Te hoog: knie te gestrekt', bar: 'Stuur', stemLength: 'Stuurpen', spacerHeight: 'Spacers', closer: 'Dichter', farther: 'Verder', elbowStraight: 'Te ver: ellebogen te gestrekt', elbowBent: 'Te dicht: ellebogen te gebogen', pedal: 'Crank', shorter: 'Korter', longer: 'Langer', bendGood: 'Kniebuiging natuurlijk', bendDeep: 'Knie sterk gebogen', saddleLow: 'Het zadel staat mogelijk te laag.', setback: 'Voor/achter', backward: 'Achteruit', forward: 'Vooruit', kneeBehind: 'Knie {n} mm achter de pedaalas', kneeAhead: 'Knie {n} mm voor de pedaalas', kneeOver: 'Knie boven de pedaalas' },
  'zh-CN': { sound: '声音', resetConfirm: '要重置码表吗？\n骑行距离和获胜次数将归零。', aero: '休息把', with: '有', without: '无', newBike: '新车', toGarage: '去车库', toRoad: '去骑行', raiseSaddle: '建议升高坐垫：膝盖过弯', lowerSaddle: '建议降低坐垫：膝盖过直', attack: '进攻', stance: '骑姿', seated: '坐姿', standing: '摇车', cadence: '踏频', slower: '更慢', faster: '更快', storeFailed: '保存失败，关闭页面后会丢失', holdToSort: '长按可调整顺序', dragToSort: '拖动可调整顺序', asShoulders: '与肩同宽', widerThanShoulders: '比肩宽 {n} mm', narrowerThanShoulders: '比肩窄 {n} mm', handleWidth: '宽度', narrower: '更窄', wider: '更宽', sizeHint: '{size} 码的曲柄为 {n} mm', rider: '骑手', lean: '前倾', hands: '手位', hoods: '手变头', flat: '上把位', drops: '下把位', leanDown: '趴低', leanUp: '抬起', leanAuto: '与车把匹配的自然角度', saveNew: '另存', savedToGarage: '已保存到“我的车”', rename: '重命名', renamePrompt: '名称（留空则显示车型名）', copyUrl: '复制分享链接', togglePanel: '收起或展开面板', cameraAngle: '相机角度', rim18: '经典', disc: '后碟轮', discFront: '前轮 {n} mm', overwrite: '覆盖', overwriteConfirm: '用当前这辆覆盖“{name}”吗？', pickCard: '选择要替换的卡片', cancel: '取消', stay: '后上叉', stayNote: '后上叉接合位置', bike: '自行车', wheel: '轮组', post: '座管', shallower: '更浅', deeper: '更深', rim25: '低框', rim35: '中框', rim50: '高框', rim65: '超高框', rim80: '极限高框', racy: '竞赛', relaxed: '舒适', garage: '我的车', save: '保存', saved: '已保存', garageFull: '最多{n}辆', unsaved: '未保存', garageEmpty: '点击“保存”留下当前这辆', remove: '删除', removeConfirm: '要从“我的车”中删除“{name}”吗？', colorHint: '点击圆点可单独更改', anyColor: '自选颜色', color: '颜色', shuffle: '随机搭配', play: '踩踏', coast: '停止踩踏，滑行', stop: '停止', model: '车型', size: '尺寸', share: '分享', copied: '已复制', details: '详细设置', close: '关闭', viewSide: '侧面视角', viewClose: '特写', previous: '上一个', next: '下一个', chooseBrand: '选择品牌', custom: '自定义', drop: '落差', torso: '前倾', saddle: '坐垫', saddleHeight: '高度', lower: '降低', higher: '升高', kneeGood: '膝盖伸展自然', kneeLow: '偏低：膝盖过弯', kneeHigh: '偏高：膝盖过直', bar: '车把', stemLength: '把立', spacerHeight: '垫圈', closer: '更近', farther: '更远', elbowStraight: '偏远：手肘过直', elbowBent: '偏近：手肘过弯', pedal: '曲柄', shorter: '更短', longer: '更长', bendGood: '膝盖弯曲自然', bendDeep: '膝盖弯曲较深', saddleLow: '坐垫可能过低。', setback: '前后', backward: '向后', forward: '向前', kneeBehind: '膝盖在踏板轴后方{n} mm', kneeAhead: '膝盖在踏板轴前方{n} mm', kneeOver: '膝盖在踏板轴正上方' },
  'zh-TW': { sound: '聲音', resetConfirm: '要重設碼錶嗎？\n騎乘距離和獲勝次數將歸零。', aero: '休息把', with: '有', without: '無', newBike: '新車', toGarage: '去車庫', toRoad: '去騎行', raiseSaddle: '建議升高坐墊：膝蓋過彎', lowerSaddle: '建議降低坐墊：膝蓋過直', attack: '進攻', stance: '騎姿', seated: '坐姿', standing: '抽車', cadence: '踏頻', slower: '更慢', faster: '更快', storeFailed: '儲存失敗，關閉頁面後會遺失', holdToSort: '長按可調整順序', dragToSort: '拖曳可調整順序', asShoulders: '與肩同寬', widerThanShoulders: '比肩寬 {n} mm', narrowerThanShoulders: '比肩窄 {n} mm', handleWidth: '寬度', narrower: '更窄', wider: '更寬', sizeHint: '{size} 號的曲柄為 {n} mm', rider: '騎士', lean: '前傾', hands: '手位', hoods: '變把頭', flat: '上把位', drops: '下把位', leanDown: '壓低', leanUp: '抬起', leanAuto: '與車把相符的自然角度', saveNew: '另存', savedToGarage: '已儲存到「我的車」', rename: '重新命名', renamePrompt: '名稱（留空則顯示車型名稱）', copyUrl: '複製分享連結', togglePanel: '收合或展開面板', cameraAngle: '相機角度', rim18: '經典', disc: '後碟輪', discFront: '前輪 {n} mm', overwrite: '覆蓋', overwriteConfirm: '用目前這輛覆蓋「{name}」嗎？', pickCard: '選擇要替換的卡片', cancel: '取消', stay: '後上叉', stayNote: '後上叉接合位置', bike: '自行車', wheel: '輪組', post: '座管', shallower: '更淺', deeper: '更深', rim25: '低框', rim35: '中框', rim50: '高框', rim65: '超高框', rim80: '極限高框', racy: '競賽', relaxed: '舒適', garage: '我的車', save: '儲存', saved: '已儲存', garageFull: '最多{n}輛', unsaved: '未儲存', garageEmpty: '點按「儲存」留下目前這輛', remove: '刪除', removeConfirm: '要從「我的車」中刪除「{name}」嗎？', colorHint: '點按圓點可單獨更改', anyColor: '自選顏色', color: '顏色', shuffle: '隨機搭配', play: '踩踏', coast: '停止踩踏，滑行', stop: '停止', model: '車型', size: '尺寸', share: '分享', copied: '已複製', details: '詳細設定', close: '關閉', viewSide: '側面視角', viewClose: '特寫', previous: '上一個', next: '下一個', chooseBrand: '選擇品牌', custom: '自訂', drop: '落差', torso: '前傾', saddle: '坐墊', saddleHeight: '高度', lower: '降低', higher: '升高', kneeGood: '膝蓋伸展自然', kneeLow: '偏低：膝蓋過彎', kneeHigh: '偏高：膝蓋過直', bar: '車把', stemLength: '龍頭', spacerHeight: '墊圈', closer: '更近', farther: '更遠', elbowStraight: '偏遠：手肘過直', elbowBent: '偏近：手肘過彎', pedal: '曲柄', shorter: '更短', longer: '更長', bendGood: '膝蓋彎曲自然', bendDeep: '膝蓋彎曲較深', saddleLow: '坐墊可能過低。', setback: '前後', backward: '向後', forward: '向前', kneeBehind: '膝蓋在踏板軸後方{n} mm', kneeAhead: '膝蓋在踏板軸前方{n} mm', kneeOver: '膝蓋在踏板軸正上方' },
  ko: { sound: '소리', resetConfirm: '속도계를 초기화할까요?\n주행 거리와 승리 횟수가 0으로 돌아갑니다.', aero: '에어로바', with: '있음', without: '없음', newBike: '새 자전거', toGarage: '차고로', toRoad: '달리러 가기', raiseSaddle: '안장을 올리세요: 무릎이 너무 굽음', lowerSaddle: '안장을 내리세요: 무릎이 너무 펴짐', attack: '어택', stance: '자세', seated: '앉기', standing: '댄싱', cadence: '케이던스', slower: '느리게', faster: '빠르게', storeFailed: '저장하지 못했습니다. 닫으면 사라집니다', holdToSort: '길게 눌러 순서 변경', dragToSort: '드래그하여 순서 변경', asShoulders: '어깨너비와 비슷함', widerThanShoulders: '어깨보다 {n} mm 넓음', narrowerThanShoulders: '어깨보다 {n} mm 좁음', handleWidth: '너비', narrower: '좁게', wider: '넓게', sizeHint: '사이즈 {size}: 크랭크 {n} mm', rider: '라이더', lean: '상체', hands: '손 위치', hoods: '후드', flat: '탑', drops: '드롭', leanDown: '숙이기', leanUp: '세우기', leanAuto: '핸들바에 맞는 자연스러운 각도', saveNew: '새로 저장', savedToGarage: '내 자전거에 저장했습니다', rename: '이름 변경', renamePrompt: '이름 (비워 두면 모델명 표시)', copyUrl: '공유 URL 복사', togglePanel: '패널 접기/펼치기', cameraAngle: '카메라 각도', rim18: '클래식', disc: '뒤 디스크', discFront: '앞 {n} mm', overwrite: '덮어쓰기', overwriteConfirm: '"{name}"을(를) 지금 자전거로 덮어쓸까요?', pickCard: '바꿀 카드를 선택', cancel: '취소', stay: '스테이', stayNote: '시트스테이 접합 위치', bike: '자전거', wheel: '휠', post: '싯포스트', shallower: '얕게', deeper: '깊게', rim25: '로우 프로파일', rim35: '미들', rim50: '딥', rim65: '울트라 딥', rim80: '익스트림 딥', racy: '레이스', relaxed: '편안함', garage: '내 자전거', save: '저장', saved: '저장됨', garageFull: '최대 {n}대', unsaved: '저장 안 됨', garageEmpty: '‘저장’을 눌러 지금 자전거를 보관', remove: '삭제', removeConfirm: '"{name}"을(를) 내 자전거에서 삭제할까요?', colorHint: '점을 눌러 한 곳씩 변경', anyColor: '직접 고르기', color: '색상', shuffle: '랜덤', play: '페달링', coast: '페달을 멈추고 관성으로 달리기', stop: '정지', model: '모델', size: '사이즈', share: '공유', copied: '복사됨', details: '상세 설정', close: '닫기', viewSide: '옆에서 보기', viewClose: '가까이 보기', previous: '이전', next: '다음', chooseBrand: '브랜드 선택', custom: '사용자 지정', drop: '낙차', torso: '상체', saddle: '안장', saddleHeight: '높이', lower: '낮게', higher: '높게', kneeGood: '무릎이 자연스럽게 펴짐', kneeLow: '낮음: 무릎이 너무 굽음', kneeHigh: '높음: 무릎이 너무 펴짐', bar: '핸들바', stemLength: '스템', spacerHeight: '스페이서', closer: '가깝게', farther: '멀게', elbowStraight: '멂: 팔꿈치가 너무 펴짐', elbowBent: '가까움: 팔꿈치가 너무 굽음', pedal: '크랭크', shorter: '짧게', longer: '길게', bendGood: '무릎 굽힘이 자연스러움', bendDeep: '무릎이 깊게 굽음', saddleLow: '안장이 너무 낮을 수 있습니다.', setback: '앞뒤', backward: '뒤로', forward: '앞으로', kneeBehind: '무릎이 페달 축보다 {n} mm 뒤', kneeAhead: '무릎이 페달 축보다 {n} mm 앞', kneeOver: '무릎이 페달 축 바로 위' },
};

export function getDockText() {
  const lang = document.documentElement.lang;
  const { labels } = DICT[lang] || DICT.en;
  return { height: labels.height, labels, ...(DOCK_TEXT[lang] || DOCK_TEXT.en) };
}

/** 身長をフィートとインチで表す。1780 (mm) なら 5′10″ */
export function formatFeet(mm) {
  const inches = Math.round(mm / 25.4);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}

/** 身長に添えるフィート表記。身長をフィートで言う地域が多い英語のときだけ返す */
export function getHeightInFeet(mm) {
  return document.documentElement.lang === 'en' ? formatFeet(mm) : '';
}

const setText = (selector, text) => {
  const el = document.querySelector(selector);
  if (el && text) el.textContent = text;
};

function setControlLabel(id, text) {
  const input = document.getElementById(`inp-${id}`);
  const group = input?.closest('.control-group');
  const label = group?.querySelector('label');
  if (!label || !text) return;

  if (input.type === 'checkbox') {
    const nodes = [...label.childNodes];
    const textNode = nodes.find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0);
    if (textNode) {
      textNode.textContent = ` ${text}\n            `;
    } else {
      label.appendChild(document.createTextNode(` ${text}`));
    }
    return;
  }

  const valSpan = label.querySelector('.val');
  if (valSpan) {
    label.firstChild.textContent = `${text} `;
  } else {
    label.textContent = text;
  }
}

function applyLanguage(lang) {
  const t = DICT[lang] || DICT.en;
  document.documentElement.lang = lang in DICT ? lang : 'en';

  setText('.subtitle', t.subtitle);
  setText('#btn-share-url', t.shareUrl);
  setText('.hud-title', t.hudTitle);
  setText('#hud-warning', t.hudWarning);
  setText('#crank-note', t.crankNote);

  const hudLabels = document.querySelectorAll('.hud-row .hud-label');
  const hudKeys = ['hudDrop', 'hudReach', 'hudTorso', 'hudKneeMax', 'hudKneeMin', 'hudHipMin', 'hudKnee', 'hudElbow'];
  hudKeys.forEach((k, i) => {
    if (hudLabels[i]) hudLabels[i].textContent = k === 'hudTorso' ? t.labels.torsoAngle : t[k];
  });


  const dockText = getDockText();
  document.getElementById('btn-share-url').title = dockText.copyUrl;
  document.getElementById('hud-toggle').title = dockText.togglePanel;
  const soundButton = document.getElementById('stage-sound');
  soundButton.title = dockText.sound;
  soundButton.setAttribute('aria-label', dockText.sound);
  document.querySelector('.camera-gizmo').setAttribute('aria-label', dockText.cameraAngle);

  setText('.tab-btn[data-tab="rider"]', dockText.rider);
  setText('.tab-btn[data-tab="frame"]', t.tabFrame);
  setText('.tab-btn[data-tab="parts"]', t.tabParts);
  setText('.tab-btn[data-tab="color"]', t.tabColor);
  setText('#heading-bikeColors', t.bikeColors);
  setText('#heading-riderColors', t.riderColors);

  setText('#heading-posture', t.headingPosture);
  setText('#heading-limbs', t.headingLimbs);
  Object.entries({ saddle: dockText.saddle, bar: dockText.bar, crank: dockText.pedal, wheel: dockText.wheel }).forEach(([id, text]) => setText(`#heading-${id}`, text));
  setText('#heading-geometry', t.headingGeometry);

  Object.entries(t.labels).forEach(([id, text]) => setControlLabel(id, text));
  // スマホの操作部と同じ項目は、同じ言葉を使う
  Object.entries({ aeroBar: dockText.aero, rearDisc: dockText.disc }).forEach(([id, text]) => setControlLabel(id, text));
  [...document.getElementById('inp-body').options].forEach((option, i) => { option.textContent = `${dockText.model} ${'AB'[i]}`; });

  const modeOpts = {
    ja: ['単色', '上下ツートン', '前後ツートン'],
    en: ['Solid', 'Top / Bottom', 'Front / Rear'],
    fr: ['Uni', 'Haut / Bas', 'Avant / Arrière'],
    it: ['Tinta unita', 'Alto / Basso', 'Ant. / Post.'],
    es: ['Sólido', 'Arriba / Abajo', 'Del. / Tras.'],
    de: ['Einfarbig', 'Oben / Unten', 'Vorne / Hinten'],
    nl: ['Effen', 'Boven / Onder', 'Voor / Achter'],
    'zh-CN': ['单色', '上下双色', '前后双色'],
    'zh-TW': ['單色', '上下雙色', '前後雙色'],
    ko: ['단색', '상하 투톤', '전후 투톤'],
  }[lang] || ['Solid', 'Top / Bottom', 'Front / Rear'];
  const modeSel = document.getElementById('inp-frameColorMode');
  if (modeSel) {
    ['solid', 'vertical', 'horizontal'].forEach((val, idx) => {
      const opt = modeSel.querySelector(`option[value="${val}"]`);
      if (opt) opt.textContent = modeOpts[idx];
    });
  }

  const barOpts = {
    ja: ['ドロップ', 'フラット'],
    en: ['Drop', 'Flat'],
    fr: ['Route', 'Plat'],
    it: ['Corsa', 'Piatto'],
    es: ['Carretera', 'Plano'],
    de: ['Rennlenker', 'Flatbar'],
    nl: ['Racestuur', 'Recht'],
    'zh-CN': ['弯把', '平把'],
    'zh-TW': ['彎把', '平把'],
    ko: ['드롭바', '플랫바'],
  }[lang] || ['Drop', 'Flat'];
  [...document.getElementById('inp-barType').options].forEach((option, i) => { option.textContent = barOpts[i]; });

  const gripOpts = {
    ja: ['ブラケット', '上ハンドル', '下ハンドル', '自動（警告時下ハン）'],
    en: ['Hoods', 'Tops', 'Drops', 'Auto (Drops on warning)'],
    fr: ['Cocottes', 'Haut du cintre', 'Bas du cintre', 'Auto (Bas si alerte)'],
    it: ['Comandi', 'Presa alta', 'Presa bassa', 'Auto (Bassa su avviso)'],
    es: ['Manetas', 'Parte alta', 'Abajo (Drops)', 'Auto (Abajo si aviso)'],
    de: ['Bremsgriffe', 'Oberlenker', 'Unterlenker', 'Auto (Unterlenker bei Warnung)'],
    nl: ['Shifters', 'Bovenop', 'Onderin (Drops)', 'Auto (Onderin bij waarschuwing)'],
    'zh-CN': ['手变头', '上把位', '下把位', '自动（警告时下把）'],
    'zh-TW': ['變把頭', '上把位', '下把位', '自動（警告時下把）'],
    ko: ['후드', '탑', '드롭', '자동 (경고 시 드롭)'],
  }[lang] || ['Hoods', 'Tops', 'Drops', 'Auto (Drops on warning)'];
  const gripSel = document.getElementById('inp-gripMode');
  if (gripSel) {
    ['hoods', 'flat', 'drops', 'auto'].forEach((val, idx) => {
      const opt = gripSel.querySelector(`option[value="${val}"]`);
      if (opt) opt.textContent = gripOpts[idx];
    });
    gripSel.querySelector('option[value="aero"]').textContent = (DOCK_TEXT[lang] ?? DOCK_TEXT.en).aero;
  }

}

/** 小さいサイズと、そのサイズの完成車のクランク長を文に入れる */
export const fillSizeHint = (hint, { sizeKey, crankLength }) =>
  hint.replace('{size}', sizeKey).replace('{n}', crankLength);

export function getUnreachableText() {
  const lang = document.documentElement.lang || 'en';
  const map = {
    ja: '到達不能',
    en: 'Unreachable',
    'zh-CN': '无法触及',
    'zh-TW': '無法觸及',
    ko: '도달 불가',
    fr: 'Inatteignable',
    it: 'Irraggiungibile',
    es: 'Inalcanzable',
    de: 'Unerreichbar',
    nl: 'Onbereikbaar',
  };
  return map[lang] || map.en;
}

export function formatFitWarning(item) {
  const lang = document.documentElement.lang || 'en';
  const sizeHint = item.smallerSize && fillSizeHint(getDockText().sizeHint, item.smallerSize);
  if (lang === 'ja') {
    return `${item.label}: ${sizeHint ? `${item.finding}サイズが大きい可能性（${sizeHint}）` : item.reason}`;
  }
  const t = DICT[lang] || DICT.en;
  const keyMap = {
    kneeMax: t.hudKneeMax,
    kneeMin: t.hudKneeMin,
    hipMin: t.hudHipMin,
    elbow: t.hudElbow,
  };
  const label = keyMap[item.key] || item.key;
  const deg = `${Math.round(item.valueDeg)}°`;
  const range =
    item.targetMin !== undefined && item.targetMax !== undefined
      ? ` (${item.targetMin}–${item.targetMax}°)`
      : '';
  if (item.key === 'kneeMin' && item.status !== 'green') {
    return `${label}: ${deg} — ${item.cause === 'saddle' ? getDockText().saddleLow : sizeHint || t.crankWarning}`;
  }
  return `${label}: ${deg}${range}`;
}

/** 端末の言語（希望順）のうち、対応している最初のもの。なければ英語 */
export function detectLanguage(preferred) {
  for (const tag of preferred) {
    const [base, ...rest] = tag.toLowerCase().split('-');
    if (base === 'zh') return rest.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part)) && !rest.includes('hans') ? 'zh-TW' : 'zh-CN';
    if (base in DICT) return base;
  }
  return 'en';
}

function readChosenLanguage() {
  try {
    const chosen = localStorage.getItem(LANG_STORAGE_KEY);
    if (chosen in DICT) return chosen;
    const old = localStorage.getItem(OLD_LANG_STORAGE_KEY);
    if (old in DICT && old !== 'en') return old;
  } catch {}
  return null;
}

export function initLanguageSwitcher(onChange = null) {
  const sel = document.getElementById('inp-lang');
  if (!sel) return;
  const initial = readChosenLanguage() ?? detectLanguage(navigator.languages ?? [navigator.language ?? 'en']);
  sel.value = initial;
  applyLanguage(initial);

  // 狭い画面の地球儀のボタン。選択肢は詳細設定のものを写し、選んだら同じ処理に渡す
  const stageSel = document.getElementById('stage-lang-select');
  stageSel.replaceChildren(...[...sel.options].map((option) => new Option(option.textContent, option.value)));
  stageSel.value = initial;
  stageSel.addEventListener('change', () => {
    sel.value = stageSel.value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  sel.addEventListener('change', (e) => {
    applyLanguage(e.target.value);
    stageSel.value = e.target.value;
    try { localStorage.setItem(LANG_STORAGE_KEY, e.target.value); } catch {}
    if (onChange) onChange(e.target.value);
  });
}
