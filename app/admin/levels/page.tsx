// app/admin/levels/page.tsx
import AdminLevelsClient from './AdminLevelsClient';

// 管理者画面は、入口チェック（app/admin/layout.tsx）が終わるまで中身を表示しない作りのため、
// Next.js の「instant navigation」の検証から外す（この設定は Server Component でしか使えない）。
export const instant = false;

export default function Page() {
  return <AdminLevelsClient />;
}
