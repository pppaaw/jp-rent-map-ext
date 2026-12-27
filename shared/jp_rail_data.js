(() => {
  "use strict";

  // Built-in core Japanese subway & commuter rail graph for instant, 0ms, outage-proof routing
  // Clearly separates JR stations (e.g. JR 札幌) from Municipal Subway stations (e.g. 地下鉄 さっぽろ)
  // Format per line: { id, nameJa, nameEn, color, system: "subway"|"jr"|"rail", avgStopMin, stops: [[code, nameJa, nameEn, lat, lon], ...] }

  const LINES = [
    // ================= SAPPORO =================
    {
      id: "sap-namboku",
      nameJa: "札幌市営地下鉄 南北線",
      nameEn: "Sapporo Subway Namboku Line",
      color: "#008800",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["N01", "地下鉄 麻生", "Subway Asabu", 43.1084, 141.3384],
        ["N02", "地下鉄 北34条", "Subway Kita-34-Jo", 43.1002, 141.3421],
        ["N03", "地下鉄 北24条", "Subway Kita-24-Jo", 43.0895, 141.3448],
        ["N04", "地下鉄 北18条", "Subway Kita-18-Jo", 43.0816, 141.3468],
        ["N05", "地下鉄 北12条", "Subway Kita-12-Jo", 43.0748, 141.3485],
        ["N06", "地下鉄 さっぽろ", "Subway Sapporo", 43.0660, 141.3507],
        ["N07", "地下鉄 大通", "Subway Odori", 43.0603, 141.3522],
        ["N08", "地下鉄 すすきの", "Subway Susukino", 43.0554, 141.3534],
        ["N09", "地下鉄 中島公園", "Subway Nakajima-Koen", 43.0483, 141.3552],
        ["N10", "地下鉄 幌平橋", "Subway Horohirabashi", 43.0402, 141.3560],
        ["N11", "地下鉄 中の島", "Subway Nakanoshima", 43.0375, 141.3612],
        ["N12", "地下鉄 平岸", "Subway Hiragishi", 43.0346, 141.3683],
        ["N13", "地下鉄 南平岸", "Subway Minami-Hiragishi", 43.0265, 141.3713],
        ["N14", "地下鉄 澄川", "Subway Sumikawa", 43.0172, 141.3674],
        ["N15", "地下鉄 自衛隊前", "Subway Jieitai-Mae", 43.0063, 141.3648],
        ["N16", "地下鉄 真駒内", "Subway Makomanai", 42.9912, 141.3585],
      ],
    },
    {
      id: "sap-tozai",
      nameJa: "札幌市営地下鉄 東西線",
      nameEn: "Sapporo Subway Tozai Line",
      color: "#ff7f00",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["T01", "地下鉄 宮の沢", "Subway Miyanosawa", 43.0896, 141.2770],
        ["T02", "地下鉄 発寒南", "Subway Hassamu-Minami", 43.0815, 141.2886],
        ["T03", "地下鉄 琴似", "Subway Kotoni", 43.0746, 141.3016],
        ["T04", "地下鉄 二十四軒", "Subway Nijuyonken", 43.0688, 141.3105],
        ["T05", "地下鉄 西28丁目", "Subway Nishi-28-Chome", 43.0616, 141.3156],
        ["T06", "地下鉄 円山公園", "Subway Maruyama-Koen", 43.0558, 141.3186],
        ["T07", "地下鉄 西18丁目", "Subway Nishi-18-Chome", 43.0574, 141.3304],
        ["T08", "地下鉄 西11丁目", "Subway Nishi-11-Chome", 43.0588, 141.3413],
        ["T09", "地下鉄 大通", "Subway Odori", 43.0603, 141.3522],
        ["T10", "地下鉄 バスセンター前", "Subway Bus Center-Mae", 43.0611, 141.3612],
        ["T11", "地下鉄 菊水", "Subway Kikusui", 43.0566, 141.3736],
        ["T12", "地下鉄 東札幌", "Subway Higashi-Sapporo", 43.0512, 141.3849],
        ["T13", "地下鉄 白石", "Subway Shiroishi", 43.0462, 141.3961],
        ["T14", "地下鉄 南郷7丁目", "Subway Nango-7-Chome", 43.0408, 141.4106],
        ["T15", "地下鉄 南郷13丁目", "Subway Nango-13-Chome", 43.0355, 141.4222],
        ["T16", "地下鉄 南郷18丁目", "Subway Nango-18-Chome", 43.0306, 141.4342],
        ["T17", "地下鉄 大谷地", "Subway Oyachi", 43.0280, 141.4519],
        ["T18", "地下鉄 ひばりが丘", "Subway Hibarigaoka", 43.0322, 141.4638],
        ["T19", "地下鉄 新さっぽろ", "Subway Shin-Sapporo", 43.0385, 141.4725],
      ],
    },
    {
      id: "sap-toho",
      nameJa: "札幌市営地下鉄 東豊線",
      nameEn: "Sapporo Subway Toho Line",
      color: "#0070c0",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["H01", "地下鉄 栄町", "Subway Sakaemachi", 43.1127, 141.3672],
        ["H02", "地下鉄 新道東", "Subway Shindo-Higashi", 43.1045, 141.3693],
        ["H03", "地下鉄 元町", "Subway Motomachi", 43.0942, 141.3712],
        ["H04", "地下鉄 環状通東", "Subway Kanjo-Dori-Higashi", 43.0847, 141.3737],
        ["H05", "地下鉄 東区役所前", "Subway Higashi-Kuyakusho-Mae", 43.0772, 141.3652],
        ["H06", "地下鉄 北13条東", "Subway Kita-13-Jo-Higashi", 43.0757, 141.3552],
        ["H07", "地下鉄 さっぽろ", "Subway Sapporo", 43.0664, 141.3532],
        ["H08", "地下鉄 大通", "Subway Odori", 43.0604, 141.3547],
        ["H09", "地下鉄 豊水すすきの", "Subway Hosui-Susukino", 43.0554, 141.3563],
        ["H10", "地下鉄 学園前", "Subway Gakuen-Mae", 43.0467, 141.3688],
        ["H11", "地下鉄 豊平公園", "Subway Toyohira-Koen", 43.0422, 141.3775],
        ["H12", "地下鉄 美園", "Subway Misono", 43.0355, 141.3854],
        ["H13", "地下鉄 月寒中央", "Subway Tsukisamu-Chuo", 43.0315, 141.3965],
        ["H14", "地下鉄 福住", "Subway Fukuzumi", 43.0211, 141.4032],
      ],
    },
    {
      id: "sap-jr-hakodate",
      nameJa: "JR函館本線・千歳線",
      nameEn: "JR Hakodate / Chitose Line",
      color: "#0369a1",
      system: "jr",
      avgStopMin: 3.0,
      stops: [
        ["JR-S05", "JR 手稲", "JR Teine", 43.1202, 141.2439],
        ["JR-S03", "JR 琴似", "JR Kotoni", 43.0815, 141.3075],
        ["JR-S02", "JR 桑園", "JR Soen", 43.0708, 141.3316],
        ["JR-01", "JR 札幌", "JR Sapporo", 43.0687, 141.3508],
        ["JR-H02", "JR 苗穂", "JR Naebo", 43.0688, 141.3777],
        ["JR-H03", "JR 白石", "JR Shiroishi", 43.0548, 141.4136],
        ["JR-H05", "JR 新札幌", "JR Shin-Sapporo", 43.0387, 141.4737],
      ],
    },
    {
      id: "sap-jr-gakuen",
      nameJa: "JR学園都市線（札沼線）",
      nameEn: "JR Gakuentoshi Line",
      color: "#16a34a",
      system: "jr",
      avgStopMin: 2.5,
      stops: [
        ["JR-01", "JR 札幌", "JR Sapporo", 43.0687, 141.3508],
        ["JR-S02", "JR 桑園", "JR Soen", 43.0708, 141.3316],
        ["JR-G03", "JR 八軒", "JR Hachiken", 43.0867, 141.3193],
        ["JR-G04", "JR 新川", "JR Shinkawa", 43.0968, 141.3292],
        ["JR-G05", "JR 新琴似", "JR Shin-Kotoni", 43.1112, 141.3338],
      ],
    },

    // ================= TOKYO =================
    {
      id: "tyo-marunouchi",
      nameJa: "東京メトロ 丸ノ内線",
      nameEn: "Tokyo Metro Marunouchi Line",
      color: "#f62e36",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["M25", "地下鉄 池袋", "Subway Ikebukuro", 35.7295, 139.7109],
        ["M24", "地下鉄 新大塚", "Subway Shin-Otsuka", 35.7261, 139.7298],
        ["M23", "地下鉄 茗荷谷", "Subway Myogadani", 35.7172, 139.7369],
        ["M22", "地下鉄 後楽園", "Subway Korakuen", 35.7079, 139.7519],
        ["M21", "地下鉄 本郷三丁目", "Subway Hongo-Sanchome", 35.7067, 139.7599],
        ["M20", "地下鉄 御茶ノ水", "Subway Ochanomizu", 35.7007, 139.7641],
        ["M19", "地下鉄 淡路町", "Subway Awajicho", 35.6949, 139.7675],
        ["M18", "地下鉄 大手町", "Subway Otemachi", 35.6848, 139.7661],
        ["M17", "地下鉄 東京", "Subway Tokyo", 35.6812, 139.7649],
        ["M16", "地下鉄 銀座", "Subway Ginza", 35.6719, 139.7639],
        ["M15", "地下鉄 霞ケ関", "Subway Kasumigaseki", 35.6739, 139.7511],
        ["M14", "地下鉄 国会議事堂前", "Subway Kokkai-Gijidomae", 35.6748, 139.7453],
        ["M13", "地下鉄 赤坂見附", "Subway Akasaka-Mitsuke", 35.6770, 139.7370],
        ["M12", "地下鉄 四ツ谷", "Subway Yotsuya", 35.6860, 139.7302],
        ["M11", "地下鉄 四谷三丁目", "Subway Yotsuya-Sanchome", 35.6879, 139.7201],
        ["M10", "地下鉄 新宿御苑前", "Subway Shinjuku-Gyoemmae", 35.6885, 139.7107],
        ["M09", "地下鉄 新宿三丁目", "Subway Shinjuku-Sanchome", 35.6908, 139.7046],
        ["M08", "地下鉄 新宿", "Subway Shinjuku", 35.6924, 139.7005],
        ["M07", "地下鉄 西新宿", "Subway Nishi-Shinjuku", 35.6945, 139.6927],
        ["M06", "地下鉄 中野坂上", "Subway Nakano-Sakaue", 35.6970, 139.6825],
      ],
    },
    {
      id: "tyo-namboku",
      nameJa: "東京メトロ 南北線",
      nameEn: "Tokyo Metro Namboku Line",
      color: "#00ac9b",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["TN16", "地下鉄 王子", "Subway Oji", 35.7528, 139.7382],
        ["TN15", "地下鉄 西ケ原", "Subway Nishigahara", 35.7459, 139.7422],
        ["TN14", "地下鉄 駒込", "Subway Komagome", 35.7365, 139.7469],
        ["TN13", "地下鉄 本駒込", "Subway Hon-Komagome", 35.7246, 139.7538],
        ["TN12", "地下鉄 東大前", "Subway Todaimae", 35.7179, 139.7577],
        ["TN11", "地下鉄 後楽園", "Subway Korakuen", 35.7079, 139.7519],
        ["TN10", "地下鉄 飯田橋", "Subway Iidabashi", 35.7021, 139.7450],
        ["TN09", "地下鉄 市ケ谷", "Subway Ichigaya", 35.6911, 139.7356],
        ["TN08", "地下鉄 四ツ谷", "Subway Yotsuya", 35.6860, 139.7302],
        ["TN07", "地下鉄 永田町", "Subway Nagatacho", 35.6787, 139.7402],
        ["TN06", "地下鉄 溜池山王", "Subway Tameike-Sanno", 35.6725, 139.7414],
        ["TN05", "地下鉄 六本木一丁目", "Subway Roppongi-Itchome", 35.6656, 139.7390],
        ["TN04", "地下鉄 麻布十番", "Subway Azabu-Juban", 35.6548, 139.7369],
        ["TN01", "地下鉄 目黒", "Subway Meguro", 35.6340, 139.7158],
      ],
    },
    {
      id: "tyo-chiyoda",
      nameJa: "東京メトロ 千代田線",
      nameEn: "Tokyo Metro Chiyoda Line",
      color: "#00bb85",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["C18", "地下鉄 北千住", "Subway Kita-Senju", 35.7495, 139.8049],
        ["C16", "地下鉄 西日暮里", "Subway Nishi-Nippori", 35.7321, 139.7668],
        ["C15", "地下鉄 千駄木", "Subway Sendagi", 35.7254, 139.7633],
        ["C14", "地下鉄 根津", "Subway Nezu", 35.7172, 139.7657],
        ["C13", "地下鉄 湯島", "Subway Yushima", 35.7077, 139.7699],
        ["C12", "地下鉄 新御茶ノ水", "Subway Shin-Ochanomizu", 35.6970, 139.7659],
        ["C11", "地下鉄 大手町", "Subway Otemachi", 35.6848, 139.7661],
        ["C09", "地下鉄 日比谷", "Subway Hibiya", 35.6750, 139.7597],
        ["C08", "地下鉄 霞ケ関", "Subway Kasumigaseki", 35.6739, 139.7511],
        ["C06", "地下鉄 赤坂", "Subway Akasaka", 35.6722, 139.7363],
        ["C04", "地下鉄 表参道", "Subway Omotesando", 35.6652, 139.7123],
        ["C03", "地下鉄 明治神宮前", "Subway Meiji-Jingumae", 35.6685, 139.7052],
        ["C01", "地下鉄 代々木上原", "Subway Yoyogi-Uehara", 35.6690, 139.6798],
      ],
    },
    {
      id: "tyo-oedo",
      nameJa: "都営大江戸線",
      nameEn: "Toei Oedo Line",
      color: "#b6007a",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["E01", "地下鉄 新宿西口", "Subway Shinjuku-Nishiguchi", 35.6934, 139.6990],
        ["E02", "地下鉄 東新宿", "Subway Higashi-Shinjuku", 35.6977, 139.7076],
        ["E05", "地下鉄 牛込神楽坂", "Subway Ushigome-Kagurazaka", 35.7014, 139.7351],
        ["E06", "地下鉄 飯田橋", "Subway Iidabashi", 35.7021, 139.7450],
        ["E07", "地下鉄 春日", "Subway Kasuga", 35.7082, 139.7536],
        ["E08", "地下鉄 本郷三丁目", "Subway Hongo-Sanchome", 35.7067, 139.7599],
        ["E09", "地下鉄 上野御徒町", "Subway Ueno-Okachimachi", 35.7077, 139.7734],
        ["E12", "地下鉄 両国", "Subway Ryogoku", 35.6967, 139.7963],
        ["E23", "地下鉄 六本木", "Subway Roppongi", 35.6640, 139.7314],
        ["E27", "地下鉄 新宿", "Subway Shinjuku", 35.6889, 139.6989],
      ],
    },
    {
      id: "tyo-mita",
      nameJa: "都営三田線",
      nameEn: "Toei Mita Line",
      color: "#0079c2",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["I15", "地下鉄 巣鴨", "Subway Sugamo", 35.7335, 139.7393],
        ["I14", "地下鉄 千石", "Subway Sengoku", 35.7279, 139.7448],
        ["I13", "地下鉄 白山", "Subway Hakusan", 35.7216, 139.7521],
        ["I12", "地下鉄 春日", "Subway Kasuga", 35.7082, 139.7536],
        ["I11", "地下鉄 水道橋", "Subway Suidobashi", 35.7020, 139.7535],
        ["I10", "地下鉄 神保町", "Subway Jimbocho", 35.6959, 139.7576],
        ["I09", "地下鉄 大手町", "Subway Otemachi", 35.6848, 139.7661],
        ["I08", "地下鉄 日比谷", "Subway Hibiya", 35.6750, 139.7597],
        ["I04", "地下鉄 三田", "Subway Mita", 35.6481, 139.7488],
        ["I01", "地下鉄 目黒", "Subway Meguro", 35.6340, 139.7158],
      ],
    },
    {
      id: "tyo-yamanote",
      nameJa: "JR山手線",
      nameEn: "JR Yamanote Line",
      color: "#80c241",
      system: "jr",
      avgStopMin: 2.2,
      stops: [
        ["JY01", "JR 東京", "JR Tokyo", 35.6812, 139.7671],
        ["JY02", "JR 神田", "JR Kanda", 35.6917, 139.7709],
        ["JY03", "JR 秋葉原", "JR Akihabara", 35.6984, 139.7731],
        ["JY04", "JR 御徒町", "JR Okachimachi", 35.7074, 139.7747],
        ["JY05", "JR 上野", "JR Ueno", 35.7141, 139.7774],
        ["JY07", "JR 日暮里", "JR Nippori", 35.7278, 139.7710],
        ["JY08", "JR 西日暮里", "JR Nishi-Nippori", 35.7321, 139.7668],
        ["JY09", "JR 田端", "JR Tabata", 35.7381, 139.7609],
        ["JY10", "JR 駒込", "JR Komagome", 35.7365, 139.7469],
        ["JY11", "JR 巣鴨", "JR Sugamo", 35.7335, 139.7393],
        ["JY12", "JR 大塚", "JR Otsuka", 35.7314, 139.7287],
        ["JY13", "JR 池袋", "JR Ikebukuro", 35.7295, 139.7109],
        ["JY15", "JR 高田馬場", "JR Takadanobaba", 35.7123, 139.7038],
        ["JY17", "JR 新宿", "JR Shinjuku", 35.6896, 139.7006],
        ["JY19", "JR 原宿", "JR Harajuku", 35.6702, 139.7027],
        ["JY20", "JR 渋谷", "JR Shibuya", 35.6580, 139.7016],
        ["JY21", "JR 恵比寿", "JR Ebisu", 35.6467, 139.7101],
        ["JY22", "JR 目黒", "JR Meguro", 35.6340, 139.7158],
        ["JY25", "JR 品川", "JR Shinagawa", 35.6285, 139.7388],
        ["JY27", "JR 田町", "JR Tamachi", 35.6457, 139.7476],
        ["JY29", "JR 新橋", "JR Shimbashi", 35.6664, 139.7583],
        ["JY01", "JR 東京", "JR Tokyo", 35.6812, 139.7671],
      ],
    },

    // ================= OSAKA =================
    {
      id: "osa-midosuji",
      nameJa: "Osaka Metro 御堂筋線",
      nameEn: "Osaka Metro Midosuji Line",
      color: "#e5171f",
      system: "subway",
      avgStopMin: 2.0,
      stops: [
        ["OM11", "地下鉄 江坂", "Subway Esaka", 34.7586, 135.4969],
        ["OM13", "地下鉄 新大阪", "Subway Shin-Osaka", 34.7335, 135.5003],
        ["OM16", "地下鉄 梅田", "Subway Umeda", 34.7025, 135.4991],
        ["OM17", "地下鉄 淀屋橋", "Subway Yodoyabashi", 34.6924, 135.5010],
        ["OM18", "地下鉄 本町", "Subway Hommachi", 34.6820, 135.5005],
        ["OM19", "地下鉄 心斎橋", "Subway Shinsaibashi", 34.6750, 135.5004],
        ["OM20", "地下鉄 なんば", "Subway Namba", 34.6666, 135.5005],
        ["OM23", "地下鉄 天王寺", "Subway Tennoji", 34.6476, 135.5133],
      ],
    },
  ];

  // Explicit pedestrian transfer links between nearby distinct stations (e.g., JR 札幌 <-> 地下鉄 さっぽろ)
  const TRANSFERS = [
    ["JR-01", "N06", 4],
    ["JR-01", "H07", 4],
    ["N06", "H07", 3],
    ["N07", "T09", 2],
    ["N07", "H08", 3],
    ["T09", "H08", 3],
    ["JR-H05", "T19", 3],
    ["M22", "TN11", 2],
    ["M22", "E07", 3],
    ["TN11", "E07", 3],
    ["E07", "I12", 2],
    ["M21", "E08", 3],
    ["M18", "C11", 3],
    ["M18", "I09", 3],
    ["C11", "I09", 3],
    ["M17", "JY01", 3],
    ["M08", "JY17", 3],
    ["M08", "E01", 3],
    ["JY17", "E01", 3],
    ["JY17", "E27", 3],
    ["TN14", "JY10", 2],
    ["I15", "JY11", 2],
    ["M25", "JY13", 3],
    ["C16", "JY08", 2],
    ["TN01", "I01", 2],
    ["TN01", "JY22", 3],
    ["TN10", "E06", 3],
    ["M12", "TN08", 3],
    ["C09", "I08", 2],
    ["M15", "C08", 3],
  ];

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  // Build adjacency graph once
  const NODES = new Map(); // nodeKey = `${lineId}:${code}`
  const CODE_TO_KEYS = new Map();
  const ADJ = new Map();

  function addEdge(from, to, weightMin, edgeMeta) {
    if (!ADJ.has(from)) ADJ.set(from, []);
    ADJ.get(from).push({ to, weightMin, ...edgeMeta });
  }

  for (const line of LINES) {
    for (let i = 0; i < line.stops.length; i++) {
      const [code, nameJa, nameEn, lat, lon] = line.stops[i];
      const key = `${line.id}:${code}`;
      if (!NODES.has(key)) {
        NODES.set(key, { key, code, lineId: line.id, line, nameJa, nameEn, lat, lon });
        if (!CODE_TO_KEYS.has(code)) CODE_TO_KEYS.set(code, []);
        CODE_TO_KEYS.get(code).push(key);
      }
      if (i > 0) {
        const prevKey = `${line.id}:${line.stops[i - 1][0]}`;
        const prevNode = NODES.get(prevKey);
        const distM = haversineMeters(prevNode.lat, prevNode.lon, lat, lon);
        const rideMin = Math.max(1.5, line.avgStopMin);
        addEdge(prevKey, key, rideMin, { type: "ride", line, distM });
        addEdge(key, prevKey, rideMin, { type: "ride", line, distM });
      }
    }
  }

  // Add explicit transfer edges + same-code transfer edges
  for (const [codeA, codeB, mins] of TRANSFERS) {
    const keysA = CODE_TO_KEYS.get(codeA) || [];
    const keysB = CODE_TO_KEYS.get(codeB) || [];
    for (const ka of keysA) {
      for (const kb of keysB) {
        if (ka === kb) continue;
        const na = NODES.get(ka);
        const nb = NODES.get(kb);
        const distM = haversineMeters(na.lat, na.lon, nb.lat, nb.lon);
        addEdge(ka, kb, mins + 3, { type: "transfer", distM });
        addEdge(kb, ka, mins + 3, { type: "transfer", distM });
      }
    }
  }

  // Solve shortest transit path with Dijkstra between origin & dest if inside supported metro areas
  function solveOfflineTransit(origin, dest) {
    const MAX_WALK_M = 1800;
    const origCandidates = [];
    const destCandidates = [];

    for (const node of NODES.values()) {
      const dO = haversineMeters(origin.lat, origin.lon, node.lat, node.lon);
      if (dO <= MAX_WALK_M) origCandidates.push({ node, distM: dO });
      const dD = haversineMeters(dest.lat, dest.lon, node.lat, node.lon);
      if (dD <= MAX_WALK_M) destCandidates.push({ node, distM: dD });
    }

    if (!origCandidates.length || !destCandidates.length) return null;

    // Dijkstra from virtual START -> all origin stations -> graph -> virtual END
    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    const pq = [];

    const push = (id, cost) => {
      pq.push({ id, cost });
    };

    for (const c of origCandidates) {
      // Walk to boarding station + 3.5 min average train wait
      const walkMin = (c.distM * 1.22) / 78 + 3.5;
      dist.set(c.node.key, walkMin);
      prev.set(c.node.key, { from: "START", type: "walk_start", distM: c.distM });
      push(c.node.key, walkMin);
    }

    const destLookup = new Map(destCandidates.map((c) => [c.node.key, c.distM]));

    while (pq.length > 0) {
      // Pop smallest cost
      let bestIdx = 0;
      for (let i = 1; i < pq.length; i++) {
        if (pq[i].cost < pq[bestIdx].cost) bestIdx = i;
      }
      const { id, cost } = pq.splice(bestIdx, 1)[0];
      if (visited.has(id)) continue;
      visited.add(id);

      if (id === "END") break;

      // Option to alight here and walk to destination
      if (destLookup.has(id)) {
        const dEnd = destLookup.get(id);
        const total = cost + (dEnd * 1.22) / 78;
        if (total < (dist.get("END") ?? Infinity)) {
          dist.set("END", total);
          prev.set("END", { from: id, type: "walk_end", distM: dEnd });
          push("END", total);
        }
      }

      for (const edge of ADJ.get(id) || []) {
        if (visited.has(edge.to)) continue;
        const nextCost = cost + edge.weightMin;
        if (nextCost < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, nextCost);
          prev.set(edge.to, { from: id, ...edge });
          push(edge.to, nextCost);
        }
      }
    }

    if (!dist.has("END")) return null;

    // Reconstruct path
    const pathEdges = [];
    let cur = "END";
    while (cur && cur !== "START") {
      const step = prev.get(cur);
      if (!step) break;
      pathEdges.push({ to: cur, ...step });
      cur = step.from;
    }
    pathEdges.reverse();

    // Group consecutive ride edges by line
    const rideLegs = [];
    let currentLeg = null;
    for (const e of pathEdges) {
      if (e.type === "ride") {
        const fromNode = NODES.get(e.from);
        const toNode = NODES.get(e.to);
        if (!currentLeg || currentLeg.line.id !== e.line.id) {
          currentLeg = {
            line: e.line,
            nodes: [fromNode, toNode],
            rideMin: e.weightMin,
            distM: e.distM,
          };
          rideLegs.push(currentLeg);
        } else {
          currentLeg.nodes.push(toNode);
          currentLeg.rideMin += e.weightMin;
          currentLeg.distM += e.distM;
        }
      } else {
        currentLeg = null;
      }
    }

    if (rideLegs.length === 0) return null;

    const boardNode = rideLegs[0].nodes[0];
    const alightNode = rideLegs[rideLegs.length - 1].nodes[rideLegs[rideLegs.length - 1].nodes.length - 1];

    return {
      totalEstMin: Math.round(dist.get("END")),
      boardNode,
      alightNode,
      rideLegs,
      transfers: Math.max(0, rideLegs.length - 1),
    };
  }

  globalThis.JRM_JP_RAIL = {
    LINES,
    solveOfflineTransit,
  };
})();
