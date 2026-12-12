// SNSのリンク（X・YouTube・その他）を、小さなボタンで並べる（リンクがなければ、何も出さない）
export interface PlayerLinksValue {
  twitter?: string | null;
  youtube?: string | null;
  other?: string | null;
}

export default function PlayerLinks({ links }: { links?: PlayerLinksValue | null }) {
  if (!links || (!links.twitter && !links.youtube && !links.other)) return null;

  const item = (href: string, label: string, cls: string) => (
    <a
      key={label}
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${cls}`}
    >
      {label}
    </a>
  );

  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {links.twitter && item(links.twitter, '𝕏 Twitter', 'bg-white/10 hover:bg-white/20 border-white/20 text-white')}
      {links.youtube && item(links.youtube, '▶ YouTube', 'bg-red-500/15 hover:bg-red-500/30 border-red-500/40 text-red-200')}
      {links.other && item(links.other, '🔗 リンク', 'bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-500/40 text-cyan-200')}
    </div>
  );
}
