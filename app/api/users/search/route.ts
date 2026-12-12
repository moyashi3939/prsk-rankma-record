// app/api/users/search/route.ts
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureAppSettings, ensureFriendships, ensureOwnerColumns } from '@/lib/schema';
import { getOwnerId } from '@/lib/session';
import { ANONYMOUS_NAME, PRIVATE_NAME, normalizeCustomId } from '@/lib/profile';

// プレイヤーの表示用の項目（ランクは、その人の rank_status から取る）
const PLAYER_COLUMNS = `
  u.user_name,
  COALESCE(u.custom_id, 'player_default') AS custom_id,
  u.user_id,
  COALESCE(u.privacy, 'public') AS privacy,
  COALESCE(u.show_game_id, FALSE) AS show_game_id,
  u.twitter_url, u.youtube_url, u.other_url,
  COALESCE(r.rank_name, '判定マッチ') AS rank_name,
  COALESCE(r.class_index, 0) AS class_index,
  COALESCE(r.grains, 0) AS grains,
  COALESCE(r.season_id, 'Season 1') AS season_id
`;

// 公開設定に合わせて、ほかの人に見せる内容を決める
//  公開   … 名前・SNSのリンク・ランク（ゲーム内IDは、本人が許可したときだけ）
//  匿名   … 名前は「匿名プレイヤー」。ランクだけ。リンク・ゲーム内IDは出さない
//  非公開 … 何も出さない（フォロー済みの人には、「非公開のプレイヤー」とだけ表示）
function toPublicView(row: any) {
  const base = {
    rank_name: row.rank_name,
    class_index: row.class_index,
    grains: row.grains,
    season_id: row.season_id,
    privacy: row.privacy as string,
  };
  if (row.privacy === 'private') {
    return { hidden: true, user_name: PRIVATE_NAME, custom_id: '', user_id: '', links: {}, ...base, rank_name: '', class_index: 0, grains: 0 };
  }
  if (row.privacy === 'anonymous') {
    return { hidden: false, user_name: ANONYMOUS_NAME, custom_id: row.custom_id, user_id: '', links: {}, ...base };
  }
  return {
    hidden: false,
    user_name: row.user_name,
    custom_id: row.custom_id,
    user_id: row.show_game_id ? row.user_id || '' : '',
    links: { twitter: row.twitter_url, youtube: row.youtube_url, other: row.other_url },
    ...base,
  };
}

// 自分がフォローしているプレイヤー一覧 / プレイヤー検索
//   GET /api/users/search?type=following   … フォロー中の一覧（自分のぶんだけ）
//   GET /api/users/search?q=〇〇           … 名前・IDで検索（自分は除く）
export async function GET(request: Request) {
  try {
    await ensureAppSettings();
    await ensureOwnerColumns();
    await ensureFriendships();
    const owner = await getOwnerId();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().slice(0, 50);
    const type = searchParams.get('type');

    // 自分がフォローしているプレイヤー
    if (type === 'following') {
      const result = await query(
        `SELECT ${PLAYER_COLUMNS}
         FROM friendships f
         JOIN app_settings u ON f.following_custom_id = u.custom_id
         LEFT JOIN rank_status r ON r.owner_id = u.user_email
         WHERE f.follower_email = $1
         ORDER BY f.id`,
        [owner]
      );
      return NextResponse.json({ users: result.rows.map(toPublicView) });
    }

    if (!q) {
      return NextResponse.json({ users: [] });
    }

    // LIKE の特別な文字（% _ \）は、ただの文字として検索する
    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    // 匿名のプレイヤーは、カスタムIDを正確に入力したときだけ、見つかる
    const exactId = normalizeCustomId(q) ?? '';
    const result = await query(
      `SELECT ${PLAYER_COLUMNS}
       FROM app_settings u
       LEFT JOIN rank_status r ON r.owner_id = u.user_email
       WHERE u.user_email IS DISTINCT FROM $2
         AND (
           (COALESCE(u.privacy, 'public') = 'public' AND (u.custom_id ILIKE $1 OR u.user_name ILIKE $1))
           OR (u.privacy = 'anonymous' AND $3 <> '' AND LOWER(u.custom_id) = LOWER($3))
         )
       LIMIT 10`,
      [pattern, owner, exactId]
    );
    return NextResponse.json({ users: result.rows.map(toPublicView) });
  } catch (error) {
    console.error('API検索エラー:', error);
    return NextResponse.json({ users: [], error: 'Internal Server Error' }, { status: 500 });
  }
}

// プレイヤーをフォローする（自分のぶんとして登録される）
export async function POST(request: Request) {
  try {
    const { targetCustomId } = await request.json();
    if (typeof targetCustomId !== 'string' || !targetCustomId || targetCustomId.length > 50) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    await ensureAppSettings();
    await ensureFriendships();
    const owner = await getOwnerId();

    // フォロー先が、実在する（非公開ではない）プレイヤーで、自分自身ではないこと
    const target = await query('SELECT user_email, COALESCE(privacy, \'public\') AS privacy FROM app_settings WHERE custom_id = $1 LIMIT 1', [targetCustomId]);
    if (target.rows.length === 0 || target.rows[0].privacy === 'private') {
      return NextResponse.json({ error: 'プレイヤーが見つかりません' }, { status: 404 });
    }
    if (target.rows[0].user_email === owner) {
      return NextResponse.json({ error: '自分自身はフォローできません' }, { status: 400 });
    }

    await query(
      `INSERT INTO friendships (follower_email, following_custom_id)
       VALUES ($1, $2)
       ON CONFLICT (follower_email, following_custom_id) DO NOTHING`,
      [owner, targetCustomId]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('API登録エラー:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
