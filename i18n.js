export const LANG_STORAGE_KEY = 'bikeFitLang_v1';

const DICT = {
  ja: {
    subtitle: '実寸ジオメトリ & IKシミュレーター',
    shareUrl: 'URL共有',
    hudTitle: 'リアルタイム計測',
    hudDrop: 'サドル〜ハンドル落差',
    hudReach: 'サドル〜ブラケット距離',
    hudKneeMax: '最大膝角度 (1周)',
    hudKneeMin: '最小膝角度 (上死点)',
    hudHipMin: '最小股関節角度',
    hudKnee: '現在膝角度 (参考)',
    hudElbow: '肘の余裕 (曲げ角)',
    hudWarning: '⚠️ リーチオーバー / 関節の伸び切りを検出',
    save: '保存',
    tabRider: 'ライダー体型',
    tabFrame: 'フレーム',
    tabParts: 'ポジション・パーツ',
    advRider: '詳細設定（手足・胴の長さ）',
    advFrame: '詳細設定（ジオメトリ）',
    labels: {
      height: '身長',
      inseam: '股下 (Inseam)',
      thighLength: '大腿長 (股関節〜膝)',
      shinLength: '下腿長 (膝〜足首)',
      armLength: '腕長 (肩〜握り)',
      upperArmLength: '上腕長 (肩〜肘)',
      forearmLength: '前腕長+手 (肘〜握り)',
      torsoLength: '胴長 (股関節〜肩)',
      frameModel: 'フレームモデル',
      frameSize: 'フレームサイズ',
      frameColor: 'バイクカラー',
      frameColor2: 'バイクカラー2',
      frameColorMode: 'カラーパターン',
      logoColor: 'ロゴカラー',
      barTapeColor: 'バーテープカラー',
      stack: 'スタック (Stack)',
      reach: 'リーチ (Reach)',
      headTubeAngle: 'ヘッド角',
      headTubeLength: 'ヘッドチューブ長',
      seatTubeAngle: 'シート角',
      bbDrop: 'BBドロップ',
      chainstayLength: 'チェーンステー長',
      forkOffset: 'フォークオフセット',
      seatstayJoinPct: 'シートステイ接合位置',
      autoRotate: 'ペダリング自動回転',
      torsoAngle: '上半身の前傾角',
      crankAngle: 'クランク回転角',
      saddleHeight: 'サドル高 (BB〜座面)',
      saddleSetback: 'サドル後退量',
      spacerHeight: 'コラムスペーサー厚',
      stemLength: 'ステム長',
      stemAngle: 'ステム角',
      handleWidth: 'ハンドル幅',
      handleAngle: 'ハンドル角（送り/しゃくり）',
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
    hudReach: 'Saddle–Hood Reach',
    hudKneeMax: 'Max Knee Angle',
    hudKneeMin: 'Min Knee Angle (TDC)',
    hudHipMin: 'Min Hip Angle',
    hudKnee: 'Current Knee Angle',
    hudElbow: 'Elbow Flexion',
    hudWarning: '⚠️ Overreach / full extension detected',
    save: 'Save',
    tabRider: 'Rider',
    tabFrame: 'Frame',
    tabParts: 'Position & Parts',
    advRider: 'Advanced (Limb Lengths)',
    advFrame: 'Advanced (Geometry)',
    labels: {
      height: 'Height',
      inseam: 'Inseam',
      thighLength: 'Thigh Length',
      shinLength: 'Shin Length',
      armLength: 'Arm Length',
      upperArmLength: 'Upper Arm Length',
      forearmLength: 'Forearm + Hand',
      torsoLength: 'Torso Length',
      frameModel: 'Frame Model',
      frameSize: 'Frame Size',
      frameColor: 'Frame Color',
      frameColor2: 'Frame Color 2',
      frameColorMode: 'Color Pattern',
      logoColor: 'Logo Color',
      barTapeColor: 'Bar Tape Color',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Head Tube Angle',
      headTubeLength: 'Head Tube Length',
      seatTubeAngle: 'Seat Tube Angle',
      bbDrop: 'BB Drop',
      chainstayLength: 'Chainstay Length',
      forkOffset: 'Fork Offset',
      seatstayJoinPct: 'Seatstay Junction',
      autoRotate: 'Auto Pedaling',
      torsoAngle: 'Torso Angle',
      crankAngle: 'Crank Angle',
      saddleHeight: 'Saddle Height',
      saddleSetback: 'Saddle Setback',
      spacerHeight: 'Spacer Height',
      stemLength: 'Stem Length',
      stemAngle: 'Stem Angle',
      handleWidth: 'Handlebar Width',
      handleAngle: 'Handlebar Angle',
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
    hudReach: 'Distance selle–cocottes',
    hudKneeMax: 'Angle genou max',
    hudKneeMin: 'Angle genou min (PMH)',
    hudHipMin: 'Angle hanche min',
    hudKnee: 'Angle genou actuel',
    hudElbow: 'Flexion du coude',
    hudWarning: '⚠️ Extension excessive détectée',
    save: 'Sauv.',
    tabRider: 'Cycliste',
    tabFrame: 'Cadre',
    tabParts: 'Position & Pièces',
    advRider: 'Avancé (Membres)',
    advFrame: 'Avancé (Géométrie)',
    labels: {
      height: 'Taille',
      inseam: 'Entrejambe',
      thighLength: 'Longueur cuisse',
      shinLength: 'Longueur tibia',
      armLength: 'Longueur bras',
      upperArmLength: 'Bras supérieur',
      forearmLength: 'Avant-bras + main',
      torsoLength: 'Longueur buste',
      frameModel: 'Modèle de cadre',
      frameSize: 'Taille du cadre',
      frameColor: 'Couleur du cadre',
      frameColor2: 'Couleur du cadre 2',
      frameColorMode: 'Motif de couleur',
      logoColor: 'Couleur du logo',
      barTapeColor: 'Couleur guidoline',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Angle direction',
      headTubeLength: 'Longueur douille',
      seatTubeAngle: 'Angle tube de selle',
      bbDrop: 'Drop boîtier',
      chainstayLength: 'Bases',
      forkOffset: 'Déport fourche',
      seatstayJoinPct: 'Jonction haubans',
      autoRotate: 'Pédalage auto',
      torsoAngle: 'Angle du buste',
      crankAngle: 'Angle manivelle',
      saddleHeight: 'Hauteur de selle',
      saddleSetback: 'Recul de selle',
      spacerHeight: 'Entretoises',
      stemLength: 'Longueur potence',
      stemAngle: 'Angle potence',
      handleWidth: 'Largeur cintre',
      handleAngle: 'Inclinaison cintre',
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
    hudReach: 'Distanza sella–comandi',
    hudKneeMax: 'Angolo ginocchio max',
    hudKneeMin: 'Angolo ginocchio min',
    hudHipMin: 'Angolo anca min',
    hudKnee: 'Angolo ginocchio attuale',
    hudElbow: 'Flessione gomito',
    hudWarning: '⚠️ Estensione eccessiva rilevata',
    save: 'Salva',
    tabRider: 'Ciclista',
    tabFrame: 'Telaio',
    tabParts: 'Posizione & Parti',
    advRider: 'Avanzate (Arti)',
    advFrame: 'Avanzate (Geometria)',
    labels: {
      height: 'Altezza',
      inseam: 'Cavallo',
      thighLength: 'Lunghezza coscia',
      shinLength: 'Lunghezza tibia',
      armLength: 'Lunghezza braccio',
      upperArmLength: 'Braccio superiore',
      forearmLength: 'Avambraccio + mano',
      torsoLength: 'Lunghezza busto',
      frameModel: 'Modello telaio',
      frameSize: 'Taglia telaio',
      frameColor: 'Colore telaio',
      frameColor2: 'Colore telaio 2',
      frameColorMode: 'Schema colore',
      logoColor: 'Colore logo',
      barTapeColor: 'Colore nastro',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Angolo sterzo',
      headTubeLength: 'Lunghezza tubo sterzo',
      seatTubeAngle: 'Angolo tubo sella',
      bbDrop: 'BB Drop',
      chainstayLength: 'Carro posteriore',
      forkOffset: 'Rake forcella',
      seatstayJoinPct: 'Giunzione foderi',
      autoRotate: 'Pedalata auto',
      torsoAngle: 'Angolo busto',
      crankAngle: 'Angolo pedivella',
      saddleHeight: 'Altezza sella',
      saddleSetback: 'Arretramento sella',
      spacerHeight: 'Spessori',
      stemLength: 'Lunghezza attacco',
      stemAngle: 'Angolo attacco',
      handleWidth: 'Larghezza manubrio',
      handleAngle: 'Angolo manubrio',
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
    hudReach: 'Alcance sillín–manetas',
    hudKneeMax: 'Ángulo rodilla máx',
    hudKneeMin: 'Ángulo rodilla mín',
    hudHipMin: 'Ángulo cadera mín',
    hudKnee: 'Ángulo rodilla actual',
    hudElbow: 'Flexión de codo',
    hudWarning: '⚠️ Extensión excesiva detectada',
    save: 'Guardar',
    tabRider: 'Ciclista',
    tabFrame: 'Cuadro',
    tabParts: 'Posición y Partes',
    advRider: 'Avanzado (Medidas)',
    advFrame: 'Avanzado (Geometría)',
    labels: {
      height: 'Altura',
      inseam: 'Entrepierna',
      thighLength: 'Longitud muslo',
      shinLength: 'Longitud tibia',
      armLength: 'Longitud brazo',
      upperArmLength: 'Brazo superior',
      forearmLength: 'Antebrazo + mano',
      torsoLength: 'Longitud torso',
      frameModel: 'Modelo de cuadro',
      frameSize: 'Talla del cuadro',
      frameColor: 'Color del cuadro',
      frameColor2: 'Color del cuadro 2',
      frameColorMode: 'Patrón de color',
      logoColor: 'Color del logo',
      barTapeColor: 'Color de cinta',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Ángulo dirección',
      headTubeLength: 'Longitud pipa',
      seatTubeAngle: 'Ángulo tubo sillín',
      bbDrop: 'Caída pedalier',
      chainstayLength: 'Vainas',
      forkOffset: 'Avance horquilla',
      seatstayJoinPct: 'Unión tirantes',
      autoRotate: 'Pedaleo auto',
      torsoAngle: 'Ángulo del torso',
      crankAngle: 'Ángulo biela',
      saddleHeight: 'Altura de sillín',
      saddleSetback: 'Retroceso sillín',
      spacerHeight: 'Espaciadores',
      stemLength: 'Longitud potencia',
      stemAngle: 'Ángulo potencia',
      handleWidth: 'Ancho manillar',
      handleAngle: 'Ángulo manillar',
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
    hudReach: 'Sattel–STI Abstand',
    hudKneeMax: 'Max. Kniewinkel',
    hudKneeMin: 'Min. Kniewinkel (OT)',
    hudHipMin: 'Min. Hüftwinkel',
    hudKnee: 'Aktueller Kniewinkel',
    hudElbow: 'Ellenbogenbeugung',
    hudWarning: '⚠️ Überstreckung erkannt',
    save: 'Speich.',
    tabRider: 'Fahrer',
    tabFrame: 'Rahmen',
    tabParts: 'Position & Teile',
    advRider: 'Erweitert (Körpermaße)',
    advFrame: 'Erweitert (Geometrie)',
    labels: {
      height: 'Körpergröße',
      inseam: 'Innenbeinlänge',
      thighLength: 'Oberschenkel',
      shinLength: 'Unterschenkel',
      armLength: 'Armlänge',
      upperArmLength: 'Oberarm',
      forearmLength: 'Unterarm + Hand',
      torsoLength: 'Oberkörper',
      frameModel: 'Rahmenmodell',
      frameSize: 'Rahmengröße',
      frameColor: 'Rahmenfarbe',
      frameColor2: 'Rahmenfarbe 2',
      frameColorMode: 'Farbmuster',
      logoColor: 'Logofarbe',
      barTapeColor: 'Lenkerbandfarbe',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Steuerrohrwinkel',
      headTubeLength: 'Steuerrohrlänge',
      seatTubeAngle: 'Sitzrohrwinkel',
      bbDrop: 'Tretlagerabsenkung',
      chainstayLength: 'Kettenstrebe',
      forkOffset: 'Gabelvorlauf',
      seatstayJoinPct: 'Sitzstreben-Ansatz',
      autoRotate: 'Auto-Pedalieren',
      torsoAngle: 'Oberkörperwinkel',
      crankAngle: 'Kurbelwinkel',
      saddleHeight: 'Sattelhöhe',
      saddleSetback: 'Sattelrückversatz',
      spacerHeight: 'Spacer-Höhe',
      stemLength: 'Vorbaulänge',
      stemAngle: 'Vorbauwinkel',
      handleWidth: 'Lenkerbreite',
      handleAngle: 'Lenkerneigung',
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
    hudReach: 'Zadel–shifter bereik',
    hudKneeMax: 'Max. kniehoek',
    hudKneeMin: 'Min. kniehoek (BDP)',
    hudHipMin: 'Min. heuphoek',
    hudKnee: 'Huidige kniehoek',
    hudElbow: 'Elleboogbuiging',
    hudWarning: '⚠️ Overstrekking gedetecteerd',
    save: 'Opsl.',
    tabRider: 'Renner',
    tabFrame: 'Frame',
    tabParts: 'Positie & Delen',
    advRider: 'Geavanceerd (Ledematen)',
    advFrame: 'Geavanceerd (Geometrie)',
    labels: {
      height: 'Lengte',
      inseam: 'Binnenbeenlengte',
      thighLength: 'Dijbeenlengte',
      shinLength: 'Scheenbeenlengte',
      armLength: 'Armlengte',
      upperArmLength: 'Bovenarm',
      forearmLength: 'Onderarm + hand',
      torsoLength: 'Romplengte',
      frameModel: 'Framemodel',
      frameSize: 'Framemaat',
      frameColor: 'Framekleur',
      frameColor2: 'Framekleur 2',
      frameColorMode: 'Kleurpatroon',
      logoColor: 'Logokleur',
      barTapeColor: 'Stuurlintkleur',
      stack: 'Stack',
      reach: 'Reach',
      headTubeAngle: 'Balhoofdhoek',
      headTubeLength: 'Balhoofdbuis',
      seatTubeAngle: 'Zitbuishoek',
      bbDrop: 'BB Drop',
      chainstayLength: 'Achtervork',
      forkOffset: 'Vorksprong',
      seatstayJoinPct: 'Staande achtervork',
      autoRotate: 'Auto-trappen',
      torsoAngle: 'Romphoek',
      crankAngle: 'Crankhoek',
      saddleHeight: 'Zadelhoogte',
      saddleSetback: 'Zadelterugstand',
      spacerHeight: 'Spacerhoogte',
      stemLength: 'Stuurpenlengte',
      stemAngle: 'Stuurpenhoek',
      handleWidth: 'Stuurbreedte',
      handleAngle: 'Stuurhoek',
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
    hudReach: '坐垫-手变距离',
    hudKneeMax: '最大膝角',
    hudKneeMin: '最小膝角 (上止点)',
    hudHipMin: '最小髋角',
    hudKnee: '当前膝角',
    hudElbow: '肘部弯曲角',
    hudWarning: '⚠️ 检测到过度伸展',
    save: '保存',
    tabRider: '骑手体型',
    tabFrame: '车架',
    tabParts: '设定与配件',
    advRider: '高级设定（四肢长度）',
    advFrame: '高级设定（几何参数）',
    labels: {
      height: '身高',
      inseam: '跨高 (Inseam)',
      thighLength: '大腿长',
      shinLength: '小腿长',
      armLength: '臂长',
      upperArmLength: '上臂长',
      forearmLength: '前臂 + 手',
      torsoLength: '躯干长',
      frameModel: '车架型号',
      frameSize: '车架尺码',
      frameColor: '车架颜色',
      frameColor2: '车架颜色 2',
      frameColorMode: '配色方案',
      logoColor: 'Logo 颜色',
      barTapeColor: '把带颜色',
      stack: 'Stack (堆高)',
      reach: 'Reach (前伸)',
      headTubeAngle: '头管角度',
      headTubeLength: '头管长度',
      seatTubeAngle: '立管角度',
      bbDrop: '五通下沉量',
      chainstayLength: '后下叉长',
      forkOffset: '前叉偏移量',
      seatstayJoinPct: '后上叉连接位置',
      autoRotate: '自动踩踏',
      torsoAngle: '躯干角度',
      crankAngle: '曲柄角度',
      saddleHeight: '坐垫高度',
      saddleSetback: '坐垫后移',
      spacerHeight: '垫圈高度',
      stemLength: '把立长度',
      stemAngle: '把立角度',
      handleWidth: '车把宽度',
      handleAngle: '车把角度',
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
    hudReach: '坐墊-變把距離',
    hudKneeMax: '最大膝角',
    hudKneeMin: '最小膝角 (上死點)',
    hudHipMin: '最小髖角',
    hudKnee: '目前膝角',
    hudElbow: '手肘彎曲角',
    hudWarning: '⚠️ 偵測到過度伸展',
    save: '儲存',
    tabRider: '騎士體型',
    tabFrame: '車架',
    tabParts: '設定與零件',
    advRider: '進階設定（四肢長度）',
    advFrame: '進階設定（幾何參數）',
    labels: {
      height: '身高',
      inseam: '跨高 (Inseam)',
      thighLength: '大腿長',
      shinLength: '小腿長',
      armLength: '臂長',
      upperArmLength: '上臂長',
      forearmLength: '前臂 + 手',
      torsoLength: '軀幹長',
      frameModel: '車架型號',
      frameSize: '車架尺寸',
      frameColor: '車架顏色',
      frameColor2: '車架顏色 2',
      frameColorMode: '配色方案',
      logoColor: 'Logo 顏色',
      barTapeColor: '把帶顏色',
      stack: 'Stack (堆高)',
      reach: 'Reach (前伸)',
      headTubeAngle: '頭管角度',
      headTubeLength: '頭管長度',
      seatTubeAngle: '立管角度',
      bbDrop: '五通下沉量',
      chainstayLength: '後下叉長',
      forkOffset: '前叉偏移量',
      seatstayJoinPct: '後上叉接合位置',
      autoRotate: '自動踩踏',
      torsoAngle: '軀幹角度',
      crankAngle: '曲柄角度',
      saddleHeight: '坐墊高度',
      saddleSetback: '坐墊後移',
      spacerHeight: '墊圈高度',
      stemLength: '龍頭長度',
      stemAngle: '龍頭角度',
      handleWidth: '把手寬度',
      handleAngle: '把手角度',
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
    hudReach: '안장-후드 거리',
    hudKneeMax: '최대 무릎 각도',
    hudKneeMin: '최소 무릎 각도 (상사점)',
    hudHipMin: '최소 고관절 각도',
    hudKnee: '현재 무릎 각도',
    hudElbow: '팔꿈치 굽힘',
    hudWarning: '⚠️ 과신전 / 도달 초과 감지',
    save: '저장',
    tabRider: '라이더',
    tabFrame: '프레임',
    tabParts: '포지션 & 파츠',
    advRider: '상세 설정 (신체 치수)',
    advFrame: '상세 설정 (지오메트리)',
    labels: {
      height: '신장',
      inseam: '인심 (Inseam)',
      thighLength: '허벅지 길이',
      shinLength: '종아리 길이',
      armLength: '팔 길이',
      upperArmLength: '상완 길이',
      forearmLength: '전완 + 손',
      torsoLength: '상체 길이',
      frameModel: '프레임 모델',
      frameSize: '프레임 사이즈',
      frameColor: '프레임 색상',
      frameColor2: '프레임 색상 2',
      frameColorMode: '색상 패턴',
      logoColor: '로고 색상',
      barTapeColor: '바테이프 색상',
      stack: '스택 (Stack)',
      reach: '리치 (Reach)',
      headTubeAngle: '헤드 튜브 각도',
      headTubeLength: '헤드 튜브 길이',
      seatTubeAngle: '시트 튜브 각도',
      bbDrop: 'BB 드롭',
      chainstayLength: '체인스테이 길이',
      forkOffset: '포크 오프셋',
      seatstayJoinPct: '시트스테이 접합 위치',
      autoRotate: '자동 페달링',
      torsoAngle: '상체 각도',
      crankAngle: '크랭크 각도',
      saddleHeight: '안장 높이',
      saddleSetback: '안장 셋백',
      spacerHeight: '스페이서 높이',
      stemLength: '스템 길이',
      stemAngle: '스템 각도',
      handleWidth: '핸들바 너비',
      handleAngle: '핸들바 각도',
      gripMode: '그립 위치',
      crankLength: '크랭크 길이',
      rimHeight: '림 높이',
    },
  },
};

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

export function applyLanguage(lang) {
  const t = DICT[lang] || DICT.en;
  document.documentElement.lang = lang in DICT ? lang : 'en';

  setText('.subtitle', t.subtitle);
  setText('#btn-share-url', t.shareUrl);
  setText('.hud-title', t.hudTitle);
  setText('#hud-warning', t.hudWarning);

  const hudLabels = document.querySelectorAll('.hud-row .hud-label');
  const hudKeys = ['hudDrop', 'hudReach', 'hudKneeMax', 'hudKneeMin', 'hudHipMin', 'hudKnee', 'hudElbow'];
  hudKeys.forEach((k, i) => {
    if (hudLabels[i]) hudLabels[i].textContent = t[k];
  });

  document.querySelectorAll('.mem-save-btn').forEach((btn) => {
    btn.textContent = t.save;
  });

  setText('.tab-btn[data-tab="rider"]', t.tabRider);
  setText('.tab-btn[data-tab="frame"]', t.tabFrame);
  setText('.tab-btn[data-tab="parts"]', t.tabParts);

  const advSummaries = document.querySelectorAll('.advanced-settings > summary');
  if (advSummaries[0]) advSummaries[0].textContent = t.advRider;
  if (advSummaries[1]) advSummaries[1].textContent = t.advFrame;

  Object.entries(t.labels).forEach(([id, text]) => setControlLabel(id, text));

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

  const gripOpts = {
    ja: ['ブラケット', '下ハン', '自動（警告時下ハン）'],
    en: ['Hoods', 'Drops', 'Auto (Drops on warning)'],
    fr: ['Cocottes', 'Bas du cintre', 'Auto (Bas si alerte)'],
    it: ['Comandi', 'Presa bassa', 'Auto (Bassa su avviso)'],
    es: ['Manetas', 'Abajo (Drops)', 'Auto (Abajo si aviso)'],
    de: ['Bremsgriffe', 'Unterlenker', 'Auto (Unterlenker bei Warnung)'],
    nl: ['Shifters', 'Onderin (Drops)', 'Auto (Onderin bij waarschuwing)'],
    'zh-CN': ['手变头', '下把位', '自动（警告时下把）'],
    'zh-TW': ['變把頭', '下把位', '自動（警告時下把）'],
    ko: ['후드', '드롭', '자동 (경고 시 드롭)'],
  }[lang] || ['Hoods', 'Drops', 'Auto (Drops on warning)'];
  const gripSel = document.getElementById('inp-gripMode');
  if (gripSel) {
    ['hoods', 'drops', 'auto'].forEach((val, idx) => {
      const opt = gripSel.querySelector(`option[value="${val}"]`);
      if (opt) opt.textContent = gripOpts[idx];
    });
  }

  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang in DICT ? lang : 'en');
  } catch {}
}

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
  if (lang === 'ja') return `${item.label}: ${item.reason}`;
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
  return `${label}: ${deg}${range}`;
}

export function initLanguageSwitcher(onChange = null) {
  const sel = document.getElementById('inp-lang');
  if (!sel) return;
  let initial = 'en';
  const gripOpts = {
    ja: ['ブラケット', '下ハン', '自動（警告時下ハン）'],
    en: ['Hoods', 'Drops', 'Auto (Drops on warning)'],
    fr: ['Cocottes', 'Bas du cintre', 'Auto (Bas si alerte)'],
    it: ['Comandi', 'Presa bassa', 'Auto (Bassa su avviso)'],
    es: ['Manetas', 'Abajo (Drops)', 'Auto (Abajo si aviso)'],
    de: ['Bremsgriffe', 'Unterlenker', 'Auto (Unterlenker bei Warnung)'],
    nl: ['Shifters', 'Onderin (Drops)', 'Auto (Onderin bij waarschuwing)'],
    'zh-CN': ['手变头', '下把位', '自动（警告时下把）'],
    'zh-TW': ['變把頭', '下把位', '自動（警告時下把）'],
    ko: ['후드', '드롭', '자동 (경고 시 드롭)'],
  }[lang] || ['Hoods', 'Drops', 'Auto (Drops on warning)'];
  const gripSel = document.getElementById('inp-gripMode');
  if (gripSel) {
    ['hoods', 'drops', 'auto'].forEach((val, idx) => {
      const opt = gripSel.querySelector(`option[value="${val}"]`);
      if (opt) opt.textContent = gripOpts[idx];
    });
  }

  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && saved in DICT) initial = saved;
  } catch {}
  sel.value = initial;
  applyLanguage(initial);
  sel.addEventListener('change', (e) => {
    applyLanguage(e.target.value);
    if (onChange) onChange(e.target.value);
  });
}
