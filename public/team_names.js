// team_names.js
// チーム名・大会名の日本語表記（画面の app.js・performance.js と、生成スクリプトの site_dicts.js の両方が使う、ただ1つの表）。
// チーム名を足すときはここだけ直す。左は API の表記と完全に一致させる。載っていない名前は API の表記のまま出る。
// ブラウザでは <script src="team_names.js">（app.js より前）、Node では require で読む。

var TEAM_NAMES_JA = {
    "Arsenal": "アーセナル", "Aston Villa": "アストン・ヴィラ", "Bournemouth": "ボーンマス", "Brentford": "ブレントフォード",
    "Brighton": "ブライトン", "Chelsea": "チェルシー", "Crystal Palace": "クリスタル・パレス", "Everton": "エヴァートン",
    "Fulham": "フラム", "Ipswich": "イプスウィッチ", "Leicester": "レスター", "Liverpool": "リヴァプール",
    "Manchester City": "マンチェスター・C", "Manchester United": "マンチェスター・U", "Newcastle": "ニューカッスル", "Nottingham Forest": "N・フォレスト",
    "Tottenham": "トッテナム", "West Ham": "ウェストハム", "Wolves": "ウルヴズ", "Blackburn": "ブラックバーン",
    "Burnley": "バーンリー", "Coventry": "コヴェントリー", "Derby": "ダービー", "Leeds": "リーズ",
    "Luton": "ルートン", "Middlesbrough": "ミドルズブラ", "Millwall": "ミルウォール", "Norwich": "ノリッジ",
    "Oxford": "オックスフォード", "Plymouth": "プリマス", "Portsmouth": "ポーツマス", "Preston": "プレストン",
    "QPR": "QPR", "Sheffield Utd": "シェフィールド・U", "Sheffield Wed": "シェフィールド・W", "Stoke City": "ストーク",
    "Sunderland": "サンダーランド", "Swansea": "スウォンジー", "Watford": "ワトフォード", "West Brom": "WBA",
    "Bristol City": "ブリストル・C", "Hull City": "ハル・シティ", "Southampton": "サウサンプトン", "Cardiff": "カーディフ",
    "Birmingham": "バーミンガム", "Alaves": "アラベス", "Athletic Club": "ビルバオ", "Atletico Madrid": "アトレティコ",
    "Barcelona": "バルセロナ", "Celta Vigo": "セルタ", "Espanyol": "エスパニョール", "Getafe": "ヘタフェ",
    "Girona": "ジローナ", "Las Palmas": "ラス・パルマス", "Leganes": "レガネス", "Mallorca": "マジョルカ",
    "Osasuna": "オサスナ", "Rayo Vallecano": "ラージョ", "Real Betis": "ベティス", "Real Madrid": "レアル・マドリード",
    "Real Sociedad": "レアル・ソシエダ", "Sevilla": "セビージャ", "Valencia": "バレンシア", "Valladolid": "バジャドリード",
    "Villarreal": "ビジャレアル", "oviedo": "オビエド", "Bayern München": "バイエルン", "Borussia Dortmund": "ドルトムント",
    "FC Schalke 04": "シャルケ", "RB Leipzig": "ライプツィヒ", "VfB Stuttgart": "シュトゥットガルト", "1899 Hoffenheim": "ホッフェンハイム",
    "Bayer Leverkusen": "レヴァークーゼン", "Eintracht Frankfurt": "フランクフルト", "SC Freiburg": "フライブルク", "FC Augsburg": "アウクスブルク",
    "FSV Mainz 05": "マインツ", "Borussia Mönchengladbach": "ボルシアMG", "Werder Bremen": "ブレーメン", "Union Berlin": "ウニオン・ベルリン",
    "FC Koln": "ケルン", "Hamburger SV": "ハンブルガーSV", "FC St. Pauli": "ザンクトパウリ", "VfL Wolfsburg": "ヴォルフスブルク",
    "1. FC Heidenheim": "ハイデンハイム", "VfL Bochum": "ボーフム", "Fortuna Dusseldorf": "デュッセルドルフ", "Darmstadt 98": "ダルムシュタット",
    "Atalanta": "アタランタ", "Bologna": "ボローニャ", "Cagliari": "カリアリ", "Como": "コモ",
    "Empoli": "エンポリ", "Fiorentina": "フィオレンティーナ", "Genoa": "ジェノア", "Inter": "インテル",
    "Juventus": "ユヴェントス", "Lazio": "ラツィオ", "Lecce": "レッチェ", "AC Milan": "ミラン",
    "Monza": "モンツァ", "Napoli": "ナポリ", "Parma": "パルマ", "AS Roma": "ローマ",
    "Torino": "トリノ", "Udinese": "ウディネーゼ", "Venezia": "ヴェネツィア", "Hellas Verona": "ヴェローナ",
    "Angers": "アンジェ", "Auxerre": "オセール", "Stade Brestois 29": "ブレスト", "Le Havre": "ル・アーヴル",
    "Lens": "ランス", "Lille": "リール", "Lyon": "リヨン", "Marseille": "マルセイユ",
    "Monaco": "モナコ", "Montpellier": "モンペリエ", "Nantes": "ナント", "Nice": "ニース",
    "Paris Saint Germain": "パリSG", "Reims": "スタッド・ランス", "Rennes": "レンヌ", "Saint Etienne": "サンテティエンヌ",
    "Strasbourg": "ストラスブール", "Toulouse": "トゥールーズ", "Metz": "メス", "SL Benfica": "ベンフィカ",
    "Boavista FC": "ボアヴィスタ", "SC Braga": "ブラガ", "Casa Pia": "カーザ・ピア", "Estoril": "エストリル",
    "CF Estrela da Amadora": "エストレラ", "FC Famalicão": "ファマリカン", "SC Farense": "ファレンセ", "FC Porto": "ポルト",
    "Gil Vicente": "ジル・ヴィセンテ", "Moreirense FC": "モレイレンセ", "CD Nacional": "ナシオナル", "Rio Ave": "リオ・アヴェ",
    "CD Santa Clara": "サンタ・クララ", "Sporting CP": "スポルティング", "Vitória SC": "ヴィトーリア", "AVS Futebol SAD": "AVS",
    "FC Arouca": "アロウカ", "AFC Ajax": "アヤックス", "Almere City FC": "アルメレ・シティ", "AZ Alkmaar": "AZ",
    "Feyenoord": "フェイエノールト", "Fortuna Sittard": "フォルトゥナ", "GO Ahead Eagles": "ゴー・アヘッド", "FC Groningen": "フローニンゲン",
    "Heerenveen": "ヘーレンフェーン", "Heracles": "ヘラクレス", "NAC Breda": "NAC", "NEC Nijmegen": "NEC",
    "PEC Zwolle": "ズヴォレ", "PSV": "PSV", "Waalwijk": "RKC", "Sparta Rotterdam": "スパルタ",
    "Twente": "トゥウェンテ", "FC Utrecht": "ユトレヒト", "Willem II": "ヴィレムII", "Anderlecht": "アンデルレヒト",
    "Antwerp": "アントワープ", "Cercle Brugge KSV": "セルクル・ブルッヘ", "Sporting du Pays de Charleroi": "シャルルロワ", "Club Brugge KV": "クラブ・ブルッヘ",
    "Dender": "デンデル", "Genk": "ヘンク", "Gent": "ヘント", "KV Kortrijk": "コルトレイク",
    "KV Mechelen": "メヘレン", "Oud-Heverlee Leuven": "OHルーヴェン", "St. Truiden": "シント＝トロイデン", "Standard de Liège": "S・リエージュ",
    "Royale Union Saint-Gilloise": "サン＝ジロワーズ", "KVC Westerlo": "ウェステルロー", "SV Zulte Waregem": "ズルテ・ワレヘム", "Albirex Niigata": "新潟",
    "Avispa Fukuoka": "福岡", "Cerezo Osaka": "C大阪", "Consadole Sapporo": "札幌", "FC Tokyo": "FC東京",
    "Gamba Osaka": "G大阪", "Jubilo Iwata": "磐田", "Kashima": "鹿島", "Kashiwa Reysol": "柏",
    "Kawasaki Frontale": "川崎F", "Kyoto Sanga": "京都", "Machida Zelvia": "町田", "Nagoya Grampus": "名古屋",
    "Sagan Tosu": "鳥栖", "Sanfrecce Hiroshima": "広島", "Shonan Bellmare": "湘南", "Tokyo Verdy": "東京V",
    "Urawa Red Diamonds": "浦和", "Vissel Kobe": "神戸", "Yokohama F. Marinos": "横浜FM", "Celtic": "セルティック",
    "1. FC Köln": "ケルン", "OH Leuven": "OHルーヴェン", "Kortrijk": "コルトレイク", "Arouca": "アロウカ",
    "Bolton": "ボルトン", "Hannover 96": "ハノーファー", "SV Darmstadt 98": "ダルムシュタット", "SpVgg Greuther Fürth": "グロイター・フュルト",
    "Holstein Kiel": "キール", "Bolton Wanderers": "ボルトン", "PSV Eindhoven": "PSV", "Union St. Gilloise": "サン＝ジロワーズ",
    "Charleroi": "シャルルロワ", "Hannover": "ハノーファー", "Greuther Fürth": "グロイター・フュルト", "Karlsruher SC": "カールスルーエ",
    // イングランド（2026-12-16 追加）
    "Charlton": "チャールトン", "Lincoln": "リンカーン", "Wrexham": "レクサム", "Sheffield Wednesday": "シェフィールド・W",
    "Walsall": "ウォルソール", "Notts County": "ノッツ・カウンティ", "Burton Albion": "バートン・アルビオン", "Oldham": "オールダム",
    "Colchester": "コルチェスター", "Bradford": "ブラッドフォード",
    // スペイン（2026-12-16 追加）
    "Racing Santander": "ラシン・サンタンデール", "Levante": "レバンテ", "Deportivo La Coruna": "デポルティーボ", "Elche": "エルチェ",
    "Malaga": "マラガ", "Oviedo": "オビエド", "Castellón": "カステジョン", "FC Andorra": "アンドラ",
    "AD Ceuta FC": "セウタ", "Cadiz": "カディス", "Celta de Vigo II": "セルタB", "Real Sociedad II": "レアル・ソシエダB",
    "Granada CF": "グラナダ", "Eibar": "エイバル", "Tenerife": "テネリフェ", "Burgos": "ブルゴス",
    "Cordoba": "コルドバ", "Albacete": "アルバセテ", "Sporting Gijon": "スポルティング・ヒホン", "Sabadell": "サバデル",
    "Almeria": "アルメリア", "Eldense": "エルデンセ", "Reddis": "レウス", "Sant Andreu": "サン・アンドレウ",
    "Real Jaén": "レアル・ハエン", "RSD Alcalá": "アルカラ",
    // ドイツ（2026-12-16 追加）
    "SV Elversberg": "エルフェアスベルク", "SC Paderborn 07": "パーダーボルン", "Hertha BSC": "ヘルタ・ベルリン", "VfL Osnabrück": "オスナブリュック",
    "Arminia Bielefeld": "ビーレフェルト", "1. FC Magdeburg": "マクデブルク", "Eintracht Braunschweig": "ブラウンシュヴァイク", "1. FC Kaiserslautern": "カイザースラウテルン",
    "Energie Cottbus": "コットブス", "1. FC Nürnberg": "ニュルンベルク", "Dynamo Dresden": "ディナモ・ドレスデン", "Preußen Münster": "ミュンスター",
    "Erzgebirge Aue": "アウエ", "TSV 1860 München": "1860ミュンヘン", "FC Carl Zeiss Jena": "イェーナ", "Fortuna Düsseldorf": "デュッセルドルフ",
    "Rot-Weiß Essen": "エッセン", "Hallescher FC": "ハレ",
    // イタリア・フランス（2026-12-16 追加）
    "Frosinone": "フロジノーネ", "Sassuolo": "サッスオーロ", "Arezzo": "アレッツォ", "Le Mans": "ル・マン",
    "Lorient": "ロリアン", "Estac Troyes": "トロワ", "Paris FC": "パリFC",
    // オランダ（2026-12-16 追加）
    "Ajax": "アヤックス", "Cambuur": "カンブール", "Excelsior": "エクセルシオール", "Telstar": "テルスター",
    "ADO Den Haag": "デン・ハーグ", "Groningen": "フローニンゲン", "Utrecht": "ユトレヒト", "Vitesse": "フィテッセ",
    // ベルギー（2026-12-16 追加）
    "Standard Liege": "S・リエージュ", "Cercle Brugge": "セルクル・ブルッヘ", "Lommel United": "ロンメル", "Zulte Waregem": "ズルテ・ワレヘム",
    "RAAL La Louvière": "ラ・ルヴィエール", "SK Beveren": "ベフェレン", "Club Brugge II": "クラブ・ブルッヘII", "Beerschot VA": "ベールスホット",
    "Patro Eisden": "パトロ・アイスデン", "Francs Borains": "フラン・ボラン",
    // ポルトガル（2026-12-16 追加）
    "Benfica": "ベンフィカ", "Famalicao": "ファマリカン", "Maritimo": "マリティモ", "Marítimo": "マリティモ",
    "Guimaraes": "ヴィトーリア", "Estrela": "エストレラ", "Alverca": "アルヴェルカ", "Academico Viseu": "アカデミコ・ヴィゼウ",
    "GIL Vicente": "ジル・ヴィセンテ", "Moreirense": "モレイレンセ", "Santa Clara": "サンタ・クララ", "Nacional": "ナシオナル",
    "CF Os Belenenses": "ベレネンセス", "Mafra": "マフラ", "Torreense": "トレエンセ",
    // 国内カップの対戦相手（2026-12-16 追加）
    "GVVV Veenendaal": "GVVV", "Hoek": "ホーク", "Racing Colombes 92": "ラシン・コロンブ", "Nancy": "ナンシー",
    "Valenciennes": "ヴァランシエンヌ", "Brondby": "ブレンビー", "FC Basel 1893": "バーゼル", "Blackpool": "ブラックプール", "Barrow": "バロー", "Shrewsbury": "シュルーズベリー",
    // デンマーク・スイス・オーストリアなど、新しく加えた選手の対戦相手（2026-12-16 追加）
    "Viborg": "ヴィボー", "Lyngby": "リンビー", "Randers FC": "ラナース", "Silkeborg": "シルケボー",
    "AC Horsens": "ホーセンス", "Sonderjyske": "セナーユスク", "Odense": "オーデンセ", "Vejle": "ヴァイレ",
    "AB Copenhagen": "AB", "Aarhus Fremad": "オーフス・フレマド", "Nykobing FC": "ニュークビン",
    "FC Zurich": "チューリッヒ", "FC Vaduz": "ファドゥーツ", "Lausanne": "ローザンヌ", "BSC Young Boys": "ヤングボーイズ",
    "FC Luzern": "ルツェルン", "Grasshoppers": "グラスホッパー", "Servette FC": "セルヴェット", "Stade Nyonnais": "スタッド・ニヨネ",
    "Courtételle": "クルテテル", "Austria Lustenau": "オーストリア・ルステナウ", "Ried": "リート", "TSV Hartberg": "ハルトベルク",
    "WSG Wattens": "WSGチロル", "Grazer AK": "グラーツァーAK", "Wolfsberger AC": "ヴォルフスベルガー", "SKN ST. Polten": "ザンクト・ペルテン",
    "SCR Altach": "アルタッハ", "Schwarz-Weiß Bregenz": "ブレゲンツ", "Ross County": "ロス・カウンティ",
    "Universitatea Craiova": "クラヨーヴァ", "Debreceni VSC": "デブレツェン", "Inter Turku": "インテル・トゥルク", "Mjallby AIF": "ミェルビー",
    "FC Iberia 1999": "イベリア1999", "Ararat-Armenia": "アララト・アルメニア", "Inter Club d'Escaldes": "インテル・エスカルデス",
    "Nottingham Forest U21": "ノッティンガム・フォレストU21", "Fulham U21": "フラムU21", "Aston Villa U21": "アストン・ヴィラU21",
    // 2026-12-23：コシツェ・ドルトムントII・フランクフルトII・パトロ・アイスデンの対戦相手
    "Roeselare Daisel": "ルーセラーレ・ダイセル", "Žilina": "ジリナ", "AS Trencin": "トレンチーン", "Dunajska Streda": "ドゥナイスカー・ストレダ",
    "Skalica": "スカリツァ", "Podbrezová": "ポドブレゾヴァー", "Dukla Banská Bystrica": "ドゥクラ・バンスカー・ビストリツァ", "Spartak Trnava": "スパルタク・トルナヴァ",
    "Ružomberok": "ルジョムベロク", "Komárno": "コマールノ", "Zemplín Michalovce": "ゼンプリーン・ミハロフツェ", "Raslavice": "ラスラヴィツェ",
    "Harichovce": "ハリホフツェ", "Považská Bystrica": "ポヴァシュスカー・ビストリツァ", "Lokomotíva Zvolen": "ロコモティーヴァ・ズヴォレン", "Bochum II": "ボーフムII",
    "Köln II": "ケルンII", "Bergisch Gladbach": "ベルギッシュ・グラートバッハ", "Westfalia Rhynern": "ヴェストファーリア・リュネルン", "Hilden": "ヒルデン",
    "Schalke 04 II": "シャルケII", "SV Rodinghausen": "レーディングハウゼン", "Paderborn II": "パーダーボルンII", "FC Bocholt": "ボホルト",
    "Sportfreunde Siegen": "シュポルトフロインデ・ジーゲン", "SG Wattenscheid 09": "ヴァッテンシャイト", "Wiedenbrück": "ヴィーデンブリュック", "Bonner SC": "ボナーSC",
    "FC Gutersloh": "ギュータースロー", "Rot-weiss Oberhausen": "オーバーハウゼン", "Sportfreunde Lotte": "シュポルトフロインデ・ロッテ", "Hessen Kassel": "ヘッセン・カッセル",
    "Stuttgarter Kickers": "シュトゥットガルター・キッカーズ", "VfR Aalen": "アーレン", "SGV Freiberg": "フライベルク", "FC Astoria Walldorf": "アストリア・ヴァルドルフ",
    "Barockstadt Fulda-Lehn.": "バロックシュタット・フルダ", "FC 08 Homburg": "ホンブルク", "TSV Steinbach": "シュタインバッハ", "Freiburg II": "フライブルクII",
    "VfR Mannheim": "VfRマンハイム", "SSV Ulm 1846": "ウルム", "Kaiserslautern II": "カイザースラウテルンII", "FSV Frankfurt": "FSVフランクフルト",
    "Kickers Offenbach": "キッカーズ・オッフェンバッハ", "SV Sandhausen": "ザントハウゼン", "Eintracht Trier": "アイントラハト・トリーア",
    // 2026-12-24：ハノーファーII・オールボー・オリヴェイレンセと対戦相手
    "Bremer SV": "ブレーマーSV", "HSC Hannover": "HSCハノーファー", "SV Drochtersen/Assel": "ドロホターゼン／アッセル", "Atlas Delmenhorst": "アトラス・デルメンホルスト",
    "SSV Jeddeloh": "イェデロー", "Kickers Emden": "キッカーズ・エムデン", "VfB Oldenburg": "オルデンブルク", "VfB Lübeck": "リューベック",
    "Todesfelde": "トーデスフェルデ", "Werder Bremen II": "ブレーメンII", "Phönix Lübeck": "フェニックス・リューベック", "Eimsbütteler TV": "アイムスビュッテル",
    "Schöningen": "シェーニンゲン", "Eintracht Norderstedt": "アイントラハト・ノルダーシュテット", "Hamburger SV II": "ハンブルガーSV II", "Weiche Flensburg": "ヴァイヒェ・フレンスブルク",
    "Aalborg": "オールボー", "Hillerød": "ヒレレズ", "Kolding IF": "コリング", "FC Fredericia": "フレゼリシア",
    "Hobro": "ホブロ", "HB Koge": "HBケーエ", "Hvidovre": "ヴィドウレ", "Vendsyssel FF": "ヴェンシュセル",
    "Esbjerg": "エスビャウ", "Holstebro": "ホルステブロ", "Vatanspor": "ヴァタンスポル", "FC Porto B": "ポルトB", "Oliveirense": "オリヴェイレンセ",
    "Louletano": "ロウレターノ", "União Santarém": "ウニオン・サンタレン", "Vitória de Sernache": "ヴィトーリア・セルナシェ", "Atlético CP": "アトレティコCP",
    "SC Covilha": "コヴィリャン", "Lusitano Évora 1911": "ルジターノ・エヴォラ", "Caldas": "カルダス", "Penalva Castelo": "ペナルヴァ・ド・カステロ",
    "Penafiel": "ペナフィエル",
    "Borussia Dortmund II": "ドルトムントII", "Eintracht Frankfurt II": "フランクフルトII", "FK Košice": "コシツェ", "Los Angeles FC": "ロサンゼルスFC", "Los Angeles FC II": "LAFC2",
    "Wolves U21": "ウルヴズU21", "Wolves U18": "ウルヴズU18",
    "Leicester City U21": "レスター・シティU21",
    // 昨シーズン（2025-26）の成績に出てくるチーム（2026-12-16 追加）
    "Japan": "日本代表", "Japan U20": "U-20日本代表", "Mito Hollyhock": "水戸ホーリーホック", "Fagiano Okayama": "ファジアーノ岡山",
    "Omiya Ardija": "RB大宮アルディージャ", "Urawa": "浦和レッズ", "V-varen Nagasaki": "V・ファーレン長崎", "Iwaki": "いわきFC",
    "Legia Warszawa": "レギア・ワルシャワ", "Djurgardens IF": "ユールゴーデン", "KRC Genk II": "ヘンクU23", "Jong AZ": "ヨングAZ",
    // 経歴・過去のシーズンに出てくるチーム（2026-12-16 追加）
    "Kitakyushu": "ギラヴァンツ北九州", "Montedio Yamagata": "モンテディオ山形", "Sagamihara": "SC相模原", "Grulla Morioka": "いわてグルージャ盛岡",
    "Tokushima Vortis": "徳島ヴォルティス", "Ventforet Kofu": "ヴァンフォーレ甲府", "Shimizu S-pulse": "清水エスパルス", "YSCC": "Y.S.C.C.横浜",
    "Imabari": "FC今治", "Matsumoto Yamaga": "松本山雅FC", "Oita Trinita": "大分トリニータ", "Renofa Yamaguchi": "レノファ山口",
    "Kagoshima United": "鹿児島ユナイテッドFC", "Azul Claro Numazu": "アスルクラロ沼津", "Yokohama FC": "横浜FC", "Ehime FC": "愛媛FC",
    "Vegalta Sendai": "ベガルタ仙台", "Kyoto": "京都サンガ", "Tokyo U23": "FC東京U-23", "Cerezo Osaka U23": "セレッソ大阪U-23", "Gamba Osaka U23": "ガンバ大阪U-23",
    "Meiji University": "明治大学", "Kwansei Gakuin": "関西学院大学", "Yamanashi Gakuin": "山梨学院大学", "Toin University": "桐蔭横浜大学",
    "Valmiera / BSS": "ヴァルミエラ", "Portimonense": "ポルティモネンセ", "Istra 1961": "イストラ1961", "Al-Rayyan SC": "アル・ラーヤン",
    "Oostende": "オーステンデ", "Goztepe": "ギョズテペ", "Göztepe": "ギョズテペ", "Neuchatel Xamax FC": "ヌーシャテル・ザマックス", "FC WIL 1900": "ヴィル",
    "SV Horn": "ホルン", "Straelen": "シュトラーレン", "Lask Juniors Linz": "LASKジュニアーズ", "B. Monchengladbach": "ボルシアMG",
    "FSV Mainz 05 II": "マインツII", "Bayern München II": "バイエルンII", "Stuttgart II": "シュトゥットガルトII", "Hannover 96 II": "ハノーファーII",
    "Fortuna Düsseldorf II": "デュッセルドルフII", "Fortuna Düsseldorf U19": "デュッセルドルフU19", "FSV Frankfurt U19": "FSVフランクフルトU19",
    "Borussia M'gladbach II": "ボルシアMG II", "Borussia M'bach U19": "ボルシアMG U19", "St. Pauli II": "ザンクトパウリII", "St. Pauli U19": "ザンクトパウリU19",
    "Hoffenheim II": "ホッフェンハイムII", "Real Madrid II": "レアル・マドリード・カスティージャ", "RSC Anderlecht II": "アンデルレヒトII",
    "Strasbourg II": "ストラスブールII", "Benfica B": "ベンフィカB", "Benfica U23": "ベンフィカU23", "Benfica U21": "ベンフィカU21", "Benfica U19": "ベンフィカU19",
    "Arsenal U21": "アーセナルU21", "Blackburn Rovers U21": "ブラックバーンU21",
    // スコットランド（2026-12-16 追加）
    "Rangers": "レンジャーズ", "Heart Of Midlothian": "ハーツ", "Hibernian": "ハイバーニアン", "Motherwell": "マザーウェル",
    "Dundee": "ダンディー", "Dundee Utd": "ダンディー・U", "Aberdeen": "アバディーン", "ST Mirren": "セント・ミレン",
    "ST Johnstone": "セント・ジョンストン", "Kilmarnock": "キルマーノック", "Falkirk": "フォルカーク",
    // 欧州大会（2026-12-16 追加）
    "Fenerbahçe": "フェネルバフチェ", "Galatasaray": "ガラタサライ", "Beşiktaş": "ベシクタシュ", "Trabzonspor": "トラブゾンスポル",
    "Sturm Graz": "シュトゥルム・グラーツ", "Red Bull Salzburg": "ザルツブルク", "Rapid Vienna": "ラピド・ウィーン", "Austria Vienna": "オーストリア・ウィーン",
    "Lask Linz": "LASKリンツ", "Bodo/Glimt": "ボーデ／グリムト", "Viking": "ヴァイキング", "Tromso": "トロムソ",
    "Lillestrom": "リレストレム", "Brann": "ブラン", "Dinamo Zagreb": "ディナモ・ザグレブ", "HNK Hajduk Split": "ハイドゥク・スプリト",
    "HNK Rijeka": "リエカ", "Olympiakos Piraeus": "オリンピアコス", "Panathinaikos": "パナシナイコス", "PAOK": "PAOK",
    "AEK Athens FC": "AEKアテネ", "Sparta Praha": "スパルタ・プラハ", "Slavia Praha": "スラヴィア・プラハ", "Plzen": "プルゼニ",
    "FK Jablonec": "ヤブロネツ", "Slovan Bratislava": "スロヴァン・ブラチスラヴァ", "Shakhtar Donetsk": "シャフタール", "Dynamo Kyiv": "ディナモ・キーウ",
    "Ferencvarosi TC": "フェレンツヴァーロシュ", "Lech Poznan": "レフ・ポズナン", "Jagiellonia": "ヤギェウォニア", "Gornik Zabrze": "グールニク・ザブジェ",
    "Raków Częstochowa": "ラクフ", "FK Crvena Zvezda": "ツルヴェナ・ズヴェズダ", "FK Partizan": "パルチザン", "FC Copenhagen": "コペンハーゲン",
    "FC Midtjylland": "ミッティラン", "FC Nordsjaelland": "ノアシェラン", "Aarhus": "オーフス", "IFK Goteborg": "イェーテボリ",
    "Hammarby FF": "ハンマルビー", "HJK Helsinki": "HJKヘルシンキ", "FC Lugano": "ルガーノ", "FC Sion": "シオン",
    "FC ST. Gallen": "ザンクト・ガレン", "FC Thun": "トゥーン", "Omonia Nicosia": "オモニア", "Pafos": "パフォス",
    "Hapoel Beer Sheva": "ハポエル・ベエルシェバ", "Maccabi Tel Aviv": "マッカビ・テルアビブ", "Hapoel Tel Aviv": "ハポエル・テルアビブ", "Qarabag": "カラバフ",
    "Levski Sofia": "レフスキ・ソフィア", "CSKA Sofia": "CSKAソフィア", "Celje": "ツェリェ", "CFR 1907 Cluj": "クルージュ",
    "Shamrock Rovers": "シャムロック・ローヴァーズ", "Lincoln Red Imps FC": "リンカーン・レッド・インプス", "Kauno Žalgiris": "カウノ・ジャルギリス", "Kairat Almaty": "カイラト・アルマトイ",
    // 順位表に出るクラブ（2026-12-17）
    "Sabah FA": "サバフ", "Egnatia Rrogozhinë": "エグナティア", "Borac Banja Luka": "ボラツ・バニャ・ルカ", "Riga": "リガ", "KuPS": "KuPS",
    "OFI": "OFI", "AS Eupen": "オイペン", "Sporting Hasselt": "ハッセルト", "Lokeren-Temse": "ロケレン＝テムセ", "Excelsior Virton": "ヴィルトン",
    "KAA Gent II": "ヘントB", "Liège": "RFCリエージュ", "K. Lierse S.K.": "リールセ", "Seraing United": "スラン", "Huddersfield": "ハダースフィールド",
    "Oxford United": "オックスフォード", "Stockport County": "ストックポート", "Reading": "レディング", "Milton Keynes Dons": "MKドンズ", "Cambridge United": "ケンブリッジ",
    "Leyton Orient": "レイトン・オリエント", "Wycombe": "ウィコム", "Stevenage": "スティーヴネイジ", "Wigan": "ウィガン", "Mansfield Town": "マンスフィールド",
    "Doncaster": "ドンカスター", "AFC Wimbledon": "AFCウィンブルドン", "Peterborough": "ピーターバラ", "Bromley": "ブロムリー", "Barnsley": "バーンズリー",
    "Dunkerque": "ダンケルク", "RED Star FC 93": "レッドスター", "Dijon": "ディジョン", "PAU": "ポー", "Annecy": "アヌシー",
    "Boulogne": "ブローニュ", "Guingamp": "ギャンガン", "Rodez": "ロデーズ", "Sochaux": "ソショー", "Laval": "ラヴァル",
    "Clermont Foot": "クレルモン", "Grenoble": "グルノーブル", "Palermo": "パレルモ", "Modena": "モデナ", "Mantova": "マントヴァ",
    "Ascoli": "アスコリ", "Avellino": "アヴェッリーノ", "Carrarese": "カッラレーゼ", "Sudtirol": "ズュートティロール", "Pisa": "ピサ",
    "Sampdoria": "サンプドリア", "Benevento": "ベネヴェント", "Cesena": "チェゼーナ", "Cremonese": "クレモネーゼ", "Catanzaro": "カタンツァーロ",
    "Juve Stabia": "ユヴェ・スタビア", "Padova": "パドヴァ", "Virtus Entella": "ヴィルトゥス・エンテッラ", "Vicenza Virtus": "ヴィチェンツァ"
};

// リーグコードが OTHER の大会（国内カップ・2部など）の表示。左は API の大会名
var COMPETITION_LABELS = {
    "2. Bundesliga": { flag: "🇩🇪", jp: "ドイツ2部" },
    "Segunda División": { flag: "🇪🇸", jp: "スペイン2部" },
    "DFB Pokal": { flag: "🇩🇪", jp: "DFBポカール" },
    "Copa del Rey": { flag: "🇪🇸", jp: "コパ・デル・レイ" },
    "Coppa Italia": { flag: "🇮🇹", jp: "コッパ・イタリア" },
    "Coupe de France": { flag: "🇫🇷", jp: "クープ・ドゥ・フランス" },
    "FA Cup": { flag: "", jp: "FAカップ" },
    "Scottish Cup": { flag: "", jp: "スコティッシュ・カップ" },
    "KNVB Beker": { flag: "🇳🇱", jp: "KNVBカップ" },
    "Taça de Portugal": { flag: "🇵🇹", jp: "ポルトガルカップ" },
    // 「League Cup」「Cup」「Super Cup」は複数の国の大会が同じ名前なので、国旗は付けない
    "League Cup": { flag: "", jp: "リーグカップ" },
    "Cup": { flag: "", jp: "国内カップ" },
    "Super Cup": { flag: "", jp: "スーパーカップ" },
    "UEFA Super Cup": { flag: "🇪🇺", jp: "UEFAスーパーカップ" },
    // 2026-12-16 までに保存した試合では、次の2つのリーグもコードが OTHER（ドイツのブンデスリーガは BL1 なので、ここには来ない）
    "Superliga": { flag: "🇩🇰", jp: "デンマーク" },
    "DBU Pokalen": { flag: "🇩🇰", jp: "デンマークカップ" },
    "Schweizer Cup": { flag: "🇨🇭", jp: "スイスカップ" },
    "Premier League International Cup": { flag: "", jp: "PLインターナショナルカップ（U21）" },
    "Bundesliga": { flag: "🇦🇹", jp: "オーストリア" },
    "Friendlies Clubs": { flag: "", jp: "親善試合" },
    // 2026-12-23：年代別代表の海外組（瀬口・山本・神代・村松）のリーグ。「Super Liga」はセルビアも同じ名前だが、日本人のいるチームの試合だけで使う
    "Challenger Pro League": { flag: "🇧🇪", jp: "ベルギー2部" },
    "Super Liga": { flag: "🇸🇰", jp: "スロバキア" },
    "Regionalliga - Nord": { flag: "🇩🇪", jp: "ドイツ4部" },
    "1. Division": { flag: "🇩🇰", jp: "デンマーク2部" },
    "Segunda Liga": { flag: "🇵🇹", jp: "ポルトガル2部" },
    "Liga 3": { flag: "🇵🇹", jp: "ポルトガル3部" },
    "Regionalliga - West": { flag: "🇩🇪", jp: "ドイツ4部" },
    "Regionalliga - SudWest": { flag: "🇩🇪", jp: "ドイツ4部" },
    "Major League Soccer": { flag: "🇺🇸", jp: "MLS" }
};

// 日本人のいるクラブと同じ名前の、別の国のチーム（API のチーム番号）。日本人の試合として扱わない
//   22805＝アンティグアの Aston Villa、22895＝オーストラリアの Ipswich、10007＝別の国の Ligue 1 の Rangers（2026-12-16）
var NAMESAKE_TEAM_IDS = [22805, 22895, 10007];
function hasNamesakeTeam(m) {
    return NAMESAKE_TEAM_IDS.includes(m.homeTeam && m.homeTeam.id) || NAMESAKE_TEAM_IDS.includes(m.awayTeam && m.awayTeam.id);
}

// チームのページ（public/team/<slug>/）の slug。API のチーム名をローマ字の小文字とハイフンに（generate_player_pages.js・generate_web_index.js・app.js が使う）
function teamSlug(name) {
    return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TEAM_NAMES_JA, COMPETITION_LABELS, NAMESAKE_TEAM_IDS, hasNamesakeTeam, teamSlug };
}
