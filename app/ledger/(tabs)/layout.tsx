import BottomNav from '../../_ui/BottomNav'

/** 三個頂層畫面（這個月、走勢、固定支出）才有底部導覽；月結流程（/ledger/close）沒有。 */
export default function LedgerTabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <BottomNav current="ledger" />
    </>
  )
}
