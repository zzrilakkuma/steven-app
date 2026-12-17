import { UndoProvider } from '../_ui/UndoBar'

/** 記帳的所有畫面共用復原小條；底部導覽只在三個頂層畫面（見 (tabs)/layout.tsx）。 */
export default function LedgerLayout({ children }: { children: React.ReactNode }) {
  return <UndoProvider>{children}</UndoProvider>
}
