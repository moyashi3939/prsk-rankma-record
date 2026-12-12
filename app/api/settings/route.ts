import { NextResponse } from 'next/server';
import { query, getClient } from '@/lib/db';
import { ensureAppSettings, ensureOwnerColumns } from '@/lib/schema';
import { getSessionEmail, getOwnerId } from '@/lib/session';
import { isAdminEmail } from '@/lib/admin';
import { PRIVACY_VALUES, validateProfile, type Privacy } from '@/lib/profile';
import { ensureFriendships } from '@/lib/schema';

const DEFAULT_NAME = 'プロセカプレイヤー';

// DBの行 → 画面に返すプロフィール
function toProfile(row: any, email: string) {
  const privacy: Privacy = PRIVACY_VALUES.includes(row?.privacy) ? row.privacy : 'public';
  return {
    userName: row?.user_name || DEFAULT_NAME,
    customId: row?.custom_id || 'player_default',
    userId: row?.user_id ?? '',
    twitterUrl: row?.twitter_url || '',
    youtubeUrl: row?.youtube_url || '',
    otherUrl: row?.other_url || '',
    privacy,
    showGameId: !!row?.show_game_id,
    userEmail: email,
    isAdmin: isAdminEmail(email),
  };
}

// プロフィールは、アカウント（Googleログイン）ごとに、サーバーに保存する。どの端末でも、同じ内容になる。
export async function GET() {
  try {
    const userEmail = await getSessionEmail();

    // テーブルが存在しない場合に作成（user_email の UNIQUE 制約を確実に付与）
    await ensureAppSettings();

    // ログインしていなければ空のデフォルトを返す（他人のデータを勝手に引っ張らない）
    if (!userEmail) {
      return NextResponse.json({ ...toProfile(null, ''), customId: 'player_default', userId: '', privacy: 'anonymous' });
    }

    // ログイン中のユーザーの設定を検索
    const res = await query('SELECT * FROM app_settings WHERE user_email = $1', [userEmail]);
    if (res.rows.length > 0) {
      return NextResponse.json(toProfile(res.rows[0], userEmail));
    }

    // まだこのアカウントの設定がなければ、自動で新規作成して返す
    // （新しいアカウントは、名前を勝手に公開しないように、最初は「匿名」にしておく。設定画面で変えられる）
    await query(
      `INSERT INTO app_settings (user_email, user_name, custom_id, user_id, privacy)
       VALUES ($1, $2, $3, $4, 'anonymous')
       ON CONFLICT (user_email) DO NOTHING`,
      [userEmail, DEFAULT_NAME, 'player_' + Math.floor(Math.random() * 90000 + 10000), '']
    );
    const created = await query('SELECT * FROM app_settings WHERE user_email = $1', [userEmail]);
    return NextResponse.json(toProfile(created.rows[0], userEmail));
  } catch (error) {
    console.error('設定取得エラー:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userName, customId, userId, action } = body;

    const activeEmail = await getSessionEmail();

    // ⚠️ データ初期化（リセット）アクションの処理：自分のデータだけを初期化する
    if (action === 'reset_all_data') {
      await ensureOwnerColumns();
      const owner = await getOwnerId();
      console.log(`データリセット実行: ${owner}`);

      const client = await getClient();
      try {
        await client.query('BEGIN');

        // 1. 自分の対戦記録をすべて削除
        await client.query('DELETE FROM matches WHERE owner_id = $1', [owner]);

        // 2. 自分のランク状態を初期状態（判定マッチ・粒0）に戻す
        //    シーズン（season_id）は現在の値を維持する
        await client.query(
          `UPDATE rank_status
           SET rank_name = '判定マッチ',
               class_index = 0,
               grains = 0,
               placement_matches_played = 0,
               is_placement_completed = FALSE,
               setup_done = FALSE,
               baseline_known = FALSE,
               start_rank_name = NULL,
               start_class_index = 0,
               start_grains = 0,
               start_bonus = 0,
               bonus = 0,
               baseline_after_id = 0,
               placement_rank_name = NULL,
               placement_class_index = NULL,
               updated_at = CURRENT_TIMESTAMP
           WHERE owner_id = $1`,
          [owner]
        );

        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }

      // 3. ログイン中なら、プロフィール設定もデフォルト値に戻す
      if (activeEmail) {
        await ensureAppSettings();
        await query(
          `UPDATE app_settings 
           SET user_name = 'プロセカプレイヤー', custom_id = $2, user_id = '1234567890', updated_at = CURRENT_TIMESTAMP 
           WHERE user_email = $1`,
          [activeEmail, 'player_' + Math.floor(Math.random() * 90000 + 10000)]
        );
      }

      return NextResponse.json({ success: true });
    }

    // 通常の設定更新処理（ログイン必須）
    if (!activeEmail) {
      return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 });
    }

    await ensureAppSettings();
    await ensureFriendships();

    // 入力のチェック（表示名・カスタムID・ゲーム内ID・SNSのURL・公開設定）
    const checked = validateProfile(body);
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    const p = checked.value;

    // カスタムIDは、ほかのアカウントと、重複させない（大文字・小文字は、区別しない）
    const taken = await query('SELECT 1 FROM app_settings WHERE LOWER(custom_id) = LOWER($1) AND user_email IS DISTINCT FROM $2 LIMIT 1', [
      p.customId,
      activeEmail,
    ]);
    if (taken.rows.length > 0) {
      return NextResponse.json({ error: 'このカスタムIDは、すでに使われています。別のIDにしてください' }, { status: 409 });
    }

    const before = await query('SELECT custom_id FROM app_settings WHERE user_email = $1', [activeEmail]);
    const oldId: string | undefined = before.rows[0]?.custom_id;

    await query(
      `INSERT INTO app_settings (user_email, user_name, custom_id, user_id, twitter_url, youtube_url, other_url, privacy, show_game_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
       ON CONFLICT (user_email)
       DO UPDATE SET user_name = $2, custom_id = $3, user_id = $4, twitter_url = $5, youtube_url = $6, other_url = $7,
                     privacy = $8, show_game_id = $9, updated_at = CURRENT_TIMESTAMP`,
      [activeEmail, p.userName, p.customId, p.userId, p.twitterUrl, p.youtubeUrl, p.otherUrl, p.privacy, p.showGameId]
    );

    // カスタムIDを変えたら、このIDをフォローしている人の、フォローも、新しいIDに付け替える（フォローが、切れないように）
    if (oldId && oldId !== p.customId) {
      await query('UPDATE friendships SET following_custom_id = $1 WHERE following_custom_id = $2', [p.customId, oldId]);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('設定更新・リセットエラー:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
