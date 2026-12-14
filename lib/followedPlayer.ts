import { query } from '@/lib/db';
import { ensureAppSettings, ensureFriendships, ensureOwnerColumns } from '@/lib/schema';
import { getOwnerId } from '@/lib/session';
import { ANONYMOUS_NAME, normalizeCustomId } from '@/lib/profile';

export interface FollowedPlayer {
  ownerId: string;
  profile: {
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
  };
}

// フォロー済みで、現在も非公開ではない相手だけを取得する。
// user_email はサーバー内部の owner_id としてのみ使い、画面/APIには返さない。
export async function getFollowedPlayer(customIdInput: string): Promise<FollowedPlayer | null> {
  const customId = normalizeCustomId(customIdInput);
  if (!customId) return null;

  await Promise.all([ensureAppSettings(), ensureFriendships(), ensureOwnerColumns()]);
  const viewerOwner = await getOwnerId();
  const result = await query(
    `SELECT u.user_email, u.user_name, u.custom_id, u.user_id,
            u.twitter_url, u.youtube_url, u.other_url,
            COALESCE(u.privacy, 'public') AS privacy,
            COALESCE(u.show_game_id, FALSE) AS show_game_id,
            COALESCE(r.rank_name, '判定マッチ') AS rank_name,
            COALESCE(r.class_index, 0) AS class_index,
            COALESCE(r.grains, 0) AS grains,
            COALESCE(r.season_id, 'Season 1') AS season_id
     FROM friendships f
     JOIN app_settings u ON LOWER(f.following_custom_id) = LOWER(u.custom_id)
     LEFT JOIN rank_status r ON r.owner_id = u.user_email
     WHERE f.follower_email = $1 AND LOWER(u.custom_id) = LOWER($2)
     LIMIT 1`,
    [viewerOwner, customId]
  );

  const row = result.rows[0];
  if (!row?.user_email || row.privacy === 'private') return null;

  const anonymous = row.privacy === 'anonymous';
  return {
    ownerId: String(row.user_email),
    profile: {
      userName: anonymous ? ANONYMOUS_NAME : String(row.user_name || 'プロセカプレイヤー'),
      customId: String(row.custom_id),
      userId: !anonymous && row.show_game_id ? String(row.user_id || '') : '',
      twitterUrl: anonymous ? '' : String(row.twitter_url || ''),
      youtubeUrl: anonymous ? '' : String(row.youtube_url || ''),
      otherUrl: anonymous ? '' : String(row.other_url || ''),
      privacy: anonymous ? 'anonymous' : 'public',
      rankName: String(row.rank_name || '判定マッチ'),
      classIndex: Number(row.class_index) || 0,
      grains: Number(row.grains) || 0,
      seasonId: String(row.season_id || 'Season 1'),
    },
  };
}
