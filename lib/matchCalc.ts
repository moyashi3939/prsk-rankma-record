// lib/matchCalc.ts
// 対戦の判定の数から、スコア・勝敗・AP/FC などを計算する。
// 記録画面（ブラウザ）と、iOSショートカットの自動登録（サーバー）で、同じ計算を使うための共通のコード。

export interface MatchCalcInput {
  totalNotes: number; // その曲の総ノーツ数（曲が分かっているとき）。0 のときは、自分の判定の合計を使う
  myPerfect: number; // DBの総ノーツ数がないときだけ使うPERFECT数のフォールバック
  myGreat: number;
  myGood: number;
  myBad: number;
  myMiss: number;
  myCombo?: number | null;
  oppGreat: number;
  oppGood: number;
  oppBad: number;
  oppMiss: number;
  oppCombo?: number | null;
  oppDisconnected?: boolean; // 相手が通信切断した（チェックを入れたとき）
}

export interface MatchCalcResult {
  totalNotes: number;
  myPerf: number;
  oppPerf: number;
  myScore: number;
  oppScore: number;
  myRemainingLife: number;
  oppRemainingLife: number;
  tieBreakMissingCombo: boolean;
  myIsAP: boolean;
  myIsFC: boolean;
  isLifeZero: boolean;
  isBothAP: boolean;
  result: 'WIN' | 'LOSE' | 'DRAW';
}

// 自分の判定の数から、AP（ALL PERFECT）・FC（フルコンボ）・ライフ0 かどうかを求める。
// ランクポイントボーナスの計算（lib/rank.ts）と、保存済みの対戦から計算し直すときにも使う。
export function deriveMatchFlags(my: { perf: number; great: number; good: number; bad: number; miss: number }) {
  const isAP = my.great === 0 && my.good === 0 && my.bad === 0 && my.miss === 0 && my.perf > 0;
  const isFC = !isAP && my.good === 0 && my.bad === 0 && my.miss === 0 && (my.perf > 0 || my.great > 0);
  const isLifeZero = Math.max(0, 1000 - (my.miss * 80 + my.bad * 50)) <= 0;
  return { isAP, isFC, isLifeZero };
}

export function calcMatch(input: MatchCalcInput): MatchCalcResult {
  const { myPerfect, myGreat, myGood, myBad, myMiss, oppGreat, oppGood, oppBad, oppMiss } = input;

  const totalNotes = input.totalNotes > 0 ? input.totalNotes : myPerfect + myGreat + myGood + myBad + myMiss;

  // 譜面が確定してDBの総ノーツ数がある場合は、PERFECTを判定数の差から求める。
  // 画像から読んだPERFECTは、曲が未確定のときだけフォールバックに使う。
  const myPerf = input.totalNotes > 0
    ? Math.max(0, totalNotes - (myGreat + myGood + myBad + myMiss))
    : myPerfect > 0 ? myPerfect : Math.max(0, totalNotes - (myGreat + myGood + myBad + myMiss));
  const disconnected = !!input.oppDisconnected;
  const oppPerf = disconnected ? 0 : Math.max(0, totalNotes - (oppGreat + oppGood + oppBad + oppMiss));

  const score = (perf: number, great: number, good: number) => perf * 3 + great * 2 + good * 1;
  const myScore = score(myPerf, myGreat, myGood);
  const oppScore = disconnected ? 0 : score(oppPerf, oppGreat, oppGood);
  const life = (bad: number, miss: number) => Math.max(0, 1000 - (miss * 80 + bad * 50));
  const myRemainingLife = life(myBad, myMiss);
  const oppRemainingLife = life(oppBad, oppMiss);

  const { isAP: myIsAP, isFC: myIsFC, isLifeZero } = deriveMatchFlags({
    perf: myPerf,
    great: myGreat,
    good: myGood,
    bad: myBad,
    miss: myMiss,
  });
  const oppIsAP = oppGreat === 0 && oppGood === 0 && oppBad === 0 && oppMiss === 0 && oppPerf > 0;

  let result: 'WIN' | 'LOSE' | 'DRAW' = 'DRAW';
  const tieBreakMissingCombo = !disconnected && myScore === oppScore && myPerf === oppPerf
    && (input.myCombo == null || input.oppCombo == null);
  if (disconnected) result = 'WIN'; // 相手が切断したら勝ち
  else if (myScore > oppScore) result = 'WIN';
  else if (myScore < oppScore) result = 'LOSE';
  else if (myPerf > oppPerf) result = 'WIN';
  else if (myPerf < oppPerf) result = 'LOSE';
  else if (!tieBreakMissingCombo && input.myCombo! > input.oppCombo!) result = 'WIN';
  else if (!tieBreakMissingCombo && input.myCombo! < input.oppCombo!) result = 'LOSE';
  else if (!tieBreakMissingCombo && myRemainingLife > oppRemainingLife) result = 'WIN';
  else if (!tieBreakMissingCombo && myRemainingLife < oppRemainingLife) result = 'LOSE';

  const isBothAP = result === 'DRAW' && !tieBreakMissingCombo && myIsAP && oppIsAP;

  return {
    totalNotes, myPerf, oppPerf, myScore, oppScore, myRemainingLife, oppRemainingLife,
    tieBreakMissingCombo, myIsAP, myIsFC, isLifeZero, isBothAP, result,
  };
}

// 勝敗の表示・保存では、同点条件をすべて比較した結果をそのまま使う。
export function actualResultOf(result: string): string {
  return result;
}
