'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { byDifficulty, songStats, streaks, summarize, type AMatch } from '@/lib/analytics';
import { formatLevel } from '@/lib/levels';

interface AnalyticsData { matches: AMatch[]; seasons: string[] }

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4"><p className="text-[10px] font-bold text-slate-400">{label}</p><p className="text-2xl font-black font-mono mt-1 text-cyan-200">{value}</p><p className="text-[10px] text-slate-500 mt-1">{note}</p></div>;
}

export default function FollowedPlayerAnalyticsPage() {
  const params = useParams<{ customId: string }>();
  const customId = params.customId;
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [season, setSeason] = useState('all');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/players/${encodeURIComponent(customId)}/analytics`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        setData(await res.json());
      })
      .catch(() => setError('分析を表示できません。フォロー中のプレイヤーか、公開設定を確認してください。'));
  }, [customId]);

  const matches = useMemo(() => data?.matches.filter((match) => season === 'all' || match.seasonId === season) ?? [], [data, season]);
  if (error) return <p className="text-center text-sm text-pink-300 py-20">{error}</p>;
  if (!data) return <p className="text-center text-sm text-slate-400 py-20">分析を読み込み中...</p>;

  const summary = summarize(matches);
  const streak = streaks(matches);
  const difficulties = byDifficulty(matches).sort((a, b) => b.total - a.total);
  const songs = songStats(matches).filter((song) => song.total >= 2).sort((a, b) => b.total - a.total || b.winRate - a.winRate).slice(0, 8);
  const recent = matches.slice(-20);
  const streakLabel = streak.currentType === 'W' ? `${streak.current}連勝中` : streak.currentType === 'L' ? `${streak.current}連敗中` : '記録なし';

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-6 text-white">
      <div className="flex justify-between items-center border-b border-white/10 pb-4"><div><h1 className="text-2xl font-black bg-gradient-to-r from-pink-400 to-cyan-400 bg-clip-text text-transparent">📊 対戦分析</h1><p className="text-xs text-slate-400 mt-1">@{customId} の対戦記録</p></div><Link href={`/players/${encodeURIComponent(customId)}`} className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs">← プロフィール</Link></div>

      {data.seasons.length > 1 && <label className="flex items-center gap-2 text-xs text-slate-300">シーズン
        <select value={season} onChange={(event) => setSeason(event.target.value)} className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-white"><option value="all">全期間</option>{data.seasons.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </label>}

      {matches.length === 0 ? <p className="text-center py-16 text-sm text-slate-400">この条件の対戦記録はありません。</p> : <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Metric label="勝率" value={`${summary.winRate.toFixed(1)}%`} note={`${summary.wins}勝 ${summary.losses}敗 ${summary.draws}分 / ${summary.total}戦`} />
          <Metric label="平均精度" value={`${summary.accuracy.toFixed(2)}%`} note="満点スコアに対する割合" />
          <Metric label="ALL PERFECT" value={`${summary.apCount}回`} note={`AP率 ${summary.apRate.toFixed(1)}%`} />
          <Metric label="連勝・連敗" value={streakLabel} note={`最高 ${streak.bestWin}連勝 / 最多 ${streak.bestLose}連敗`} />
        </div>

        <section className="glass-panel p-5 rounded-3xl border border-white/10 space-y-3">
          <div><h2 className="font-bold text-sm">難易度ごとの成績</h2><p className="text-[10px] text-slate-500 mt-1">プレイ回数・勝率・精度</p></div>
          {difficulties.length === 0 ? <p className="text-xs text-slate-400">集計できる記録がありません。</p> : <div className="space-y-2">{difficulties.map((item) => <div key={item.key} className="grid grid-cols-[5rem_1fr_auto] gap-3 items-center text-xs"><span className="font-bold text-cyan-200">{item.label}</span><div className="h-2 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-gradient-to-r from-pink-500 to-cyan-400" style={{ width: `${Math.max(0, Math.min(100, item.winRate))}%` }} /></div><span className="text-right text-slate-300">{item.winRate.toFixed(1)}%・{item.total}戦</span></div>)}</div>}
        </section>

        <section className="glass-panel p-5 rounded-3xl border border-white/10 space-y-3"><div><h2 className="font-bold text-sm">よくプレイする曲</h2><p className="text-[10px] text-slate-500 mt-1">2戦以上の曲を回数順に表示</p></div>
          {songs.length === 0 ? <p className="text-xs text-slate-400">曲ごとの比較には、各曲2戦以上が必要です。</p> : <div className="divide-y divide-white/5">{songs.map((song) => <div key={song.key} className="py-2 flex justify-between gap-3 text-xs"><span className="text-slate-200">{song.name} <span className="text-slate-500">({song.difficulty}{song.level !== null ? ` Lv.${formatLevel(song.level)}` : ''})</span></span><span className="text-cyan-200 whitespace-nowrap">{song.winRate.toFixed(1)}%・{song.total}戦</span></div>)}</div>}
        </section>

        <section className="glass-panel p-5 rounded-3xl border border-white/10 space-y-3"><h2 className="font-bold text-sm">直近20戦</h2><div className="flex flex-wrap gap-1.5">{recent.map((match) => <span key={match.id} title={match.songName} className={`w-8 h-8 rounded-lg grid place-items-center text-[10px] font-black ${match.outcome === 'W' ? 'bg-cyan-500/20 text-cyan-200' : match.outcome === 'L' ? 'bg-pink-500/20 text-pink-200' : 'bg-slate-700 text-slate-300'}`}>{match.outcome}</span>)}</div><p className="text-[10px] text-slate-500">W 勝ち・L 負け・D 引き分け</p></section>
      </>}
    </div>
  );
}
