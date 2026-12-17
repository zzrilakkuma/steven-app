'use client'

import controls from '../../_ui/controls.module.css'
import ledger from '../ledger.module.css'
import FlowHeader from './FlowHeader'

/** 讀不到資料：一句話加「重試」；左上還是可以回「這個月」。 */
export default function CloseError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className={ledger.page}>
      <FlowHeader current={null} />
      <div className={`${ledger.loadError} ${ledger.emptyPanel}`} role="alert">
        <p className={ledger.hint}>讀不到資料</p>
        <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={reset}>
          重試
        </button>
      </div>
    </div>
  )
}
