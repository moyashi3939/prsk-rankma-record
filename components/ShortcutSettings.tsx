'use client';

import { useEffect, useState } from 'react';
import { SHORTCUT_TEMPLATE_URL } from '@/lib/siteContent';

interface TokenStatus {
  hasToken: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
}

const formatDate = (value: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('ja-JP');
};

// iOSショートカット連携の設定（トークンの発行・無効化と、ショートカットの作り方）
// ログイン中のユーザーにだけ表示する
export default function ShortcutSettings() {
  const [status, setStatus] = useState<TokenStatus | null>(null);
  const [newToken, setNewToken] = useState<string | null>(null); // 発行した直後だけ表示する
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [origin, setOrigin] = useState('');

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/tokens', { cache: 'no-store' });
      if (res.ok) setStatus(await res.json());
    } catch (err) {
      console.error('トークン状態の取得に失敗:', err);
    }
  };

  useEffect(() => {
    setOrigin(window.location.origin);
    fetchStatus();
  }, []);

  const handleIssue = async () => {
    if (status?.hasToken && !confirm('トークンを再発行しますか？\n古いトークンは使えなくなるので、ショートカットのトークンも入れ替えてください。')) {
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/tokens', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(`❌ 発行に失敗しました（${res.status}${data.error ? '：' + data.error : ''}）`);
        return;
      }
      setNewToken(data.token);
      await fetchStatus();
    } catch (err) {
      console.error(err);
      setMessage('❌ 発行中にエラーが発生しました。');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!confirm('トークンを無効にしますか？\nショートカットからの送信ができなくなります。')) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/tokens', { method: 'DELETE' });
      if (res.ok) {
        setNewToken(null);
        setMessage('🗑️ トークンを無効にしました。');
        await fetchStatus();
      } else {
        setMessage(`❌ 無効化に失敗しました（${res.status}）`);
      }
    } catch (err) {
      console.error(err);
      setMessage('❌ 無効化中にエラーが発生しました。');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(`📋 ${label}をコピーしました`);
    } catch {
      setMessage('コピーできませんでした。欄を長押し（クリック）して、手動でコピーしてください。');
    }
  };

  const uploadUrl = `${origin}/api/shortcut/upload`;
  const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');

  return (
    <div className="glass-panel p-6 rounded-3xl border border-emerald-500/30 bg-emerald-950/10 space-y-4">
      <h3 className="text-lg font-black text-emerald-400 flex items-center space-x-2">
        <span>📱 iOSショートカット連携</span>
      </h3>
      <p className="text-xs text-slate-400">
        iPhone の「ショートカット」から、リザルト画面のスクショを、このアプリに<b className="text-emerald-300">送るだけ</b>です。送った画像は「受信箱」に届き、
        <b className="text-emerald-300">アプリで読み込むとき</b>に、リザルト画面か・数字・曲を判定します。確信が持てるものは、そのまま自動で登録し、
        エラー（リザルト画面でない画像など）や、自信が低いものは、1枚ずつ確認できます。同じ画像を2回送っても、二重には届きません。
        トークンは、ログインしているあなた専用です。
      </p>

      {message && <p className="text-xs font-bold text-emerald-300">{message}</p>}

      {/* トークン */}
      <div className="space-y-3">
        <div className="text-xs text-slate-300 space-y-1">
          <p>
            状態：{status?.hasToken ? <span className="text-emerald-400 font-bold">発行済み</span> : <span className="text-slate-500">未発行</span>}
          </p>
          {status?.hasToken && (
            <p className="text-[10px] text-slate-500">
              発行: {formatDate(status.createdAt)} ／ 最後に使った日時: {formatDate(status.lastUsedAt)}
            </p>
          )}
        </div>

        {newToken && (
          <div className="bg-black/40 border border-emerald-500/40 rounded-xl p-3 space-y-2">
            <p className="text-[11px] text-amber-300 font-bold">
              ⚠️ このトークンは、いま1度しか表示されません。コピーして、ショートカットに貼り付けてください。
            </p>
            <input
              readOnly
              value={newToken}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-[11px] font-mono text-emerald-200"
            />
            <button
              type="button"
              onClick={() => copy(newToken, 'トークン')}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-lg text-xs transition"
            >
              トークンをコピー
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleIssue}
            disabled={busy}
            className="bg-emerald-700/60 hover:bg-emerald-600/70 disabled:opacity-50 border border-emerald-500/40 text-white font-bold px-4 py-2 rounded-xl text-xs transition"
          >
            {status?.hasToken ? 'トークンを再発行する' : 'トークンを発行する'}
          </button>
          {status?.hasToken && (
            <button
              type="button"
              onClick={handleRevoke}
              disabled={busy}
              className="bg-red-950/40 hover:bg-red-900/50 disabled:opacity-50 text-red-300 border border-red-500/30 font-bold px-4 py-2 rounded-xl text-xs transition"
            >
              無効にする
            </button>
          )}
        </div>
      </div>

      {/* 送信先URL */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold text-slate-300">送信先のURL</p>
        <div className="flex gap-2">
          <input
            readOnly
            value={uploadUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-[11px] font-mono text-slate-200"
          />
          <button
            type="button"
            onClick={() => copy(uploadUrl, 'URL')}
            className="bg-white/10 hover:bg-white/20 text-white font-bold px-3 py-2 rounded-lg text-xs transition shrink-0"
          >
            コピー
          </button>
        </div>
        {isLocalhost && (
          <p className="text-[10px] text-amber-300">
            ⚠️ いまは localhost で開いているので、このURLは iPhone からは届きません。同じWi-Fiにつないだ状態で、PCのIPアドレス
            （例: http://192.168.x.x:3000/api/shortcut/upload）に置き換えてください。公開したあとは、公開先のURLを使います。
          </p>
        )}
      </div>

      {/* ショートカットの作り方 */}
      {/* ワンタップで追加（管理者が、配布用ショートカットのリンクを設定しているとき） */}
      {SHORTCUT_TEMPLATE_URL && (
        <a
          href={SHORTCUT_TEMPLATE_URL}
          className="block text-center bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold py-3 rounded-xl text-sm transition shadow-lg"
        >
          📲 ショートカットを追加する（トークンを入れるだけ）
        </a>
      )}

      {/* ショートカットの作り方 */}
      <details className="bg-black/30 border border-white/10 rounded-xl p-4 text-xs text-slate-300">
        <summary className="cursor-pointer font-bold text-emerald-300">ショートカットの作り方（自分で作るとき）</summary>
        <ol className="list-decimal pl-5 mt-3 space-y-2 leading-relaxed">
          <li>iPhone の「ショートカット」アプリで、新しいショートカットを作ります。</li>
          <li>
            アクション「<b>テキスト</b>」を追加して、上で発行した<b>トークン</b>を貼り付けます（ほかのアクションが、このテキストを使います）。
          </li>
          <li>
            アクション「<b>スクリーンショットを撮る</b>」を追加します（写真から送りたいときは、共有シートから画像を受け取る形にします）。
          </li>
          <li>
            アクション「<b>イメージを変換</b>」を追加して、形式を <b>JPEG</b> にします（HEIC のままだと送れません）。
          </li>
          <li>
            アクション「<b>URLの内容を取得</b>」を追加して、次のように設定します。
            <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-400">
              <li>URL：上の「送信先のURL」</li>
              <li>方法：<b>POST</b></li>
              <li>ヘッダ：名前 <code>Authorization</code>、値 <code>Bearer ＋ 空白 ＋ トークン（手順2のテキスト）</code></li>
              <li>本文を要求：<b>フォーム</b> → 「新規フィールドを追加」→ <b>ファイル</b>、キー <code>image</code>、値「変換されたイメージ」</li>
            </ul>
          </li>
          <li>
            アクション「<b>辞書から値を取得</b>」を2つ追加して、結果の <code>error</code> と <code>message</code> を取り出します。
          </li>
          <li>
            アクション「<b>If</b>」で、<code>error</code>（辞書から取り出した値）が <b>false</b> のとき → 「<b>アラートを表示</b>」で <code>message</code> を表示します。
            ※ レスポンスの文章（<code>"error":false</code>）と、文字どおりに比べる作り方は、書き間違い（<code>false</code> が <code>fakes</code> になるなど）や、空白の違いで、いつも「その他の場合」になりがちです。「辞書から値を取得」で <code>error</code> を取り出して比べてください。
            そうでなければ（その他の場合）→ 「<b>アラートを表示</b>」で <code>message</code> を表示します（トークン違い・画像が大きすぎる、などのとき）。
            ショートカットは、<b>送るだけ</b>です。リザルト画面かどうかの判定は、アプリで読み込むときに行います。
          </li>
          <li>背面タップやアクションボタンに、このショートカットを割り当てます。</li>
        </ol>
        <div className="mt-3 space-y-1 text-[10px] text-slate-500">
          <p>※ 返ってくる <code>status</code> は、<code>received</code>（受信箱に保存した）／<code>duplicate</code>（送信済み）／<code>error</code>（送れなかった）のどれかです。</p>
          <p>
            ※ 登録できたときだけ、スクリーンショットを「写真」に保存したいときは、「If」の <code>saved</code> が <b>true</b> のときに、アクション
            「<b>写真アルバムに保存</b>」をつなぎます。
          </p>
          <p>
            ※ アクセスガイド中でも結果を見たいときは、手順7の「アラートを表示」のほかに、アクション「<b>テキストを読み上げ</b>」に
            <code> message</code> をつなぐ方法があります（アクセスガイド中に表示・再生されるかは、お使いの環境で試してください）。
          </p>
          <p>※ アクションの表示名は、iOS のバージョンで少し違うことがあります。届いた画像は、ホーム画面の「📥 受信箱」、または記録画面の「📥 ショートカットで届いた画像」から読み込めます。</p>
        </div>
      </details>

      {/* つながらないとき */}
      <details className="bg-black/30 border border-amber-500/30 rounded-xl p-4 text-xs text-slate-300">
        <summary className="cursor-pointer font-bold text-amber-300">「ネットワーク接続エラー」が出るとき</summary>
        <div className="mt-3 space-y-3 leading-relaxed">
          <p className="text-slate-400">
            このエラーは、ショートカットから<b className="text-slate-200">サーバーまで、リクエストが届いていない</b>、または<b className="text-slate-200">途中で切れた</b>ときに出ます。
            「ネットワーク接続が切れました」は、画像を送っている途中で、つながりが切れたことを表します。次の順に、確かめてください。
          </p>
          <ul className="list-disc pl-5 space-y-1 text-amber-200/90">
            <li>
              <b>ヘッダの <code>Authorization</code> の値の綴りを、確かめてください。</b>
              <code>Bearer</code>（b-e-a-r-e-r）が正しく、<code>Beater</code> などの書き間違いや、トークンの付け忘れがあると、サーバーが、画像を受け取る前に断るため、
              「ネットワーク接続が切れました」と出ることがあります。
            </li>
            <li>
              「本文を要求：フォーム」の <code>image</code> の行に、<b>値（変換されたイメージ）が入っているか</b>確かめてください（種類は「ファイル」にします）。
            </li>
            <li>
              <b>画面の右上に「VPN」と出ていませんか。</b>VPN をオフにして、もう一度試してください（大きな画像を送るとき、VPN で切れることがあります）。
            </li>
            <li>
              「URLの内容を取得」を、<b>GET の接続テスト（下の4）</b>に置き換えて、これが通るか確かめてください。小さな通信は通るのに、画像を送ると切れるなら、
              <b>画像を送るときだけ</b>の問題です（VPN・モバイル通信・サーバー側の読み取りの落ち）。
            </li>
          </ul>
          <ol className="list-decimal pl-5 space-y-2">
            <li>
              iPhone の <b>Safari</b> で、次のアドレスを開きます。<code className="break-all">{origin}/api/health</code>
              <br />
              <code>{'{"ok":true,…}'}</code> と出れば、サーバーまで届いています（4へ）。開けなければ、ネットワークの問題です（2・3へ）。
            </li>
            <li>
              <b>アドレスが、スマホから届くものか</b>確かめます。<code>localhost</code> や <code>127.0.0.1</code> は、スマホからは届きません。
              パソコンで試しているときは、パソコンの IP アドレス（例: <code>http://192.168.x.x:3000</code>）を使い、スマホとパソコンを<b>同じ Wi-Fi</b> に
              つなぎます（モバイル通信や VPN はオフにします）。
            </li>
            <li>
              パソコンの<b>ファイアウォール</b>が、3000番への接続を止めていないか確認します（Windows なら、「Node.js」の通信を、プライベートネットワークで許可します）。
              <br />
              iPhone が、パソコンの IP アドレスにつなぐときは、「設定 → ショートカット」（または「アプリ」→「ショートカット」）で、<b>「ローカルネットワーク」を、オン</b>にします。
            </li>
            <li>
              トークンとサーバーを確かめます。ショートカットで、<b>「URLの内容を取得」を GET にして</b>、URL を <code className="break-all">{origin}/api/shortcut/ping</code>、
              ヘッダに <code>Authorization: Bearer トークン</code> をつけて実行します。<code>✅ 接続OK</code> と返れば、つながっています。
            </li>
            <li>
              それでも出るときは、管理者画面の<b>「📜 サーバーログ」</b>を開いたまま、ショートカットを実行します。
              <code>ショートカット受信</code> の行が出れば、サーバーには届いています（エラーの理由が、続けて出ます）。何も出なければ、届いていません（1〜3を見直します）。
            </li>
            <li>
              送る画像が大きいと、時間がかかります。「イメージを変換」で JPEG にして、できれば、サイズも小さくします。公開しているサーバーなら、HTTPS のアドレスを使います。
            </li>
            <li>
              <b>公開サーバーで、画像を送るときだけ切れる</b>ときは、サーバーが落ちている可能性があります。サーバーで
              <code> pm2 status </code>（再起動の回数が増えていないか）と、<code> pm2 logs rankma --lines 100 </code>（落ちる直前のエラー）を確認してください。
              また、Caddy を使っているときは、<code>DEPLOY.md</code> の「iPhone で、ネットワーク接続が切れるとき」（HTTP/3 を止める設定）も試してください。
            </li>
          </ol>
        </div>
      </details>

      {/* 配布用ショートカットの作り方（管理者向け） */}
      <details className="bg-black/30 border border-white/10 rounded-xl p-4 text-xs text-slate-300">
        <summary className="cursor-pointer font-bold text-cyan-300">配布用ショートカットの作り方（管理者向け）</summary>
        <ol className="list-decimal pl-5 mt-3 space-y-2 leading-relaxed">
          <li>上の「ショートカットの作り方」のとおりに、自分のショートカットを1つ作って、動くことを確かめます。</li>
          <li>
            手順2の「テキスト」のトークンを、<b>空にします</b>（自分のトークンを、配布物に入れないため）。
          </li>
          <li>
            その「テキスト」アクションを開いて、右上の（ⅰ）→「<b>読み込み時の質問</b>」→「<b>質問を追加</b>」で、
            「トークンを貼り付けてください」という質問を、そのテキストに結びつけます。
            こうすると、追加した人には、<b>トークンを入れるだけの画面</b>が出ます。
          </li>
          <li>
            共有ボタン →「<b>iCloudリンクをコピー</b>」で、リンクを作ります。
          </li>
          <li>
            そのリンクを、プロジェクトの <code>lib/siteContent.ts</code> の <code>SHORTCUT_TEMPLATE_URL</code> に貼り付けて保存すると、
            この画面の上に、<b>「ショートカットを追加する」ボタン</b>が出ます。
          </li>
        </ol>
        <p className="mt-3 text-[10px] text-slate-500">
          ※ 送信先のURLは、ショートカットの中に入ります。ドメインを変えたときは、ショートカットを作り直して、リンクを更新してください。
        </p>
      </details>
    </div>
  );
}
