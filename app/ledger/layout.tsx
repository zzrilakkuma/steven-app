import BottomNav from '../_ui/BottomNav'
import { UndoProvider } from '../_ui/UndoBar'

/** 四個畫面（這個月、走勢、固定支出、消費）共用復原小條和底部導覽；導覽標著「記帳」。 */
export default function LedgerLayout({ children }: { children: React.ReactNode }) {
  return (
    <UndoProvider>
      {children}
      <BottomNav current="ledger" />
    </UndoProvider>
  )
}
