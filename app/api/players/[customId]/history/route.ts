import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getFollowedPlayer } from '@/lib/followedPlayer';
import { ensureOwnerColumns } from '@/lib/schema';

export async function GET(_request: Request, { params }: { params: Promise<{ customId: string }> }) {
  try {
    const { customId } = await params;
    await ensureOwnerColumns();
    const player = await getFollowedPlayer(customId);
    if (!player) return NextResponse.json({ error: 'Player not found' }, { status: 404 });

    // owner_id はログイン用メールアドレスなので、ほかのユーザーには返さない。
    const result = await query(
      `SELECT id, song_name, difficulty, level, is_opponent_higher,
              my_perf, my_great, my_good, my_bad, my_miss,
              opp_perf, opp_great, opp_good, opp_bad, opp_miss,
              my_combo, opp_combo, my_score, opp_score, result, season_id, created_at, opp_disconnected
       FROM matches WHERE owner_id = $1 ORDER BY id DESC`,
      [player.ownerId]
    );
    return NextResponse.json(result.rows, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('フォロープレイヤーの対戦履歴取得エラー:', error);
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}
