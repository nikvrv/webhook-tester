import { CodeHighlight } from '@mantine/code-highlight'
import { Alert, Code } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import React, { useMemo } from 'react'

const decoder = new TextDecoder('utf-8')
const cutMessage = '\n\n[...content truncated (to view the full content, please download the binary file)...]\n\n'

export const ViewText: React.FC<{
  input: Uint8Array | null
  contentType: string | null
  lengthLimit?: number
}> = ({
  input,
  contentType = null,
  lengthLimit = 1024 * 128, // 128KB
}) => {
  const { content, language, trimmed } = useMemo(() => {
    if (!input?.length) {
      return { content: '// empty request body', language: 'json', trimmed: false }
    }

    if (input.length > lengthLimit + cutMessage.length) {
      const start = decoder.decode(input.subarray(0, lengthLimit / 2))
      const end = decoder.decode(input.subarray(-lengthLimit / 2))
      return { content: start + cutMessage + end, language: null, trimmed: true }
    }

    const [content, language] = tryToFormat(decoder.decode(input), contentType)
    return { content, language, trimmed: false }
  }, [input, lengthLimit, contentType])

  return (
    <>
      {trimmed && (
        <Alert color="yellow" my="sm" title="Data trimmed" icon={<IconInfoCircle />}>
          The request body is large and has been trimmed to {lengthLimit} bytes for performance reasons.
        </Alert>
      )}
      {!!content && language ? <CodeHighlight code={content} language={language} /> : <Code block>{content}</Code>}
    </>
  )
}

const tryToFormat = (
  str: string,
  contentType: string | null
): [string /* content, probably well-formatted */, 'json' | 'xml' | null /* language */] => {
  let looksLikeJson = false
  let looksLikeXml = false

  // try to determine format by content type
  if (contentType) {
    const clear = contentType.toLowerCase()

    looksLikeJson = clear.includes('json')
    looksLikeXml = clear.includes('xml')
  }

  // otherwise, try to determine format by content
  if (!looksLikeJson && !looksLikeXml) {
    const clear = str.trimStart()

    looksLikeJson = clear.length > 0 && (clear[0] === '{' || clear[0] === '[' || clear[0] === '"')
    looksLikeXml = clear.length > 0 && clear[0] === '<'
  }

  if (looksLikeJson) {
    try {
      const parsed = JSON.parse(str)

      return [JSON.stringify(parsed, undefined, 2), 'json']
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (_) {
      // wrong json
    }
  } else if (looksLikeXml) {
    try {
      new DOMParser().parseFromString(str, 'text/xml')

      return [str, 'xml']
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (_) {
      // wrong xml
    }
  }

  return [str, null] // return as is
}
