// app/api/admin/jackets/route.ts
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureJacketSettings, ensureSongJackets } from '@/lib/schema';
import { requireAdmin } from '@/lib/admin';
import { normalizeSongName } from '@/lib/jacketVariants';

// 管理者画面用：全曲の一覧と、ジャケットの登録状況（サムネイル・譜面の情報付き）
// 1つの曲に、ジャケットが複数あることがある（バージョンで変わる曲）。登録済みの数と、「全部で何種類か」の設定も返す。
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await ensureSongJackets();
    await ensureJacketSettings();

    const res = await query(
      `SELECT s.song_name, s.charts,
              COALESCE(
                (SELECT json_agg(json_build_object('id', j.id, 'thumb', j.thumb) ORDER BY j.id)
                 FROM song_jackets j WHERE j.song_name = s.song_name),
                '[]'::json
              ) AS jackets
       FROM (
         SELECT song_name,
                json_agg(json_build_object('difficulty', difficulty, 'level', level, 'totalNotes', total_notes)
                         ORDER BY total_notes) AS charts
         FROM songs
         GROUP BY song_name
       ) s
       ORDER BY s.song_name`
    );

    // 曲ごとの「ジャケットの種類数」の設定（表記のゆれは、そろえて照らす。同じ曲の設定が複数あれば、新しいものを使う）
    const settings = await query('SELECT song_name, expected FROM jacket_variant_settings ORDER BY updated_at ASC, song_name ASC');
    const expectedByName = new Map<string, number>();
    for (const r of settings.rows) expectedByName.set(normalizeSongName(String(r.song_name)), Number(r.expected));

    return NextResponse.json(
      res.rows.map((r) => ({
        songName: r.song_name,
        charts: r.charts || [],
        jackets: r.jackets || [], // [{ id, thumb }]
        expected: expectedByName.get(normalizeSongName(String(r.song_name))) ?? 1, // 全部で何種類か
      }))
    );
  } catch (error) {
    console.error('ジャケット管理一覧取得エラー:', error);
    return NextResponse.json({ error: 'Failed to fetch jackets' }, { status: 500 });
  }
}

// 曲ごとの「ジャケットが全部で何種類か」を設定する（管理者のみ）
//   { songName, expected }  expected は 1〜10
export async function PUT(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { songName, expected } = await request.json();
    if (typeof songName !== 'string' || !songName || !Number.isInteger(expected) || expected < 1 || expected > 10) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    await ensureJacketSettings();
    const exists = await query('SELECT 1 FROM songs WHERE song_name = $1 LIMIT 1', [songName]);
    if (exists.rows.length === 0) {
      return NextResponse.json({ error: 'Song not found' }, { status: 404 });
    }

    await query(
      `INSERT INTO jacket_variant_settings (song_name, expected, updated_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (song_name) DO UPDATE SET expected = $2, updated_at = CURRENT_TIMESTAMP`,
      [songName, expected]
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('ジャケットの種類数の保存エラー:', error);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}
