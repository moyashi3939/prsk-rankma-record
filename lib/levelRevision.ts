// lib/levelRevision.ts
// 難易度改定（レベル表現の拡張および見直し）：旧レベル → 新レベルの表と、それをDBの曲に当てはめる計画を作る道具。
//  ・新しいレベルには、「25+」のような「+」がつく
//  ・同じ曲でも、難易度（EXPERT / MASTER / APPEND）ごとに、改定の内容が違う
import { parseLevel, normalizeLevelText } from '@/lib/levels';

export interface RevisionRow {
  song: string;
  difficulty: string;
  from: string; // 旧レベル（例: "28"）
  to: string; // 新レベル（例: "27+"）
}

const SECTION = /^(EASY|NORMAL|HARD|EXPERT|MASTER|APPEND)\s*$/i;
const ROW = /^(\d{1,2}\s*\+?)\s*(?:→|▸|▶|->|>|＞)\s*(\d{1,2}\s*\+?)\s+(.+?)\s*$/;

// 貼り付けた表を、行に分ける。
//  見出しの行（EXPERT など）で難易度が変わり、「旧→新 曲名」の行が、その難易度の曲になる。# で始まる行は、メモ
export function parseRevisionText(text: string): { rows: RevisionRow[]; errors: string[] } {
  const rows: RevisionRow[] = [];
  const errors: string[] = [];
  let difficulty = '';

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.normalize('NFKC').trim();
    if (!line || line.startsWith('#')) return;

    const section = SECTION.exec(line);
    if (section) {
      difficulty = section[1].toUpperCase();
      return;
    }

    const m = ROW.exec(raw.trim().replace(/＞/g, '>'));
    if (!m) {
      errors.push(`${i + 1}行目を読み取れません：${raw.trim().slice(0, 40)}`);
      return;
    }
    if (!difficulty) {
      errors.push(`${i + 1}行目：先に、難易度の見出し（EXPERT / MASTER / APPEND）が必要です`);
      return;
    }
    const from = normalizeLevelText(m[1]);
    const to = normalizeLevelText(m[2]);
    if (!from || !to) {
      errors.push(`${i + 1}行目：レベルの形が正しくありません`);
      return;
    }
    rows.push({ song: m[3].trim(), difficulty, from, to });
  });

  return { rows, errors };
}

// 曲名の表記のゆれ（全角・半角、スペース、大文字・小文字）を、そろえて比べる
export function songKey(name: string, difficulty: string): string {
  return `${name.normalize('NFKC').replace(/\s+/g, '').toLowerCase()}|${difficulty.toUpperCase()}`;
}

export type PlanStatus = 'update' | 'already' | 'mismatch' | 'not_found';

export interface PlanItem {
  row: RevisionRow;
  status: PlanStatus;
  current: string[]; // いま、DBに入っているレベル
}

export interface PlanUpdate {
  id: number;
  songName: string; // DBでの曲名
  difficulty: string;
  from: string; // いまのレベル（DBの値）
  to: string;
}

export interface SongRowLite {
  id: number;
  song_name: string;
  difficulty: string;
  level: string;
}

// 改定表を、DBの曲に当てはめる計画を作る（DBは変えない）。
//  ・update    … いまのレベルが、旧レベルと同じ → 新レベルに直す
//  ・already   … すでに、新レベルになっている
//  ・mismatch  … 旧レベルとも新レベルとも違う（手で入れた値など）。force のときは、新レベルに直す
//  ・not_found … 曲名＋難易度が、DBに見つからない
export function planRevision(rows: RevisionRow[], songs: SongRowLite[], force = false): { items: PlanItem[]; updates: PlanUpdate[] } {
  const byKey = new Map<string, SongRowLite[]>();
  for (const s of songs) {
    const key = songKey(s.song_name, s.difficulty);
    byKey.set(key, [...(byKey.get(key) ?? []), s]);
  }

  const items: PlanItem[] = [];
  const updates: PlanUpdate[] = [];
  const touched = new Set<number>(); // 同じ曲を、2回直さない

  for (const row of rows) {
    const candidates = byKey.get(songKey(row.song, row.difficulty)) ?? [];
    if (candidates.length === 0) {
      items.push({ row, status: 'not_found', current: [] });
      continue;
    }

    const from = parseLevel(row.from);
    const to = parseLevel(row.to);
    let willUpdate = 0;
    let already = 0;

    for (const c of candidates) {
      const cur = parseLevel(c.level);
      if (cur !== null && cur === to) {
        already++;
      } else if ((cur !== null && cur === from) || force) {
        if (!touched.has(c.id)) {
          touched.add(c.id);
          updates.push({ id: c.id, songName: c.song_name, difficulty: c.difficulty, from: c.level, to: row.to });
        }
        willUpdate++;
      }
    }

    const status: PlanStatus = willUpdate > 0 ? 'update' : already > 0 ? 'already' : 'mismatch';
    items.push({ row, status, current: candidates.map((c) => c.level) });
  }
  return { items, updates };
}

// 2026年の難易度改定の表（ゲームのお知らせ「楽曲の難易度レベル表現の拡張および見直し」から書き起こしたもの）
export const LEVEL_REVISION_TEXT = `# 難易度レベル表現の拡張および見直し（旧レベル→新レベル、曲名）
# 書き方： 旧→新 曲名   （見出しの行 EXPERT / MASTER / APPEND で、難易度が変わります）
# ※ ゲームのお知らせの画像から、書き起こしたものです。曲名の読み間違いがあるかもしれないので、「確認」で見つからなかった曲を、見てください

EXPERT
28→26 M@GICAL☆CURE! LOVE ♥ SHOT!
25→26 Hello,world!
25→26 リンちゃんなう！
27→28 超ナイト・オブ・ナイツ
28→29 ヒバナ -Reloaded-
28→29 Brand New Day
28→29 初音天地開闢神話
31→32 エンドマークに希望と涙を添えて
31→32 マシンガンポエムドール
31→32 ヤミナベ!!!!

MASTER
26→25 Goodbye
26→25 Copycat
26→25+ 回る空うさぎ
26→25+ 空に免じて
27→26+ Shadow Shadow
27→26+ そこに在る、光。
28→27+ ハイドアンド・シーク
28→27+ Snow Fairy Story
28→27+ 8.32
28→27+ ドゥーマー
29→28+ ハウトゥー世界征服
29→28+ ラムネ
29→28+ エメラルド
29→28+ デーモンロード
30→29+ 下剋上
30→29+ おちゃめ機能
30→29+ キャットラビング
30→29+ 魔法少女とチョコレゐト
31→30+ Blackjack
32→31+ フィクサー
32→31+ シルバーコレクター
32→31+ snooze
32→31+ プロディスコ
33→32+ SAN値直葬
26→27 アイノマテリアル
26→27 カナデトモスソラ
26→27 君の夜をくれ
26→27 トワイライトライト
27→28 メルティランドナイトメア
27→28 alive
27→28+ 幽霊東京
27→28 どりーみんチュチュ
27→28 ピッコーン！！
28→29 Color of Drops
28→29 トキヲ・ファンカ
28→29 抜錨
28→29 征け
28→29+ ドリーマーズビート
29→30 drop pop candy
29→30 シネマ
30→31 悔やむと書いてミライ
31→32 グリーンライツ・セレナーデ
31→32 ぼうけんのしょがきえました！
32→33 ヒバナ -Reloaded-
32→33 拝啓ドッペルゲンガー
32→33+ 星界ちゃんと可不ちゃんのおつかい合騒曲
33→34 初音天地開闢神話
33→34 ぼくらの16bit戦争
34→35 初音ミクの激唱
35→36 エンドマークに希望と涙を添えて
35→36 Don't Fight The Music
35→36 マシンガンポエムドール
35→36 疾れ外道とチョコレゐト
25→25+ 25時の情熱
26→26+ 自傷無色
26→26+ 独りんぼエンヴィー
26→26+ ECHO
26→26+ 再生
26→26+ ray
26→26+ ノマド
26→26+ メタモリボン
26→26+ メリュー
26→26+ それがあなたの幸せとしても
27→27+ タイムマシン
27→27+ スイートマジック
27→27+ Blessing
27→27+ セカイ
27→27+ 愛されなくても君がいる
27→27+ アイスドロップ
27→27+ 群青讃歌
27→27+ からくりピエロ
27→27+ 心拍数＃0822
27→27+ 少女レイ
27→27+ 炉心融解
27→27+ 千年の独奏歌
27→27+ 青色絵具
27→27+ トリノコシティ
27→27+ 深海少女
27→27+ 眠らせ姫からの贈り物
27→27+ blender
27→27+ 再会
28→28+ Just Be Friends
28→28+ Forward
28→28+ フラジール
28→28+ ウミユリ海底譚
28→28+ 恋愛裁判
28→28+ 乙女解剖
28→28+ とても痛い痛がりたい
28→28+ 威風堂々
28→28+ ワンスアポンアドリーム
28→28+ ヒビカセ
28→28+ ロミオとシンデレラ
28→28+ フロムトーキョー
28→28+ トラフィック・ジャム
28→28+ 愛して愛して愛して
28→28+ 心予報
28→28+ ワールドワイドワンダー
28→28+ ガランド
28→28+ トリコロージュ
28→28+ 僕らまだアンダーグラウンド
28→28+ パレットには君がいっぱい
28→28+ ジウダス
28→28+ 帝国少女
28→28+ パラジクロロベンゼン
28→28+ アイロニ
28→28+ 陽だまりのセツナ
28→28+ 天使の翼。
28→28+ 心拍ペアリング
28→28+ Un-Lock
28→28+ 酔いどれ知らず
28→28+ Supernova
28→28+ マインドブランド
28→28+ きょうもハレバレ
28→28+ WAVE
28→28+ ハローセカイ
28→28+ ハナタバ
28→28+ ディスコティックブルー
29→29+ ロキ
29→29+ potatoになっていく
29→29+ ジャックポットサッドガール
29→29+ ブレス・ユア・ブレス
29→29+ ワーワーワールド
29→29+ Gimme×Gimme
29→29+ ドラマツルギー
29→29+ ニジイロストーリーズ
29→29+ サンドリヨン 10th Anniversary
29→29+ お気に召すまま
29→29+ カトラリー
29→29+ ＊ハロー、プラネット。
29→29+ いかないで
29→29+ ボッカデラベリタ
29→29+ テレキャスタービーボーイ
29→29+ ベノム
29→29+ だれかの心臓になれたなら
29→29+ Miku
29→29+ Beat Eater
29→29+ マシュマリー
29→29+ ヴィラン
29→29+ PaⅢ.SENSATION
29→29+ 踊
29→29+ ドーナツホール 2024
29→29+ 88☆彡
29→29+ ロストエンファウンド
29→29+ Journey
29→29+ 月光
29→29+ 阿吽のビーツ
29→29+ YY
29→29+ それでもいいんだよ
29→29+ フォニイ
29→29+ カンタレラ
29→29+ p.h.
29→29+ Booo!
29→29+ スノーマン
29→29+ 嗚呼、素晴らしきニャン生
29→29+ 幾望の月
29→29+ レッドランドマーカー
29→29+ モザイクロール (Reloaded)
29→29+ その音が鳴るなら
29→29+ 結ンデ開イテ羅刹ト骸
29→29+ SToRY
29→29+ マリオネットダンサー
29→29+ アルティメットセンパイ
29→29+ プロポーズ
29→29+ 傀儡のうつつ
29→29+ PERFECT GREEN。
29→29+ シティライツ
29→29+ スロウライト
30→30+ 命に嫌われている
30→30+ 劣等上等
30→30+ ミラクルペイント
30→30+ ブリキノダンス
30→30+ ネクストネスト
30→30+ ダンスロボットダンス
30→30+ 夜咄ディセイブ
30→30+ RAD DOGS
30→30+ ミルククラウン・オン・ソーネチカ
30→30+ 裏表ラバーズ
30→30+ アンノウン・マザーグース
30→30+ ワールズエンド・ダンスホール
30→30+ 花を唄う
30→30+ 夜に駆ける
30→30+ 泡沫未来
30→30+ magic number
30→30+ Glory Steady Go!
30→30+ しっくおぶはうす！
30→30+ ラストスコア
30→30+ サラマンダー
30→30+ the WALL
30→30+ 星屑ユートピア
30→30+ パラソルサイダー
30→30+ フレー
30→30+ SnowMix♪
30→30+ エターナルアリア
30→30+ スターダストメドレー
30→30+ Disco No.39
30→30+ オペラ！スペースオペラ！
30→30+ 合成するミライ
30→30+ ワールド・ランプシェード [reunion]
30→30+ ロストアンブレラ
30→30+ 紗痲
30→30+ ぼかろころしあむ
30→30+ ラヴィ
31→31+ 脱法ロック
31→31+ ジャンキーナイトタウンオーケストラ
31→31+ チュルリラ・チュルリラ・ダッダッダ！
31→31+ ローリンガール
31→31+ ポジティブ☆ダンスタイム
31→31+ 地球最後の告白を
31→31+ オルターエゴ
31→31+ カゲロウデイズ
31→31+ エゴロック
31→31+ コスモスパイス
31→31+ 徳川カップヌードル禁止令
31→31+ フロイライン=ビブリオチカ
31→31+ 気まぐれメルシイ
31→31+ ネトゲ廃人シュプレヒコール
31→31+ Iなんです
31→31+ おこちゃま戦争
31→31+ ももいろの鍵
31→31+ ずんだパーリナイ
31→31+ 東京テディベア
31→31+ HERO
31→31+ limbo
31→31+ 心泥夢(syndrome)
31→31+ 化けの花
31→31+ D/N/A
31→31+ 庭師のおはなしによると
31→31+ Life Will Change
31→31+ 電光刹歌
31→31+ ワンダーラスト
31→31+ 一億年恋してる
32→32+ ドクター=ファンクビート
32→32+ 千本桜
32→32+ トンデモワンダーズ
32→32+ Brand New Day
32→32+ チルドレンレコード
32→32+ 脳漿炸裂ガール
32→32+ フューチャー・イヴ
32→32+ セツナトリップ
32→32+ CIRCUS PANIC!!!
32→32+ 熱異常
33→33+ ロストワンの号哭
33→33+ ゴーストルール
33→33+ MarbleBlue.
33→33+ CHAOS
33→33+ ANiMA
34→34+ おぎゃりないざー
34→34+ ダイジョブですか？
34→34+ ネクラチューンサーカス
34→34+ 初音狂奏曲第01番「彗惺」
35→35+ 初音ミクの消失
35→35+ 六兆年と一夜物語
36→36+ the EmpErroR
37→37+ ヤミナベ!!!!
37→37+ 人生

APPEND
24→23 いちにのさんで
25→24 夜明けと蛍
26→25+ アイディスマイル
27→26+ 39みゅーじっく！
28→27+ ワンスアポンアドリーム
30→29 Flyer!
31→30+ ビバハピ
31→30+ ペンタトニック
34→33+ ヒバナ -Reloaded-
25→26 Tell Your World
25→26 スイートマジック
25→26 ドレミファロンド
26→27 Color of Drops
27→28 星を繋ぐ
28→29 ロキ
28→29 シャルル
29→30 DAYBREAK FRONTLINE
31→32 フェレス
32→33 地球最後の告白を
32→33 幾望の月
33→34 トンデモワンダーズ
33→34 Iなんです
34→35 プシ
36→37 生命性シンドロウム
24→24+ カナデトモスソラ
25→25+ potatoになっていく
26→26+ 妄想感傷代償連盟
26→26+ アイムマイン
27→27+ いかないで
27→27+ トワイライトライト
27→27+ ぼくのかみさま
27→27+ 告白
28→28+ 「1」
28→28+ Beat Eater
28→28+ 心予報
28→28+ ダブルラリアット
28→28+ 仮死化
29→29+ ワーワーワールド
29→29+ 威風堂々
29→29+ シネマ
29→29+ トキヲ・ファンカ
29→29+ ワールドワイドワンダー
29→29+ YY
29→29+ テトリス
29→29+ Gimme more!
30→30+ とても痛い痛がりたい
30→30+ モア！ジャンプ！モア！
30→30+ 虚ろを扇ぐ
30→30+ Flyway
30→30+ 世界を照らすテトラッド
30→30+ レグルス
30→30+ 傀儡のうつつ
31→31+ ステラ
31→31+ ミルククラウン・オン・ソーネチカ
31→31+ テレキャスタービーボーイ
31→31+ ジェヘナ
31→31+ オペラ！スペースオペラ！
31→31+ Masquerade
32→32+ 88☆彡
32→32+ ノンブレス・オブリージュ
32→32+ NEO
32→32+ とうほう☆ワンダーランド
33→33+ カゲロウデイズ
33→33+ キラー
33→33+ のだ
33→33+ アンヘル
33→33+ チルノのパーフェクトさんすう学園
34→34+ チルドレンレコード
34→34+ 東京テディベア
35→35+ 六兆年と一夜物語
35→35+ folern
35→35+ レグルス（REMIX）
36→36+ SAN値直葬
36→36+ ANiMA
37→37+ MarbleBlue.
37→37+ ダイジョブですか？
37→37+ 初音狂奏曲第01番「彗惺」
`;
