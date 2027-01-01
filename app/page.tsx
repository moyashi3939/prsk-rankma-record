'use client';

import { useState, useEffect } from 'react';
import RecordModal from '@/components/RecordModal';
import RankEditModal from '@/components/RankEditModal';
import Link from 'next/link';
import { FOOTER_NOTE, UPDATES } from '@/lib/siteContent';
import { toast, toastAfterReload } from '@/lib/toast';

const CLASSES = ['クラス 1', 'クラス 2', 'クラス 3', 'クラス 4'];
const latestUpdate = UPDATES[0] ?? null; // ホーム画面の「お知らせ」に出す、最新のアップデート情報

const RANKS = ['ルーキー', 'ブロンズ', 'シルバー', 'ゴールド', 'プラチナ', 'ダイヤモンド', 'マスター'];

export default function Home() {
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showPlacementModal, setShowPlacementModal] = useState(false);
  const [matchLogs, setMatchLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [rankData, setRankData] = useState({
    seasonId: 'Season 1',
    rankName: '判定マッチ',
    classIndex: 0,
    grains: 0,
    placementMatchesPlayed: 0,
    isPlacementCompleted: false,
    bonus: 0, // ランクポイントボーナス（0〜99。マスターにはない）
  });
  const [showRankEdit, setShowRankEdit] = useState(false); // ランク・粒の手動修正
  const [inboxCount, setInboxCount] = useState(0); // ショートカットで届いた、読み込み前の画像の数
  const [importOnOpen, setImportOnOpen] = useState(false); // 記録画面を開いたらすぐ、受信箱を読み込む

  const [stats, setStats] = useState({ wins: 0, losses: 0, draws: 0, totalMatches: 0 });

  // ショートカットで届いた画像の数（ログイン中のみ）
  useEffect(() => {
    fetch('/api/shortcut/inbox', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setInboxCount(data.length);
      })
      .catch(() => setInboxCount(0));
  }, []);

  // 最初の状態（判定マッチから / ランク指定）を選ぶ画面用
  const [setupDone, setSetupDone] = useState(true); // 読み込み前に一瞬表示されないよう、最初は true にしておく
  const [setupMode, setSetupMode] = useState<'choose' | 'rank'>('choose');
  const [setupRank, setSetupRank] = useState('ルーキー');
  const [setupClass, setSetupClass] = useState(0);
  const [setupGrains, setSetupGrains] = useState(0);
  const [setupBonus, setSetupBonus] = useState(0);
  const [setupSaving, setSetupSaving] = useState(false);

  // 初期データ＆ランク状態のロード
  useEffect(() => {
    Promise.all([
      fetch('/api/history').then((res) => res.json()),
      fetch('/api/rank').then((res) => res.json()),
    ])
      .then(([historyData, rankStatusData]) => {
        if (Array.isArray(historyData)) {
          // ホームの戦績と最近の対戦は、いまのシーズンの分だけ（全シーズンは履歴画面で見られる）
          const seasonLogs = historyData.filter((m: any) => m.season_id === rankStatusData?.seasonId);
          setMatchLogs(seasonLogs);
          let wins = 0, losses = 0, draws = 0;
          seasonLogs.forEach((m: any) => {
            if (m.result.includes('WIN')) wins++;
            else if (m.result === 'LOSE') losses++;
            else draws++;
          });
          setStats({ wins, losses, draws, totalMatches: seasonLogs.length });
        }

        if (rankStatusData && !rankStatusData.error) {
          setRankData({
            seasonId: rankStatusData.seasonId || 'Season 1',
            rankName: rankStatusData.rankName || '判定マッチ',
            classIndex: rankStatusData.classIndex ?? 0,
            grains: rankStatusData.grains ?? 0,
            placementMatchesPlayed: rankStatusData.placementMatchesPlayed ?? 0,
            isPlacementCompleted: rankStatusData.isPlacementCompleted ?? false,
            bonus: rankStatusData.bonus ?? 0,
          });
          setSetupDone(!!rankStatusData.setupDone);

          // 判定マッチは終わっているのにランクが未選択のとき（記録の削除などでこうなる）は、選んでもらう
          if (rankStatusData.isPlacementCompleted && rankStatusData.rankName === '判定マッチ') {
            setShowPlacementModal(true);
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('データ取得失敗:', err);
        setLoading(false);
      });
  }, []);

  const updateRankStatusOnServer = async (updatedData: any) => {
    try {
      await fetch('/api/rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData),
      });
    } catch (err) {
      console.error('ランク状態の保存に失敗:', err);
    }
  };

  // 対戦の記録。保存と、ランク・粒の更新は、サーバーで1回にまとめて行う（/api/matches）
  const handleRecordSubmit = async (recordData: any) => {
    try {
      const response = await fetch('/api/matches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recordData),
      });

      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json.detail ? `${json.error}：${json.detail}` : json.error || 'Failed to save match');

      // サーバーで計算された、最新のランク状態を表示に反映する
      const r = json.rankStatus;
      if (r) {
        // ランク・クラスが変わったら、お知らせする
        const order = RANKS as readonly string[];
        const beforeRank = order.indexOf(rankData.rankName);
        const afterRank = order.indexOf(r.rankName);
        if (rankData.isPlacementCompleted && beforeRank >= 0 && afterRank > beforeRank) {
          toast(`🎉 ランクアップ！ ${r.rankName}${r.rankName === 'マスター' ? '' : ` ${CLASSES[r.classIndex ?? 0]}`} に昇格しました`, 'success');
        } else if (rankData.isPlacementCompleted && r.rankName === rankData.rankName && r.classIndex > rankData.classIndex) {
          toast(`⬆️ クラスアップ！ ${CLASSES[r.classIndex]} になりました`, 'success');
        } else if (rankData.isPlacementCompleted && r.rankName === rankData.rankName && r.classIndex < rankData.classIndex) {
          toast(`⬇️ クラスダウン… ${CLASSES[r.classIndex]} になりました`, 'info');
        }

        setRankData({
          seasonId: r.seasonId || rankData.seasonId,
          rankName: r.rankName || '判定マッチ',
          classIndex: r.classIndex ?? 0,
          grains: r.grains ?? 0,
          placementMatchesPlayed: r.placementMatchesPlayed ?? 0,
          isPlacementCompleted: r.isPlacementCompleted ?? false,
          bonus: r.bonus ?? 0,
        });
        // 判定マッチが終わったら、ランクを選んでもらう
        if (r.isPlacementCompleted && r.rankName === '判定マッチ') setShowPlacementModal(true);
      }

      // 保存された勝敗（全ての同点条件が同じならDRAW）
      const saved: string = json.match?.result ?? recordData.result ?? '';
      setStats((prev) => ({
        wins: prev.wins + (saved.includes('WIN') ? 1 : 0),
        losses: prev.losses + (saved === 'LOSE' ? 1 : 0),
        draws: prev.draws + (saved === 'DRAW' ? 1 : 0),
        totalMatches: prev.totalMatches + 1,
      }));

      setMatchLogs((prev) => [json.match, ...prev]);
    } catch (error) {
      console.error('保存エラー:', error);
      toast(`対戦データの保存に失敗しました。${error instanceof Error && error.message ? `\n${error.message}` : ''}`, 'error');
    }
  };

  // 🗑️ 各レコードの個別削除処理（/api/matches の DELETE を呼ぶ）
  const handleDeleteRecord = async (recordId: number) => {
    if (!confirm('この対戦記録を削除しますか？\n（増減した粒やポイントも自動で巻き戻されます）')) return;

    try {
      const res = await fetch('/api/matches', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const r = data.rankStatus;
        let rankText = '';
        if (r) {
          rankText = !r.isPlacementCompleted
            ? `判定マッチ ${r.placementMatchesPlayed}/3戦`
            : r.rankName === 'マスター'
            ? `${r.rankName} ${r.grains}粒（ボーナス ${r.bonus ?? 0}）`
            : `${r.rankName} ${CLASSES[r.classIndex]} ${r.grains}粒（ボーナス ${r.bonus ?? 0}）`;
        }
        toastAfterReload(`レコードを削除し、ランクを巻き戻しました。${rankText ? `\n現在: ${rankText}` : ''}`, 'success');
        window.location.reload(); // 最新状態に反映するため再読み込み
      } else {
        const data = await res.json();
        toast(`削除に失敗しました：${data.error || '不明なエラー'}`, 'error');
      }
    } catch (err) {
      console.error('削除通信エラー:', err);
      toast('通信エラーが発生しました。', 'error');
    }
  };

  // 最初の状態を保存する（判定マッチから始める / ランクを指定して始める）
  const submitSetup = async (payload: any) => {
    setSetupSaving(true);
    try {
      const res = await fetch('/api/rank/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(`設定に失敗しました${data.error ? `：${data.error}` : ''}`, 'error');
        return;
      }
      const r = data.rankStatus;
      setRankData({
        seasonId: r.seasonId || 'Season 1',
        rankName: r.rankName || '判定マッチ',
        classIndex: r.classIndex ?? 0,
        grains: r.grains ?? 0,
        placementMatchesPlayed: r.placementMatchesPlayed ?? 0,
        isPlacementCompleted: r.isPlacementCompleted ?? false,
        bonus: r.bonus ?? 0,
      });
      setSetupDone(true);
      setSetupMode('choose');
    } catch (err) {
      console.error('最初の状態の設定エラー:', err);
      toast('設定中にエラーが発生しました。', 'error');
    } finally {
      setSetupSaving(false);
    }
  };

  const isSetupMaster = setupRank === 'マスター';

  const winRate = stats.totalMatches > 0 ? ((stats.wins / stats.totalMatches) * 100).toFixed(1) : '0.0';
  const isMaster = rankData.rankName === 'マスター';
  const isPlacement = !rankData.isPlacementCompleted;

  return (
    <div className="min-h-screen bg-[#080910] text-white selection:bg-pink-500 selection:text-white pb-16 pt-8 px-6 space-y-8">
      <main className="max-w-6xl mx-auto space-y-8">

        {/* 📢 お知らせ（最新のアップデート情報） */}
        {latestUpdate && (
          <Link
            href="/updates"
            className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl px-5 py-3 transition"
          >
            <span className="text-xs font-bold text-amber-300 shrink-0">📢 お知らせ</span>
            <span className="text-[11px] text-slate-400 font-mono shrink-0">{latestUpdate.date}</span>
            <span className="text-xs text-white truncate flex-1">{latestUpdate.title}</span>
            <span className="text-[11px] text-slate-400 shrink-0 hidden sm:inline">アップデート情報 →</span>
          </Link>
        )}

        {/* 📥 ショートカットで届いた画像（読み込み前）。読み込むと、ここで判定して、確信が持てるものは自動で登録する */}
        {inboxCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setImportOnOpen(true);
              setShowRecordModal(true);
            }}
            className="w-full flex items-center gap-3 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 rounded-2xl px-5 py-3 transition text-left"
          >
            <span className="text-xs font-bold text-amber-300 shrink-0">📥 受信箱</span>
            <span className="text-xs text-white flex-1">ショートカットで届いた画像が {inboxCount} 枚あります</span>
            <span className="text-[11px] font-bold text-amber-200 shrink-0">読み込む →</span>
          </button>
        )}

        {/* メインステージ・カード */}
        <div className="glass-panel rounded-3xl p-5 md:p-8 relative overflow-hidden neon-glow-pink border border-white/10">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
            <div>
              <div className="flex items-center space-x-3 mb-3">
                <span className="bg-pink-500/20 text-pink-300 border border-pink-500/40 px-4 py-1 rounded-full text-xs font-bold tracking-widest uppercase">
                  {rankData.seasonId}
                </span>
                <button
                  type="button"
                  onClick={() => setShowRankEdit(true)}
                  className="bg-white/10 hover:bg-white/20 border border-white/10 text-slate-200 px-3 py-1 rounded-full text-[11px] font-bold transition"
                >
                  ✏️ ランク・粒を修正
                </button>
                {isPlacement && (
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-full text-xs font-bold">
                    ⚔️ ランク判定マッチ進行中 ({rankData.placementMatchesPlayed}/3戦)
                  </span>
                )}
              </div>

              <h2 className="text-3xl md:text-5xl font-black tracking-tight text-white mb-2 flex flex-wrap items-baseline gap-x-3">
                <span>{rankData.rankName}</span>
                {!isMaster && !isPlacement && (
                  <span className="text-2xl text-cyan-400 font-bold">{CLASSES[rankData.classIndex]}</span>
                )}
              </h2>
              <p className="text-xs text-slate-400">
                {isPlacement 
                  ? '最初の3戦で実力を測定中！勝敗に関わらず最後まで戦い抜け！' 
                  : isMaster 
                  ? 'マスターランク帯：限界なき粒数無限蓄積モード（ボーナス100で、粒が1つ増えます）' 
                  : '5粒満タンからさらに1勝（6粒目）で昇格！次のクラスを目指そう'}
              </p>
            </div>

            {/* インジケーター */}
            <div className="bg-slate-900/80 border border-white/10 p-5 rounded-2xl flex flex-col items-center w-full md:w-auto md:min-w-[240px]">
              <span className="text-[11px] text-slate-400 mb-2 font-semibold uppercase tracking-wider">
                {isMaster ? '現在の累計ランク粒（無限）' : isPlacement ? '判定マッチ進捗' : '現在のランク粒'}
              </span>
              
              {isMaster ? (
                <>
                  <div className="text-3xl font-black text-amber-300 font-mono py-2">
                    💎 {rankData.grains} 粒
                  </div>
                  <div className="w-full mt-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>ランクポイントボーナス</span>
                      <span className="font-mono text-amber-300">{rankData.bonus} / 100</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden border border-white/5">
                      <div className="bg-gradient-to-r from-amber-400 to-pink-400 h-full transition-all duration-500" style={{ width: `${Math.min(rankData.bonus, 100)}%` }}></div>
                    </div>
                  </div>
                </>
              ) : isPlacement ? (
                <div className="flex space-x-2 mb-3">
                  {[1, 2, 3].map((num) => (
                    <div key={num} className={`w-9 h-10 rounded-lg border flex items-center justify-center font-mono font-bold ${num <= rankData.placementMatchesPlayed ? 'bg-amber-500 text-black border-amber-300' : 'bg-slate-800 text-slate-600'}`}>
                      {num}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex space-x-2 mb-3">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <div key={num} className={`w-7 h-9 rounded-lg border flex items-center justify-center transition-all ${num <= rankData.grains ? 'bg-gradient-to-t from-pink-600 to-cyan-400 border-white/40 shadow-[0_0_12px_rgba(6,182,212,0.5)] scale-105' : 'bg-slate-800/80 border-slate-700/50'}`}>
                        <span className={`text-xs font-bold ${num <= rankData.grains ? 'text-white' : 'text-slate-600'}`}>{num}</span>
                      </div>
                    ))}
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-white/5">
                    <div className="bg-gradient-to-r from-cyan-400 to-pink-500 h-full transition-all duration-500" style={{ width: `${(Math.min(rankData.grains, 5) / 5) * 100}%` }}></div>
                  </div>

                  {/* ランクポイントボーナス（100たまると粒が1つ増える） */}
                  <div className="w-full mt-3 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>ランクポイントボーナス</span>
                      <span className="font-mono text-amber-300">{rankData.bonus} / 100</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden border border-white/5">
                      <div className="bg-gradient-to-r from-amber-400 to-pink-400 h-full transition-all duration-500" style={{ width: `${Math.min(rankData.bonus, 100)}%` }}></div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* スタッツ群 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
          <div className="glass-panel p-5 md:p-6 rounded-3xl col-span-2 flex flex-col justify-between border border-white/15">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">通算勝率 (WIN RATE)</span>
            <div className="flex items-baseline space-x-4 my-4">
              <span className="text-4xl md:text-5xl font-black text-cyan-400 tracking-tighter">{winRate}%</span>
              <span className="text-sm text-slate-400">({stats.wins}勝 / {stats.losses}敗 / {stats.draws}分)</span>
            </div>
            <div className="w-full bg-slate-800/80 h-2.5 rounded-full overflow-hidden border border-white/5">
              <div className="bg-gradient-to-r from-cyan-400 to-pink-500 h-full" style={{ width: `${winRate}%` }}></div>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-3xl flex flex-col justify-between border border-white/15">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">総対戦試合数</span>
            <div className="my-3"><span className="text-3xl font-black text-white">#{stats.totalMatches}</span></div>
            <span className="text-[11px] text-slate-500">これまでのトータルマッチ</span>
          </div>

          <div className="glass-panel p-6 rounded-3xl flex flex-col justify-between border border-white/15">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">アナリティクス</span>
            <div className="my-3">
              <Link href="/analytics" className="text-xs font-bold text-cyan-400 hover:underline">
                → ニューラル分析を見る
              </Link>
            </div>
            <span className="text-[11px] text-slate-500">詳細な戦術データを閲覧</span>
          </div>
        </div>

        {/* 直近の対戦ログ */}
        <div className="glass-panel p-4 md:p-8 rounded-3xl space-y-5 md:space-y-6 border border-white/15">
          <div className="flex justify-between items-center">
            <h3 className="font-extrabold text-lg text-white tracking-wide">直近の対戦ログ</h3>
            <button
              onClick={() => setShowRecordModal(true)}
              className="bg-gradient-to-r from-pink-600 to-cyan-500 hover:from-pink-500 hover:to-cyan-400 text-white font-bold py-2 px-5 rounded-xl shadow-lg shadow-pink-600/20 text-xs transition transform hover:scale-105"
            >
              + 試合を記録する
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8 text-slate-500 text-xs">読み込み中...</div>
          ) : matchLogs.length === 0 ? (
            <div className="border border-dashed border-white/10 rounded-2xl p-12 text-center text-slate-500 text-sm">
              まだ対戦記録がありません。「+ 試合を記録する」から最初のスコアを刻みましょう！
            </div>
          ) : (
            <div className="space-y-3">
              {matchLogs.slice(0, 5).map((log) => {
                const scoreDiff = (log.my_score ?? log.myScore) - (log.opp_score ?? log.oppScore);
                const disconnected = !!log.opp_disconnected;
                const diffText = disconnected ? '測定不能' : `${scoreDiff > 0 ? `+${scoreDiff}` : scoreDiff} pt`;
                const isWin = log.result.includes('WIN');

                return (
                  <div key={log.id} className="bg-slate-900/60 border border-white/10 p-4 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex items-center space-x-4">
                      <span className={`px-3 py-1 rounded-xl text-xs font-black tracking-wider shrink-0 ${isWin ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-pink-500/20 text-pink-300 border border-pink-500/40'}`}>
                        {log.result}
                      </span>
                      <div>
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <h4 className="font-bold text-white text-sm">{log.song_name || log.songName}</h4>
                          <span className="text-xs text-slate-400">({log.difficulty} Lv.{log.level})</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 font-mono">
                          自分: <span className="text-cyan-300 font-bold">{log.my_score ?? log.myScore} pt</span> vs 相手: <span className="text-pink-300 font-bold">{disconnected ? '通信切断' : `${log.opp_score ?? log.oppScore} pt`}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 self-end md:self-auto">
                      <div className="bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5 font-mono">
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider">点差:</span>
                        <span className={`text-xs font-black ml-1 ${disconnected ? 'text-slate-400' : scoreDiff > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{diffText}</span>
                      </div>
                      
                      {/* 🗑️ 削除ボタン */}
                      <button
                        type="button"
                        onClick={() => handleDeleteRecord(log.id)}
                        className="bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/30 p-2 rounded-xl text-xs transition"
                        title="この記録を削除する"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* フッター：アップデート情報・利用規約・スペシャルサンクス */}
        <footer className="border-t border-white/10 pt-6 space-y-3 text-center">
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs">
            <Link href="/updates" className="text-slate-400 hover:text-white transition">
              📢 アップデート情報
            </Link>
            <Link href="/terms" className="text-slate-400 hover:text-white transition">
              📄 利用規約
            </Link>
            <Link href="/credits" className="text-slate-400 hover:text-white transition">
              🎉 スペシャルサンクス
            </Link>
          </nav>
          {FOOTER_NOTE && <p className="text-[10px] text-slate-500">{FOOTER_NOTE}</p>}
        </footer>
      </main>

      <RecordModal
        isOpen={showRecordModal}
        onClose={() => {
          setShowRecordModal(false);
          setImportOnOpen(false);
        }}
        onSubmit={handleRecordSubmit}
        rankName={rankData.isPlacementCompleted ? rankData.rankName : null}
        autoImport={importOnOpen}
      />

      {/* ランク・粒・ボーナスの手動修正 */}
      <RankEditModal
        isOpen={showRankEdit}
        initial={rankData}
        onClose={() => setShowRankEdit(false)}
        onSaved={(r) => {
          if (!r) return;
          setRankData({
            seasonId: r.seasonId || rankData.seasonId,
            rankName: r.rankName || '判定マッチ',
            classIndex: r.classIndex ?? 0,
            grains: r.grains ?? 0,
            placementMatchesPlayed: r.placementMatchesPlayed ?? 0,
            isPlacementCompleted: r.isPlacementCompleted ?? false,
            bonus: r.bonus ?? 0,
          });
          setSetupDone(true);
        }}
      />

      {/* 最初の状態を選ぶモーダル（初めて使うとき・データ初期化のあと） */}
      {!loading &&
        !setupDone &&
        !rankData.isPlacementCompleted &&
        rankData.placementMatchesPlayed === 0 && (
          <div className="fixed inset-0 bg-[#080910]/90 backdrop-blur-xl z-50 flex items-center justify-center p-4">
            <div className="glass-panel border border-cyan-500/40 rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-6 neon-glow-cyan">
              <div>
                <h3 className="text-xl font-black text-cyan-300">🎮 最初の状態を選んでください</h3>
                <p className="text-xs text-slate-300 mt-1">
                  ここから対戦記録をつけていきます。途中から使い始める場合は、いまのランクを指定できます。
                </p>
              </div>

              {setupMode === 'choose' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={setupSaving}
                    onClick={() => submitSetup({ mode: 'placement' })}
                    className="w-full bg-gradient-to-r from-pink-600 to-cyan-500 hover:from-pink-500 hover:to-cyan-400 disabled:opacity-50 text-white font-black py-4 rounded-xl text-sm transition shadow-lg shadow-cyan-500/20"
                  >
                    ⚔️ 判定マッチから始める
                    <span className="block text-[10px] font-normal text-white/80 mt-0.5">最初の3戦で実力を測定します</span>
                  </button>
                  <button
                    type="button"
                    disabled={setupSaving}
                    onClick={() => setSetupMode('rank')}
                    className="w-full bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-black py-4 rounded-xl text-sm transition border border-white/10"
                  >
                    🎯 ランクを指定して始める
                    <span className="block text-[10px] font-normal text-slate-300 mt-0.5">ランク・クラス・粒を決めて、途中から記録します</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4 text-left">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">ランク</label>
                    <select
                      value={setupRank}
                      onChange={(e) => {
                        setSetupRank(e.target.value);
                        if (e.target.value !== 'マスター') setSetupGrains((g) => Math.min(g, 5));
                      }}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                    >
                      {RANKS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!isSetupMaster && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">クラス</label>
                      <select
                        value={setupClass}
                        onChange={(e) => setSetupClass(parseInt(e.target.value, 10))}
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                      >
                        {CLASSES.map((c, idx) => (
                          <option key={c} value={idx}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      {isSetupMaster ? '粒（マスターは累計。上限なし）' : '粒（0〜5）'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={isSetupMaster ? undefined : 5}
                      value={setupGrains}
                      onChange={(e) => {
                        const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                        setSetupGrains(isSetupMaster ? n : Math.min(n, 5));
                      }}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      ランクポイントボーナス（0〜99。100たまると粒が1つ増えます）
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={setupBonus}
                      onChange={(e) => {
                        const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                        setSetupBonus(Math.min(n, 99));
                      }}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      disabled={setupSaving}
                      onClick={() => setSetupMode('choose')}
                      className="flex-1 bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-xs transition"
                    >
                      戻る
                    </button>
                    <button
                      type="button"
                      disabled={setupSaving}
                      onClick={() =>
                        submitSetup({ mode: 'rank', rankName: setupRank, classIndex: setupClass, grains: setupGrains, bonus: setupBonus })
                      }
                      className="flex-[2] bg-gradient-to-r from-pink-600 to-cyan-500 hover:from-pink-500 hover:to-cyan-400 disabled:opacity-50 text-white font-black py-3 rounded-xl text-xs tracking-wider transition shadow-lg shadow-cyan-500/20"
                    >
                      {setupSaving ? '設定中...' : 'この状態で始める'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* 判定マッチ完了後のランク＆クラス設定モーダル */}
      {showPlacementModal && (
        <div className="fixed inset-0 bg-[#080910]/90 backdrop-blur-xl z-50 flex items-center justify-center p-4">
          <div className="glass-panel border border-cyan-500/40 rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-6 neon-glow-cyan">
            <div>
              <h3 className="text-xl font-black text-cyan-300">⚔️ ランク判定マッチ完了！</h3>
              <p className="text-xs text-slate-300 mt-1">
                3戦の判定マッチお疲れ様でした！あなたが最初所属するランクとクラスを選択してください。
              </p>
            </div>

            <div className="space-y-4 text-left">
              {/* ランク選択 */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">初期ランク</label>
                <select
                  id="selected-rank"
                  onChange={(e) => {
                    const classContainer = document.getElementById('selected-class-container');
                    if (classContainer) {
                      if (e.target.value === 'マスター') {
                        classContainer.classList.add('hidden');
                      } else {
                        classContainer.classList.remove('hidden');
                      }
                    }
                  }}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                >
                  {RANKS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* クラス選択（マスター以外で表示） */}
              <div id="selected-class-container">
                <label className="block text-xs font-semibold text-slate-400 mb-1">初期クラス</label>
                <select
                  id="selected-class"
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-cyan-500"
                >
                  {CLASSES.map((c, idx) => (
                    <option key={c} value={idx}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={async () => {
                const rankEl = document.getElementById('selected-rank') as HTMLSelectElement;
                const classEl = document.getElementById('selected-class') as HTMLSelectElement;
                
                const chosenRank = rankEl ? rankEl.value : 'ダイヤモンド';
                const chosenClassIndex = classEl ? parseInt(classEl.value, 10) : 0;
                
                const isChosenMaster = chosenRank === 'マスター';

                const updated = {
                  ...rankData,
                  rankName: chosenRank,
                  classIndex: isChosenMaster ? 0 : chosenClassIndex,
                  grains: 1, // ★配属直後は1粒固定
                  bonus: 0, // ボーナスも0から
                  isPlacementCompleted: true,
                };

                setRankData(updated);
                // 選んだランクも覚えておく（対戦記録を削除したときに、最初から計算し直すのに使う）
                await updateRankStatusOnServer({
                  ...updated,
                  placementRankName: chosenRank,
                  placementClassIndex: isChosenMaster ? 0 : chosenClassIndex,
                });
                setShowPlacementModal(false);
              }}
              className="w-full bg-gradient-to-r from-pink-600 to-cyan-500 hover:from-pink-500 hover:to-cyan-400 text-white font-black py-3 rounded-xl text-xs tracking-wider transition shadow-lg shadow-cyan-500/20"
            >
              ランク・クラスを決定してスタート
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
