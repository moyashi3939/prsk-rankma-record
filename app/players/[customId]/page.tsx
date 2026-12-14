'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import PlayerLinks from '@/components/PlayerLinks';

interface PlayerProfile {
  userName: string;
  customId: string;
  userId: string;
  twitterUrl: string;
  youtubeUrl: string;
  otherUrl: string;
  privacy: 'public' | 'anonymous';
  rankName: string;
  classIndex: number;
  grains: number;
  seasonId: string;
}

export default function FollowedPlayerProfilePage() {
  const params = useParams<{ customId: string }>();
  const customId = params.customId;
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/players/${encodeURIComponent(customId)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        setProfile(await res.json());
      })
      .catch(() => setError('プロフィールを表示できません。フォロー中のプレイヤーか、公開設定を確認してください。'))
      .finally(() => setLoading(false));
  }, [customId]);

  if (loading) return <p className="text-center text-sm text-slate-400 py-20">プロフィールを読み込み中...</p>;
  if (error || !profile) return <div className="max-w-xl mx-auto text-center py-20 space-y-4"><p className="text-sm text-pink-300">{error || 'プロフィールを表示できません。'}</p><Link href="/settings" className="inline-block text-cyan-300 text-xs hover:underline">設定のフォロー一覧へ戻る</Link></div>;

  const links = { twitter: profile.twitterUrl, youtube: profile.youtubeUrl, other: profile.otherUrl };
  const base = `/players/${encodeURIComponent(profile.customId)}`;

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-6 text-white">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div><h1 className="text-2xl font-black bg-gradient-to-r from-pink-400 to-cyan-400 bg-clip-text text-transparent">プレイヤープロフィール</h1><p className="text-xs text-slate-400 mt-1">フォロー中のプレイヤー</p></div>
        <Link href="/settings" className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs transition">← フォロー一覧</Link>
      </div>

      <section className="glass-panel p-6 md:p-8 rounded-3xl border border-white/10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">{profile.privacy === 'anonymous' ? '匿名プロフィール' : 'プロフィール'}</p>
            <h2 className="text-2xl font-black mt-1">{profile.userName}</h2>
            <p className="text-sm text-cyan-300 font-mono mt-1">@{profile.customId}</p>
            {profile.userId && <p className="text-xs text-slate-300 font-mono mt-2">プロセカID: {profile.userId}</p>}
            <PlayerLinks links={links} />
          </div>
          <div className="text-right rounded-2xl border border-white/10 bg-slate-950/60 p-4 min-w-40">
            <p className="text-[10px] text-slate-400">{profile.seasonId}</p>
            <p className="text-sm font-black text-pink-300 mt-1">{profile.rankName}</p>
            {profile.rankName !== '判定マッチ' && <p className="text-xs text-slate-300">Class {profile.classIndex}</p>}
            <p className="text-xs font-mono text-cyan-300 mt-2">💎 {profile.grains} 粒</p>
          </div>
        </div>
        <p className="text-[10px] text-slate-500">メールアドレスはプロフィールに表示されません。</p>
      </section>

      <div className="grid sm:grid-cols-2 gap-3">
        <Link href={`${base}/history`} className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-cyan-400/50 transition"><span className="text-2xl">📜</span><h2 className="font-bold mt-2">対戦履歴を見る</h2><p className="text-xs text-slate-400 mt-1">各試合のスコアと判定の内訳</p></Link>
        <Link href={`${base}/analytics`} className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-pink-400/50 transition"><span className="text-2xl">📊</span><h2 className="font-bold mt-2">対戦分析を見る</h2><p className="text-xs text-slate-400 mt-1">勝率、精度、難易度・曲ごとの成績</p></Link>
      </div>
    </div>
  );
}
