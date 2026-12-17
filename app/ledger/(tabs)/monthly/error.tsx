'use client'

import LoadError from '../../_components/LoadError'

export default function MonthlyError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError current="monthly" reset={reset} />
}
