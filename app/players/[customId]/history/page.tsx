'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import MatchHistoryList, { type MatchRow } from '@/components/MatchHistoryList';

export default function FollowedPlayerHistoryPage() {
  const params = useParams<{ customId: string }>();
  const customId = params.customId;
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/players/${encodeURIComponent(customId)}/history`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        setMatches(await res.json());
      })
      .catch(() => setError('対戦履歴を表示できません。フォロー中のプレイヤーか、公開設定を確認してください。'))
      .finally(() => setLoading(false));
  }, [customId]);

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-6 text-white">
      <div className="flex justify-between items-center border-b border-white/10 pb-4"><div><h1 className="text-2xl font-black">📜 対戦履歴</h1><p className="text-xs text-slate-400 mt-1">@{customId}</p></div><Link href={`/players/${encodeURIComponent(customId)}`} className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs">← プロフィール</Link></div>
      {loading ? <p className="text-center py-12 text-sm text-slate-400">読み込み中...</p> : error ? <p className="text-center py-12 text-sm text-pink-300">{error}</p> : <MatchHistoryList matches={matches} emptyMessage="このプレイヤーの対戦記録はありません。" />}
    </div>
  );
}
