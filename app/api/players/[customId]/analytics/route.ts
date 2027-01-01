import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureOwnerColumns } from '@/lib/schema';
import { getFollowedPlayer } from '@/lib/followedPlayer';
import { toAMatch } from '@/lib/analytics';

export async function GET(_request: Request, { params }: { params: Promise<{ customId: string }> }) {
  try {
    const { customId } = await params;
    const player = await getFollowedPlayer(customId);
    if (!player) return NextResponse.json({ error: 'Player not found' }, { status: 404 });

    await ensureOwnerColumns();
    const result = await query(
      `SELECT id, song_name, difficulty, level, is_opponent_higher,
              my_perf, my_great, my_good, my_bad, my_miss,
              opp_perf, opp_great, opp_good, opp_bad, opp_miss,
              my_combo, opp_combo, my_score, opp_score, result, season_id, created_at, opp_disconnected
       FROM matches WHERE owner_id = $1 ORDER BY id ASC`,
      [player.ownerId]
    );
    const matches = result.rows.map(toAMatch);
    const seasons = Array.from(new Set(matches.map((match) => match.seasonId).filter((season): season is string => !!season)));
    return NextResponse.json({ matches, seasons }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('フォロープレイヤーの分析取得エラー:', error);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
