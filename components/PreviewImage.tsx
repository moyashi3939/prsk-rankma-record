'use client';

import { useState } from 'react';

// リザルト画像の確認用の、大きなプレビュー。タップすると、全画面で開いて、さらに拡大できる（数字の読み間違いを、目で確かめるため）
export default function PreviewImage({ src, caption }: { src: string; caption?: string }) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block w-full text-left space-y-1" aria-label="画像を拡大して確認する">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="リザルト画像" className="w-full max-h-[50vh] object-contain rounded-2xl border border-white/15 bg-black/40" />
        <span className="flex justify-between gap-2 text-[10px] text-slate-400">
          <span>{caption}</span>
          <span className="text-cyan-300 shrink-0">🔍 タップで拡大して、数字を確認</span>
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] bg-black/95 flex flex-col" role="dialog" aria-label="リザルト画像（拡大）">
          <div className="flex justify-between items-center p-3 text-xs">
            <button type="button" onClick={() => setZoomed((z) => !z)} className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-lg font-bold">
              {zoomed ? '🔎 全体を表示' : '🔍 拡大する（指でスクロール）'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setZoomed(false);
              }}
              className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-lg font-bold"
            >
              ✕ 閉じる
            </button>
          </div>
          <div className="flex-1 overflow-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="リザルト画像（拡大）"
              onClick={() => setZoomed((z) => !z)}
              className={zoomed ? 'max-w-none w-[260%] cursor-zoom-out' : 'w-full h-full object-contain cursor-zoom-in'}
            />
          </div>
        </div>
      )}
    </>
  );
}
