import type { Metadata } from 'next';
import AppShell from '@/components/AppShell';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'ランクマレコード | プロセカ ランクマッチ記録',
    template: '%s | ランクマレコード',
  },
  description: 'プロセカのランクマッチ対戦記録・ランク管理・分析ができる非公式ファンツールです。',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body className="min-h-screen selection:bg-pink-500 selection:text-white relative">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
