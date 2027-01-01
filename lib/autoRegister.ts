// lib/autoRegister.ts
// 読み取った結果を、確認なしで、そのまま登録してよいか判断する（アプリで、ショートカットの画像を読み込むときに使う）。
// 確信が持てるものだけを、自動で登録し、自信が低いものは、確認の列に残す。
import type { OcrResult } from '@/lib/ocrCore';
import type { IdentifyResult, SongRow } from '@/lib/songMatch';

// 自動で登録してよい、読み取りの信頼度（%）。これ未満のものは、確認してもらう
export const AUTO_REGISTER_TRUST = 80;

const isNum = (v: number | null): v is number => typeof v === 'number';

// 自動で登録できない理由（空の配列なら、自動で登録してよい）
export function autoRegisterBlockers(ocr: OcrResult, identify: IdentifyResult): string[] {
  const reasons: string[] = [];

  if (!ocr.isResultScreen) {
    return [`リザルト画面ではないようです（${ocr.notResultReason ?? ''}）`];
  }

  const m = ocr.me;
  const o = ocr.opponent;
  const otherJudgesRead = [m.great, m.good, m.bad, m.miss].every(isNum)
    && [o.great, o.good, o.bad, o.miss].every(isNum);
  if (!otherJudgesRead) reasons.push('読み取れなかった判定数があります');
  else if (identify.chart) {
    const totalNotes = Number(identify.chart.total_notes);
    const myPerfect = Math.max(0, totalNotes - (m.great! + m.good! + m.bad! + m.miss!));
    const oppPerfect = Math.max(0, totalNotes - (o.great! + o.good! + o.bad! + o.miss!));
    const myScore = myPerfect * 3 + m.great! * 2 + m.good!;
    const oppScore = oppPerfect * 3 + o.great! * 2 + o.good!;
    if (myScore === oppScore && myPerfect === oppPerfect && (!isNum(m.combo) || !isNum(o.combo))) {
      reasons.push('同点判定に必要な最大コンボ数を読み取れませんでした');
    }
  }

  // 相手の数字がすべて0なら、通信切断の可能性があるので、確認してもらう（チェックは手で入れる）
  if ([o.great, o.good, o.bad, o.miss, o.combo].every((v) => v === 0)) reasons.push('相手の通信切断の可能性があります');

  if (ocr.trust < AUTO_REGISTER_TRUST) reasons.push(`読み取りに自信がありません（信頼度 ${Math.round(ocr.trust)}%）`);
  if (ocr.corrections.length > 1) reasons.push(`数字を${ocr.corrections.length}か所、自動で補正しました`);

  if (!identify.chart) reasons.push('曲を決められませんでした');
  else if (identify.confidence !== 'high') reasons.push('曲・難易度に確信が持てませんでした');

  return reasons;
}

export function canAutoRegister(ocr: OcrResult, identify: IdentifyResult): boolean {
  return autoRegisterBlockers(ocr, identify).length === 0;
}

// 対戦の保存（POST /api/matches）に送る内容。勝敗・スコア・ランクの計算は、サーバーで行う
export function buildMatchPayload(ocr: OcrResult, chart: SongRow) {
  const m = ocr.me;
  const o = ocr.opponent;
  return {
    songName: chart.song_name,
    difficulty: chart.difficulty,
    level: String(chart.level),
    isOpponentHigher: false, // 画像からは分からないので、オフ
    myPerfect: String(Math.max(0, Number(chart.total_notes) - (Number(m.great ?? 0) + Number(m.good ?? 0) + Number(m.bad ?? 0) + Number(m.miss ?? 0)))),
    myGreat: String(m.great ?? 0),
    myGood: String(m.good ?? 0),
    myBad: String(m.bad ?? 0),
    myMiss: String(m.miss ?? 0),
    myCombo: m.combo == null ? '' : String(m.combo),
    oppGreat: String(o.great ?? 0),
    oppGood: String(o.good ?? 0),
    oppBad: String(o.bad ?? 0),
    oppMiss: String(o.miss ?? 0),
    oppCombo: o.combo == null ? '' : String(o.combo),
  };
}
