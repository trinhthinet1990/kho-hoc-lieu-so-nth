import katex from 'katex'
import 'katex/dist/katex.min.css'

interface MathSegment {
  kind: 'text' | 'inline' | 'display'
  content: string
}

function splitMathSegments(input: string): MathSegment[] {
  const segments: MathSegment[] = []
  const pattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g
  let lastIndex = 0

  for (const match of input.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > lastIndex) {
      segments.push({ kind: 'text', content: input.slice(lastIndex, index) })
    }

    const token = match[0]
    if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
      segments.push({ kind: 'display', content: token.slice(2, -2).trim() })
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      segments.push({ kind: 'inline', content: token.slice(1, -1).trim() })
    } else {
      segments.push({ kind: 'text', content: token })
    }

    lastIndex = index + token.length
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', content: input.slice(lastIndex) })
  }

  return segments
}

export function MathText({
  text,
  className = '',
}: {
  text: string
  className?: string
}) {
  if (!text) return null

  const segments = splitMathSegments(text)

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <span key={idx}>{seg.content}</span>
        }

        try {
          const html = katex.renderToString(seg.content, {
            displayMode: seg.kind === 'display',
            throwOnError: false,
            strict: false,
          })

          if (seg.kind === 'display') {
            return (
              <span
                key={idx}
                className="my-2 block overflow-x-auto text-center"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )
          }

          return (
            <span
              key={idx}
              className="inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        } catch {
          return <span key={idx}>{seg.content}</span>
        }
      })}
    </span>
  )
}
