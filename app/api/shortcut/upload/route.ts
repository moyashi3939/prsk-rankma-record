// app/api/shortcut/upload/route.ts
import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureShortcutTables } from '@/lib/schema';
import { ownerFromBearer } from '@/lib/apiToken';
import { serverLog } from '@/lib/logBuffer';

const MAX_BYTES = 8 * 1024 * 1024; // 1枚あたり8MBまで
const MAX_PENDING = 50; // 受信箱に溜められる枚数（超えたら古いものから消す）
const KEEP_DAYS = 14; // 取り込まれないまま、この日数がたった画像は消す
const KEEP_HASH_DAYS = 30; // 取り込み済みの画像のハッシュを覚えておく日数

// 画像の先頭のバイトで、JPEG / PNG / WebP か確認する（それ以外は受け付けない）
function sniffMime(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

// リクエストの本文（画像）を、最後まで読み捨てる。
// 本文を読まないまま、先にエラーを返して通信を閉じると、iPhone は、画像を送っている途中で切られたことになり、
// 「ネットワーク接続が切れました」と表示してしまう（エラーの理由が、見えなくなる）。
// そのため、先に返すエラー（トークン違いなど）でも、本文を読み捨ててから、返す。
async function drainBody(request: Request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BYTES + 1024 * 64) return; // 大きすぎるものは、読まない
  try {
    await request.arrayBuffer();
  } catch {
    // 途中で切れていても、気にしない
  }
}

const fail = (message: string, status: number) =>
  NextResponse.json({ success: false, error: true, status: 'error', saved: false, message }, { status });

// iOSショートカットからリザルト画像を送る（送るだけ）
//   POST /api/shortcut/upload
//   ヘッダ:  Authorization: Bearer <トークン>
//   本文:    フォーム（フィールド名 image のファイル）、または画像そのもの
//
// ここでは、画像を「受信箱」に保存するだけ。
// リザルト画面かどうか・数字・曲の判定は、アプリで読み込むときに行う
// （確信が持てるものは自動で登録され、エラーや自信が低いものは、アプリで確認する）。
export async function POST(request: Request) {
  try {
    const owner = await ownerFromBearer(request);
    serverLog.info(
      `ショートカット受信: ${request.headers.get('content-length') ?? '?'} bytes / ${(request.headers.get('content-type') ?? '').split(';')[0]}${owner ? '' : '（トークンが正しくありません）'}`
    );
    if (!owner) {
      await drainBody(request);
      return fail('トークンが正しくありません', 401);
    }

    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_BYTES + 1024 * 64) {
      return fail('画像が大きすぎます（8MBまで）', 413);
    }

    let buf: Buffer;
    const contentType = request.headers.get('content-type') || '';
    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData();
      let file: unknown = form.get('image');
      if (!(file instanceof File)) {
        // フィールド名が違っていても、最初に見つかったファイルを使う
        file = Array.from(form.values()).find((v) => v instanceof File);
      }
      if (!(file instanceof File)) {
        return fail('画像が見つかりません（フォームのフィールド名は image、種類は「ファイル」にしてください）', 400);
      }
      buf = Buffer.from(await file.arrayBuffer());
    } else {
      buf = Buffer.from(await request.arrayBuffer());
    }

    if (buf.length === 0) return fail('画像が空です', 400);
    if (buf.length > MAX_BYTES) return fail('画像が大きすぎます（8MBまで）', 413);

    const mime = sniffMime(buf);
    if (!mime) {
      return fail('JPEG / PNG / WebP の画像だけ送れます（HEICの場合は、ショートカットで「イメージを変換」を使ってください）', 415);
    }

    await ensureShortcutTables();

    // 古いものを整理
    await query(`DELETE FROM shortcut_uploads WHERE owner_id = $1 AND created_at < NOW() - ($2 || ' days')::interval`, [owner, String(KEEP_DAYS)]);
    await query(`DELETE FROM shortcut_processed WHERE owner_id = $1 AND created_at < NOW() - ($2 || ' days')::interval`, [owner, String(KEEP_HASH_DAYS)]);

    // 同じ画像を、もう送っていないか（二重に取り込まないため）
    const sha256 = createHash('sha256').update(buf).digest('hex');
    const dup = await query(
      `SELECT 1 FROM shortcut_processed WHERE owner_id = $1 AND sha256 = $2
       UNION ALL
       SELECT 1 FROM shortcut_uploads WHERE owner_id = $1 AND sha256 = $2
       LIMIT 1`,
      [owner, sha256]
    );
    if (dup.rows.length > 0) {
      serverLog.info('ショートカット：送信済みの画像のため、何もしませんでした');
      return NextResponse.json({
        success: true,
        error: false,
        saved: false,
        status: 'duplicate',
        message: 'ℹ️ この画像は、すでに送信済みです',
      });
    }

    const inserted = await query('INSERT INTO shortcut_uploads (owner_id, mime, image, size, sha256) VALUES ($1, $2, $3, $4, $5) RETURNING id', [
      owner,
      mime,
      buf,
      buf.length,
      sha256,
    ]);

    // 溜まりすぎたら、古いものから消す
    await query(
      `DELETE FROM shortcut_uploads
       WHERE owner_id = $1
         AND id NOT IN (SELECT id FROM shortcut_uploads WHERE owner_id = $1 ORDER BY id DESC LIMIT $2)`,
      [owner, MAX_PENDING]
    );

    const count = await query('SELECT COUNT(*)::int AS n FROM shortcut_uploads WHERE owner_id = $1', [owner]);
    serverLog.info(`ショートカット：受信箱に保存しました（#${inserted.rows[0].id} / 受信箱 ${count.rows[0].n} 枚）`);
    return NextResponse.json({
      success: true,
      error: false,
      saved: true,
      status: 'received',
      message: `📥 送信しました（受信箱 ${count.rows[0].n} 枚）。アプリで読み込むときに、確認されます`,
      id: inserted.rows[0].id,
      pending: count.rows[0].n,
    });
  } catch (error) {
    console.error('ショートカットからの画像受信エラー:', error);
    return fail('サーバーでエラーが発生しました', 500);
  }
}
