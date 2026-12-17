import group from '../../_ui/group.module.css'
import ledger from '../ledger.module.css'
import FlowHeader from './FlowHeader'

/** 與列同形的骨架；300ms 內不出現（CSS animation-delay）。換步驟時也是這一張。 */
export default function Loading() {
  return (
    <div className={`${ledger.page} ${ledger.skeleton}`} aria-busy="true" aria-label="載入中">
      <FlowHeader current={null} />
      <div className={ledger.summary}>
        <div className={ledger.head}>
          <span className={`${ledger.bone} ${ledger.boneMonth}`} />
        </div>
      </div>
      {[0, 1].map((g) => (
        <div key={g} className={group.group}>
          <div className={ledger.boneRows}>
            {[0, 1, 2].map((r) => (
              <span key={r} className={`${ledger.bone} ${ledger.boneLine}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
