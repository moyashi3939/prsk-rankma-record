'use client';

import { useState } from 'react';

export interface MatchRow {
  id: number;
  song_name: string;
  difficulty: string;
  level: string | number | null;
  result: string;
  is_opponent_higher: boolean;
  my_perf: number;
  my_great: number;
  my_good: number;
  my_bad: number;
  my_miss: number;
  opp_perf: number;
  opp_great: number;
  opp_good: number;
  opp_bad: number;
  opp_miss: number;
  my_combo?: number | null;
  opp_combo?: number | null;
  my_score: number;
  opp_score: number;
  season_id?: string | null;
  opp_disconnected?: boolean;
  created_at: string | Date;
}

const JUDGMENTS = [
  ['PERFECT', 'my_perf', 'opp_perf', 'text-pink-300'],
  ['GREAT', 'my_great', 'opp_great', 'text-amber-300'],
  ['GOOD', 'my_good', 'opp_good', 'text-emerald-300'],
  ['BAD', 'my_bad', 'opp_bad', 'text-blue-300'],
  ['MISS', 'my_miss', 'opp_miss', 'text-slate-300'],
] as const;

export default function MatchHistoryList({
  matches,
  showAchievementRate = false,
  emptyMessage = 'まだ対戦記録がありません。',
}: {
  matches: MatchRow[];
  showAchievementRate?: boolean;
  emptyMessage?: string;
}) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const [season, setSeason] = useState(''); // '' はすべてのシーズン

  // 対戦記録があるシーズンを、新しい順に並べる（matches は新しい順で届く）
  const seasons = Array.from(new Set(matches.map((m) => m.season_id).filter((s): s is string => !!s)));
  // 選んでいたシーズンが一覧から無くなったときは、すべて表示にする
  const selected = seasons.includes(season) ? season : '';
  const visible = selected ? matches.filter((m) => m.season_id === selected) : matches;

  if (matches.length === 0) {
    return <div className="glass-panel p-10 rounded-3xl border border-white/10 text-center text-sm text-slate-400">{emptyMessage}</div>;
  }

  const toggle = (id: number) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <div className="space-y-3">
      {seasons.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <label className="flex items-center gap-2">
            シーズン
            <select value={selected} onChange={(e) => setSeason(e.target.value)} className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-white">
              <option value="">すべて</option>
              {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <span className="text-slate-400">
            {visible.length}戦：{visible.filter((m) => String(m.result).includes('WIN')).length}勝 / {visible.filter((m) => m.result === 'LOSE').length}敗 / {visible.filter((m) => m.result === 'DRAW').length}分
          </span>
        </div>
      )}
      {visible.map((match) => {
        const isWin = String(match.result).includes('WIN');
        const isLose = match.result === 'LOSE';
        const notes = Number(match.my_perf || 0) + Number(match.my_great || 0) + Number(match.my_good || 0) + Number(match.my_bad || 0) + Number(match.my_miss || 0);
        const ap = notes > 0 && Number(match.my_perf || 0) === notes;
        const weightedJudgments = Number(match.my_perf || 0) * 100
          + Number(match.my_great || 0) * 75
          + Number(match.my_good || 0) * 50;
        const achievement = ap ? 101 : notes > 0 ? (weightedJudgments / (notes * 100)) * 101 : 0;
        const opened = expanded.has(match.id);
        const disconnected = !!match.opp_disconnected;
        const cardTone = isWin ? 'border-cyan-500/30 bg-cyan-950/10' : isLose ? 'border-pink-500/30 bg-pink-950/10' : 'border-white/10 bg-slate-900/40';

        return (
          <article key={match.id} className={`glass-panel rounded-2xl border ${cardTone}`}>
            <div className="p-4 md:p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <div className="flex items-center flex-wrap gap-2">
                  <span className={`text-xs font-black px-2.5 py-0.5 rounded-lg ${isWin ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : isLose ? 'bg-pink-500/20 text-pink-300 border border-pink-500/40' : 'bg-slate-800 text-slate-300'}`}>
                    {match.result}
                  </span>
                  {match.is_opponent_higher && <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold px-2 py-0.5 rounded-md">🔥格上</span>}
                  <span className="text-xs text-slate-400 font-mono">{new Date(match.created_at).toLocaleString('ja-JP')}</span>
                </div>
                <h2 className="text-base font-black text-white">{match.song_name}</h2>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="text-pink-400 font-bold">{match.difficulty}</span><span className="text-slate-500">/</span>
                  <span className="text-cyan-300 font-semibold">Lv.{match.level ?? '—'}</span>
                  {match.season_id && <span className="text-slate-500">/ {match.season_id}</span>}
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs font-mono">
                <div className="text-right min-w-24">
                  {showAchievementRate && <p className="text-emerald-300 text-[11px] font-bold mb-1">達成率 {achievement.toFixed(4)}%{ap ? '（SSS+）' : ''}</p>}
                  <p className="text-slate-400 text-[10px]">自分スコア</p>
                  <p className="text-cyan-300 font-bold text-sm">{match.my_score} pt</p>
                </div>
                <div className="text-slate-600 font-bold">VS</div>
                <div className="text-right min-w-24">
                  <p className="text-slate-400 text-[10px]">相手スコア</p>
                  <p className="text-pink-400 font-bold text-sm">{disconnected ? '通信切断' : `${match.opp_score} pt`}</p>
                  {disconnected && <p className="text-slate-400 text-[10px]">点差：測定不能</p>}
                </div>
              </div>

              <button type="button" onClick={() => toggle(match.id)} aria-expanded={opened} className="text-xs text-cyan-300 hover:text-cyan-100 border border-cyan-500/30 rounded-xl px-3 py-2 transition">
                {opened ? '詳細を閉じる' : '詳細を見る'}
              </button>
            </div>

            {opened && (
              <div className="border-t border-white/10 p-4 md:px-5 space-y-3">
                <p className="text-[11px] text-slate-400">判定の内訳</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <span className="text-slate-500">判定</span><span className="text-right text-cyan-200">自分</span><span className="text-right text-pink-200">相手</span>
                  {JUDGMENTS.map(([label, myKey, oppKey, color]) => (
                    <div key={label} className="contents">
                      <span className={color}>{label}</span>
                      <span className="text-right font-mono text-slate-200">{match[myKey]}</span>
                      <span className="text-right font-mono text-slate-200">{match[oppKey]}</span>
                    </div>
                  ))}
                  <span className="text-cyan-300">最大コンボ</span>
                  <span className="text-right font-mono text-slate-200">{match.my_combo ?? '—'}</span>
                  <span className="text-right font-mono text-slate-200">{match.opp_combo ?? '—'}</span>
                  <span className="text-cyan-300">残りライフ</span>
                  <span className="text-right font-mono text-slate-200">{Math.max(0, 1000 - (Number(match.my_miss || 0) * 80 + Number(match.my_bad || 0) * 50))}</span>
                  <span className="text-right font-mono text-slate-200">{disconnected ? '—' : Math.max(0, 1000 - (Number(match.opp_miss || 0) * 80 + Number(match.opp_bad || 0) * 50))}</span>
                </div>
                <p className="text-[10px] text-slate-500">総ノーツ数 {notes.toLocaleString()} ／ 自分の判定精度 {notes > 0 ? `${((Number(match.my_score || 0) / (3 * notes)) * 100).toFixed(4)}%` : '—'}{ap ? '（AP）' : ''}</p>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
