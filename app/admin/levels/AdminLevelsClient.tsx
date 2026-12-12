'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LEVEL_REVISION_TEXT } from '@/lib/levelRevision';

interface Item {
  song: string;
  difficulty: string;
  from: string;
  to: string;
  status: 'update' | 'already' | 'mismatch' | 'not_found';
  current: string[];
}

interface Result {
  dryRun: boolean;
  parseErrors: string[];
  summary: { total: number; update: number; already: number; mismatch: number; not_found: number };
  updatedSongs: number;
  matchesUpdated: number;
  items: Item[];
}

// 難易度改定（レベル表現の拡張および見直し）を、曲に当てはめる画面
export default function AdminLevelsClient() {
  const [text, setText] = useState('');
  const [applyToMatches, setApplyToMatches] = useState(true);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const run = async (dryRun: boolean) => {
    if (!text.trim()) {
      setMessage('⚠️ 先に、改定の表を入れてください（「改定表を読み込む」）');
      return;
    }
    if (!dryRun && !confirm('曲のレベルを、新しい表記に書き換えます。よろしいですか？\n（先に「確認」で、見込みを見ておくことをおすすめします）')) return;

    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/admin/songs/revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, dryRun, applyToMatches, force }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(`❌ ${data.error || `失敗しました（${res.status}）`}`);
        if (data.parseErrors) setResult({ dryRun, parseErrors: data.parseErrors, summary: { total: 0, update: 0, already: 0, mismatch: 0, not_found: 0 }, updatedSongs: 0, matchesUpdated: 0, items: [] });
        return;
      }
      setResult(data);
      setMessage(
        dryRun
          ? '🔍 確認しました（まだ、何も変えていません）'
          : `✅ 適用しました：曲 ${data.updatedSongs} 件${applyToMatches ? `、対戦記録 ${data.matchesUpdated} 件` : ''}のレベルを書き換えました`
      );
    } catch (err) {
      console.error(err);
      setMessage('❌ 通信中にエラーが発生しました');
    } finally {
      setBusy(false);
    }
  };

  const itemsOf = (status: Item['status']) => result?.items.filter((i) => i.status === status) ?? [];
  const card = (label: string, value: number, cls: string) => (
    <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-3">
      <p className="text-[10px] text-slate-400">{label}</p>
      <p className={`text-2xl font-black font-mono ${cls}`}>{value}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080910] text-white pb-10 pt-8 px-4 md:px-6">
      <main className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black bg-gradient-to-r from-pink-400 to-cyan-400 bg-clip-text text-transparent">📈 難易度改定の適用</h1>
            <p className="text-[11px] text-slate-400 mt-1">
              「レベル表現の拡張および見直し」で、変わったレベル（「25+」のような表記が加わりました）を、登録済みの曲に反映します。
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/admin/songs" className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs transition">
              🎵 楽曲管理へ
            </Link>
            <Link href="/admin/home" className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-4 rounded-xl text-xs transition">
              👑 管理者ホームへ
            </Link>
          </div>
        </div>

        <section className="glass-panel border border-white/10 rounded-3xl p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-200">① 改定の表</p>
            <button
              type="button"
              onClick={() => {
                setText(LEVEL_REVISION_TEXT);
                setResult(null);
                setMessage('📄 改定表を読み込みました（342行）。「確認」を押してください');
              }}
              className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition"
            >
              改定表を読み込む
            </button>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            spellCheck={false}
            placeholder={'MASTER\n26→25+ 回る空うさぎ\n27→27+ タイムマシン\n（見出し EXPERT / MASTER / APPEND の下に、「旧→新 曲名」を、1行ずつ）'}
            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-[11px] font-mono leading-relaxed outline-none focus:border-cyan-500"
          />
          <p className="text-[10px] text-slate-500">
            書き方：見出しの行（EXPERT / MASTER / APPEND）で難易度が決まり、その下の「旧→新 曲名」が、その難易度の曲になります。表は、自由に直せます（足す・消す・直す）。
          </p>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-bold text-slate-200">② 設定</p>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={applyToMatches} onChange={(e) => setApplyToMatches(e.target.checked)} />
              <span>過去の対戦記録のレベルも、新しい表記に直す（分析で、新旧のレベルが混ざらないように。おすすめ）</span>
            </label>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={force} onChange={(e) => setForce(e.target.checked)} />
              <span>いまのレベルが、旧レベルと違う曲も、新しいレベルに直す（手で入れた値も、上書きされます。ふだんは、オフ）</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => run(true)}
              disabled={busy}
              className="bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-bold px-5 py-3 rounded-xl text-xs transition"
            >
              {busy ? '処理中...' : '🔍 確認する（まだ変えない）'}
            </button>
            <button
              type="button"
              onClick={() => run(false)}
              disabled={busy || !result || result.summary.update === 0 || !result.dryRun}
              className="bg-gradient-to-r from-pink-600 to-cyan-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl text-xs transition shadow-lg"
              title="先に「確認」をして、更新される曲が1件以上あるときだけ、押せます"
            >
              ✅ 適用する{result && result.dryRun ? `（${result.summary.update} 曲）` : ''}
            </button>
          </div>

          {message && <p className="text-xs text-cyan-300">{message}</p>}
        </section>

        {result && (
          <section className="glass-panel border border-white/10 rounded-3xl p-5 md:p-6 space-y-4">
            <p className="text-xs font-bold text-slate-200">③ 結果{result.dryRun ? '（見込み）' : '（適用済み）'}</p>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {card('表の行数', result.summary.total, 'text-white')}
              {card(result.dryRun ? '更新される' : '更新した', result.summary.update, 'text-cyan-300')}
              {card('すでに新しいレベル', result.summary.already, 'text-emerald-300')}
              {card('旧レベルと違う', result.summary.mismatch, 'text-amber-300')}
              {card('見つからない', result.summary.not_found, 'text-pink-300')}
            </div>

            {result.parseErrors.length > 0 && (
              <div className="bg-red-950/30 border border-red-500/30 rounded-xl p-3 text-[11px] text-red-200 space-y-1">
                <p className="font-bold">読み取れなかった行</p>
                {result.parseErrors.map((e, i) => (
                  <p key={i}>{e}</p>
                ))}
              </div>
            )}

            {itemsOf('mismatch').length > 0 && (
              <details open className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3">
                <summary className="text-[11px] font-bold text-amber-300 cursor-pointer">
                  旧レベルと違う曲（{itemsOf('mismatch').length}）— 手で入れた値や、すでに別のレベルになっている曲です
                </summary>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-300 max-h-64 overflow-y-auto">
                  {itemsOf('mismatch').map((i, idx) => (
                    <li key={idx}>
                      [{i.difficulty}] {i.song}　いま Lv.{i.current.join(' / ')}　（表：{i.from} → {i.to}）
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {itemsOf('not_found').length > 0 && (
              <details className="bg-pink-950/20 border border-pink-500/30 rounded-xl p-3">
                <summary className="text-[11px] font-bold text-pink-300 cursor-pointer">
                  登録されていない曲（{itemsOf('not_found').length}）— 曲名の表記が違うか、その難易度が、まだ登録されていません
                </summary>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-300 max-h-64 overflow-y-auto">
                  {itemsOf('not_found').map((i, idx) => (
                    <li key={idx}>
                      [{i.difficulty}] {i.song}　（{i.from} → {i.to}）
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {itemsOf('update').length > 0 && (
              <details className="bg-cyan-950/20 border border-cyan-500/30 rounded-xl p-3">
                <summary className="text-[11px] font-bold text-cyan-300 cursor-pointer">
                  {result.dryRun ? '更新される曲' : '更新した曲'}（{itemsOf('update').length}）
                </summary>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-300 max-h-64 overflow-y-auto">
                  {itemsOf('update').map((i, idx) => (
                    <li key={idx}>
                      [{i.difficulty}] {i.song}　{i.from} → {i.to}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
