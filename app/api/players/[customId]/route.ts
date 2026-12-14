import { NextResponse } from 'next/server';
import { getFollowedPlayer } from '@/lib/followedPlayer';

export async function GET(_request: Request, { params }: { params: Promise<{ customId: string }> }) {
  try {
    const { customId } = await params;
    const player = await getFollowedPlayer(customId);
    if (!player) return NextResponse.json({ error: 'Player not found' }, { status: 404 });
    return NextResponse.json(player.profile, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('プレイヤープロフィール取得エラー:', error);
    return NextResponse.json({ error: 'Failed to fetch player' }, { status: 500 });
  }
}
