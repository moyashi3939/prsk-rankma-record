// app/api/admin/songs/revise/route.ts
import { NextResponse } from 'next/server';
import { getClient, query } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { ensureOwnerColumns } from '@/lib/schema';
import { parseRevisionText, planRevision } from '@/lib/levelRevision';

// 難易度改定を、曲に当てはめる（管理者のみ）。
//   { text, dryRun, applyToMatches, force }
//   ・text            … 「旧→新 曲名」の表（lib/levelRevision.ts の形）
//   ・dryRun          … true なら、何も変えずに、結果の見込みだけ返す
//   ・applyToMatches  … 過去の対戦記録のレベルも、新しい表記に直す（分析で、新旧のレベルが混ざらないように）
//   ・force           … いまのレベルが、旧レベルと違う曲も、新しいレベルに直す
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const text = String(body?.text ?? '');
    const dryRun = body?.dryRun !== false;
    const applyToMatches = !!body?.applyToMatches;
    const force = !!body?.force;

    const parsed = parseRevisionText(text);
    if (parsed.rows.length === 0) {
      return NextResponse.json({ error: '改定の表が空です（「旧→新 曲名」の行が、見つかりません）', parseErrors: parsed.errors }, { status: 400 });
    }

    const songs = await query('SELECT id, song_name, difficulty, level FROM songs');
    const plan = planRevision(
      parsed.rows,
      songs.rows.map((s) => ({ id: s.id, song_name: String(s.song_name), difficulty: String(s.difficulty), level: String(s.level ?? '') })),
      force
    );

    const count = (status: string) => plan.items.filter((i) => i.status === status).length;
    let matchesUpdated = 0;

    if (!dryRun && plan.updates.length > 0) {
      await ensureOwnerColumns(); // matches.level が、「25+」を入れられる型になっているか確認する
      const client = await getClient();
      try {
        await client.query('BEGIN');
        for (const u of plan.updates) {
          await client.query('UPDATE songs SET level = $1 WHERE id = $2', [u.to, u.id]);
          if (applyToMatches) {
            const res = await client.query('UPDATE matches SET level = $1 WHERE song_name = $2 AND difficulty = $3 AND level::text = $4', [
              u.to,
              u.songName,
              u.difficulty,
              u.from,
            ]);
            matchesUpdated += res.rowCount ?? 0;
          }
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    return NextResponse.json({
      dryRun,
      parseErrors: parsed.errors,
      summary: { total: plan.items.length, update: count('update'), already: count('already'), mismatch: count('mismatch'), not_found: count('not_found') },
      updatedSongs: dryRun ? 0 : plan.updates.length,
      matchesUpdated,
      items: plan.items.map((i) => ({ song: i.row.song, difficulty: i.row.difficulty, from: i.row.from, to: i.row.to, status: i.status, current: i.current })),
    });
  } catch (error) {
    console.error('難易度改定の適用エラー:', error);
    return NextResponse.json({ error: 'Failed to apply revision' }, { status: 500 });
  }
}
