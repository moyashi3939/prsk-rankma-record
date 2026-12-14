'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import MatchHistoryList, { type MatchRow } from '@/components/MatchHistoryList';

export default function HistoryPage() {
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/history', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (Array.isArray(data)) setMatches(data);
      })
      .catch((err) => {
        console.error('対戦履歴の取得に失敗:', err);
        setError('対戦履歴を読み込めませんでした。');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-6 text-white">
      <div className="flex justify-between items-center border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-black bg-gradient-to-r from-pink-400 to-cyan-400 bg-clip-text text-transparent">📜 対戦履歴一覧</h1>
          <p className="text-xs text-slate-400 mt-1">自分の戦績と、各試合の判定の内訳です。APの達成率は101.0000%で表示します。</p>
        </div>
        <Link href="/" className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs transition">← ホームに戻る</Link>
      </div>

      {loading ? <div className="text-center py-12 text-slate-400 text-sm">読み込み中...</div> : error ? (
        <div className="text-center py-12 text-pink-300 text-sm">{error}</div>
      ) : (
        <MatchHistoryList matches={matches} showAchievementRate emptyMessage="まだ対戦レコードがありません。ホーム画面の「新規記録」から記録できます。" />
      )}
    </div>
  );
}
