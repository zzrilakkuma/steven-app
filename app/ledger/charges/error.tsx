'use client'

import LoadError from '../_components/LoadError'

export default function ChargesError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError current="charges" reset={reset} />
}
