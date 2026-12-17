'use client'

import LoadError from '../../_components/LoadError'

export default function TrendError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError current="trend" reset={reset} />
}
