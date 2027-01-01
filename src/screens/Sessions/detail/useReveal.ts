import { useEffect, useState } from 'react'
import { reasonOf } from '../../../shell/reason'

/** Shows a session's folder, or one of its changed files, in the system's file manager. `problem` says why it couldn't. */
export function useReveal(key: string) {
  const [problem, setProblem] = useState('')
  const show = (fileIndex?: number) => void window.operator.sessions.reveal(key, fileIndex).then(
    (result) => setProblem(result.ok ? '' : result.error),
    (error) => setProblem(reasonOf(error)),
  )
  return { show, problem }
}

/** Whether the session's folder has gone. Undefined until that is known. Asked again when `version` changes. */
export function useFolderGone(key: string, version: string): boolean | undefined {
  const [gone, setGone] = useState<boolean>()
  useEffect(() => {
    let wanted = true
    window.operator.sessions.folderGone(key).then(
      (answer) => { if (wanted) setGone(answer) },
      () => { if (wanted) setGone(false) },
    )
    return () => { wanted = false }
  }, [key, version])
  return gone
}
