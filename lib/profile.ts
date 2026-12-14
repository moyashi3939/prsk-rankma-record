// lib/profile.ts
// プレイヤープロフィール（表示名・カスタムID・ゲーム内ID・SNSのURL・公開設定）の、入力チェックと表示の道具。
// ブラウザ・サーバーの、どちらでも使える（外部に依存しない）。

export type Privacy = 'public' | 'anonymous' | 'private';

export const PRIVACY_VALUES: readonly Privacy[] = ['public', 'anonymous', 'private'];

export const ANONYMOUS_NAME = '匿名プレイヤー';
export const PRIVATE_NAME = '非公開のプレイヤー';

export const PRIVACY_OPTIONS: { value: Privacy; title: string; desc: string }[] = [
  {
    value: 'public',
    title: '公開',
    desc: '名前・SNSのリンク・ランクを、ほかのプレイヤーに見せます。フォロー中の人は、プロフィール・対戦履歴・分析も見られます。',
  },
  {
    value: 'anonymous',
    title: '匿名',
    desc: '名前・SNSのリンク・ゲーム内IDは表示せず、匿名プレイヤーとして表示します。フォロー中の人は対戦履歴・分析も見られます。カスタムIDを正確に入力した人だけが見つけられます。',
  },
  {
    value: 'private',
    title: '非公開',
    desc: '検索に出ません。新しくフォローされることも、ありません（すでにフォローしている人には、「非公開のプレイヤー」と表示されます）。',
  },
];

// メールアドレスを、一部だけ伏せて表示する（例: ka******@gmail.com）
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 1) return email.slice(0, 1) + '***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const head = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  const stars = '*'.repeat(Math.min(6, Math.max(3, local.length - head.length)));
  return `${head}${stars}@${domain}`;
}

// カスタムID：英数字とアンダースコアで、3〜30文字（先頭の @ は、取り除く）。不正なら null
export function normalizeCustomId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{3,30}$/.test(text) ? text : null;
}

// 表示名：1〜30文字（制御文字は取り除く）。不正なら null
export function normalizeName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return text.length >= 1 && text.length <= 30 ? text : null;
}

// プロセカのゲーム内ID：数字だけ（空でもよい）。不正なら null
export function normalizeGameId(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^\d{0,20}$/.test(text) ? text : null;
}

export type LinkKind = 'twitter' | 'youtube' | 'other';

const TWITTER_HOSTS = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

export const LINK_LABELS: Record<LinkKind, string> = { twitter: 'X（Twitter）', youtube: 'YouTube', other: 'その他のリンク' };

// SNSのURLを、チェックして整える。
//  ・X は「@ユーザー名」でもよい / YouTube は「@チャンネル名」でもよい
//  ・https:// のURLだけ（javascript: などは、受け付けない）
export function normalizeLink(kind: LinkKind, raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { ok: true, value: null };
  if (text.length > 200) return { ok: false, error: `${LINK_LABELS[kind]}のURLが長すぎます（200文字まで）` };

  let candidate = text;
  if (kind === 'twitter' && /^@?[A-Za-z0-9_]{1,15}$/.test(text)) candidate = `https://x.com/${text.replace(/^@/, '')}`;
  else if (kind === 'youtube' && /^@[A-Za-z0-9._-]{3,30}$/.test(text)) candidate = `https://www.youtube.com/${text}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) candidate = `https://${candidate}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: `${LINK_LABELS[kind]}のURLの形が正しくありません` };
  }
  if (url.protocol !== 'https:') return { ok: false, error: `${LINK_LABELS[kind]}は、https:// で始まるURLだけ入れられます` };
  if (url.username || url.password) return { ok: false, error: `${LINK_LABELS[kind]}のURLに、ユーザー名・パスワードは入れられません` };

  const host = url.hostname.toLowerCase();
  if (kind === 'twitter' && !TWITTER_HOSTS.has(host)) return { ok: false, error: 'X（Twitter）のURL（x.com または twitter.com）を入れてください' };
  if (kind === 'youtube' && !YOUTUBE_HOSTS.has(host)) return { ok: false, error: 'YouTube のURL（youtube.com または youtu.be）を入れてください' };
  if (kind === 'other' && !host.includes('.')) return { ok: false, error: 'その他のリンクのURLの形が正しくありません' };

  return { ok: true, value: url.toString() };
}

export interface ProfileInput {
  userName: string;
  customId: string;
  userId: string;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  otherUrl: string | null;
  privacy: Privacy;
  showGameId: boolean;
}

// 設定の保存で受け取った内容を、まとめてチェックする（エラーは、画面に出せる日本語）
export function validateProfile(body: any): { ok: true; value: ProfileInput } | { ok: false; error: string } {
  const userName = normalizeName(body?.userName);
  if (!userName) return { ok: false, error: '表示名は、1〜30文字で入力してください' };

  const customId = normalizeCustomId(body?.customId);
  if (!customId) return { ok: false, error: 'カスタムIDは、英数字とアンダースコア（_）で、3〜30文字にしてください' };

  const userId = normalizeGameId(body?.userId);
  if (userId === null) return { ok: false, error: 'プロセカゲーム内IDは、数字だけで入力してください' };

  const twitter = normalizeLink('twitter', body?.twitterUrl);
  if (!twitter.ok) return { ok: false, error: twitter.error };
  const youtube = normalizeLink('youtube', body?.youtubeUrl);
  if (!youtube.ok) return { ok: false, error: youtube.error };
  const other = normalizeLink('other', body?.otherUrl);
  if (!other.ok) return { ok: false, error: other.error };

  const privacy: Privacy = PRIVACY_VALUES.includes(body?.privacy) ? body.privacy : 'public';

  return {
    ok: true,
    value: {
      userName,
      customId,
      userId,
      twitterUrl: twitter.value,
      youtubeUrl: youtube.value,
      otherUrl: other.value,
      privacy,
      showGameId: !!body?.showGameId,
    },
  };
}
