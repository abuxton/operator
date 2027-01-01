import { useEffect, useState } from 'react'
import { readDocument, splitLead, type Block, type Inline } from '../../../core/read-document'

/** A package's document: undefined until it is read, and null when there is none. */
export function usePluginDocument(packageId: string): { lead?: Inline[]; rest: Block[] } | null | undefined {
  const [document, setDocument] = useState<ReturnType<typeof splitLead> | null>()
  useEffect(() => {
    let open = true
    window.operator.plugins.document(packageId)
      .then((text) => { if (open) setDocument(text === null ? null : splitLead(readDocument(text))) })
      .catch((error) => {
        console.error(error)
        if (open) setDocument(null)
      })
    return () => { open = false }
  }, [packageId])
  return document
}
