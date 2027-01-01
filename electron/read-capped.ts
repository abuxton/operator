const LIMIT_BYTES = 1_000_000

/** The text of an answer, up to a megabyte. */
export async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let [text, size] = ['', 0]
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength
    if (size > LIMIT_BYTES) {
      await reader?.cancel()
      throw new Error('The answer is too large')
    }
    text += decoder.decode(part.value, { stream: true })
  }
  return text + decoder.decode()
}
