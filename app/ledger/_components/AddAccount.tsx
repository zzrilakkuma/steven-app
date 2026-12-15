'use client'

import { useState } from 'react'
import controls from '../../_ui/controls.module.css'
import expand from '../../_ui/expand.module.css'
import { parseAmount } from '@/lib/ledger/format'
import { NAME_MAX } from '@/lib/ledger/limits'
import styles from '../ledger.module.css'

type Props = {
  open: boolean
  onToggle: () => void
  /** 同一邊（資產或負債）已經有的名稱：同名的不能再加。 */
  takenNames: string[]
  onAdd: (name: string, amount: number) => Promise<boolean>
}

/** 每組底下的「加一個」：名稱和金額，類別就是所在的這一組。 */
export default function AddAccount({ open, onToggle, takenNames, onAdd }: Props) {
  const [name, setName] = useState('')
  const [amountText, setAmountText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    const amount = parseAmount(amountText)
    if (trimmed === '') return setError('要有名稱')
    if (takenNames.includes(trimmed)) return setError('這邊已經有這個名稱了')
    if (amount === null) return setError('金額要寫整數，例如 12000')
    setError(null)
    setSaving(true)
    const ok = await onAdd(trimmed, amount)
    setSaving(false)
    if (ok) {
      setName('')
      setAmountText('')
    } else {
      setError('這筆沒存到')
    }
  }

  return (
    <div className={styles.add}>
      <button
        type="button"
        className={`${controls.textButton} ${controls.press} ${styles.addButton}`}
        aria-expanded={open}
        onClick={onToggle}
      >
        加一個
      </button>
      <div className={`${expand.expand}`} data-open={open ? '' : undefined} inert={!open}>
        <div className={expand.expandClip}>
          <form className={styles.panel} onSubmit={submit} noValidate>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>名稱</span>
              <input
                className={styles.input}
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>金額</span>
              <input
                className={`${styles.input} ${styles.inputAmount} num`}
                inputMode="numeric"
                autoComplete="off"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
              />
            </label>
            {error && (
              <p className={styles.hint} role="alert">
                {error}
              </p>
            )}
            <div className={styles.panelActions}>
              <button type="submit" className={`${controls.textButton} ${controls.press}`} disabled={saving}>
                加進來
              </button>
              <button type="button" className={`${controls.textButton} ${controls.press} ${styles.quiet}`} onClick={onToggle}>
                算了
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
