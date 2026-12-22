import Link from 'next/link'
import controls from '../../_ui/controls.module.css'
import type { PayoffLine } from '@/lib/ledger/payoffView'
import loan from '../loan.module.css'

/** 還沒結的月份：貸款哪個月還完只留一行，不擋結帳；點了到走勢看圖。 */
export default function PayoffPeek({ total }: { total: PayoffLine }) {
  return (
    <Link href="/ledger/trend" className={`${loan.peek} ${controls.press}`}>
      貸款
      <span className={`${loan.peekAnswer} num`}>
        {total.headline}
        <svg className={controls.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M10 7l5 5-5 5" />
        </svg>
      </span>
    </Link>
  )
}
