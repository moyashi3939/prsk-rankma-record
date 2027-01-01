import { NextResponse } from 'next/server';
import { query, getClient } from '@/lib/db';
import { ensureOwnerColumns } from '@/lib/schema';
import { requireAdmin } from '@/lib/admin';

async function ensureSeasonTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS seasons (
        id SERIAL PRIMARY KEY,
        season_name VARCHAR(50) UNIQUE NOT NULL,
        start_time TIMESTAMP NOT NULL,
        end_time TIMESTAMP NOT NULL,
        is_current BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await ensureSeasonTable();
    const result = await query('SELECT * FROM seasons ORDER BY start_time ASC');
    return NextResponse.json({ seasons: result.rows });
  } catch (error) {
    console.error('シーズン取得エラー:', error);
    return NextResponse.json({ error: 'Failed to fetch seasons' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await ensureSeasonTable();
    const body = await request.json();
    const { action, seasonName, startTime, endTime } = body;

    // シーズン追加
    if (action === 'create') {
      if (!seasonName || !startTime || !endTime) {
        return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
      }

      const formattedStart = startTime.replace('T', ' ') + ':00';
      const formattedEnd = endTime.replace('T', ' ') + ':00';

      await query(
        `INSERT INTO seasons (season_name, start_time, end_time, is_current) 
         VALUES ($1, $2, $3, FALSE)
         ON CONFLICT (season_name) DO NOTHING;`,
        [seasonName, formattedStart, formattedEnd]
      );
      return NextResponse.json({ success: true });
    }

    // 現在のシーズンに設定
    if (action === 'set_current') {
      await ensureOwnerColumns();
      const client = await getClient();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE seasons SET is_current = FALSE');
        const target = await client.query('UPDATE seasons SET is_current = TRUE WHERE season_name = $1', [seasonName]);
        if (target.rowCount === 0) {
          await client.query('ROLLBACK');
          return NextResponse.json({ error: 'Season not found' }, { status: 404 });
        }
        await client.query('UPDATE app_settings SET current_season = $1', [seasonName]);

        // シーズンが変わる人だけ、ランクを最初の状態に戻す（同じシーズンを適用し直しても、消えない）。
        // 対戦履歴は残し、これまでの対戦は baseline_after_id でランクの計算から外す。
        await client.query(
          `UPDATE rank_status r
           SET season_id = $1::varchar,
               rank_name = '判定マッチ',
               class_index = 0,
               grains = 0,
               bonus = 0,
               placement_matches_played = 0,
               is_placement_completed = FALSE,
               setup_done = FALSE,
               baseline_known = TRUE,
               start_rank_name = NULL,
               start_class_index = 0,
               start_grains = 0,
               start_bonus = 0,
               placement_rank_name = NULL,
               placement_class_index = NULL,
               baseline_after_id = COALESCE((SELECT MAX(m.id) FROM matches m WHERE m.owner_id = r.owner_id), 0),
               updated_at = CURRENT_TIMESTAMP
           WHERE r.season_id IS DISTINCT FROM $1::varchar`,
          [seasonName]
        );
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }

      return NextResponse.json({ success: true });
    }

    // 開催中の適用を解除（すべてFALSEにする）
    if (action === 'unset_current') {
      await query('UPDATE seasons SET is_current = FALSE');
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('シーズン操作エラー:', error);
    return NextResponse.json({ error: 'Failed to process season action' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await ensureSeasonTable();
    const { searchParams } = new URL(request.url);
    const seasonName = searchParams.get('name');

    if (!seasonName) {
      return NextResponse.json({ error: 'Season name required' }, { status: 400 });
    }

    await query('DELETE FROM seasons WHERE season_name = $1', [seasonName]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('シーズン削除エラー:', error);
    return NextResponse.json({ error: 'Failed to delete season' }, { status: 500 });
  }
}