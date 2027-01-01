import type { ReactNode } from 'react'

/**
 * Renders the small slice of markdown the help articles use. Shared by the
 * in-app help center and the public docs, so an article looks the same in
 * both. Plain elements and no hooks: it runs on the server for the docs.
 */
export function renderHelpMarkdown(content: string): ReactNode[] {
  const lines = content.trim().split('\n')
  const elements: ReactNode[] = []
  let currentList: string[] = []
  let listKey = 0

  const flushList = () => {
    if (currentList.length > 0) {
      elements.push(
        <ul key={`list-${listKey++}`} className="list-disc list-inside space-y-1 mb-4 text-foreground-secondary">
          {currentList.map((item, i) => (
            <li key={i}>{parseInline(item)}</li>
          ))}
        </ul>
      )
      currentList = []
    }
  }

  // Parse inline markdown (bold, links, code)
  const parseInline = (text: string): ReactNode => {
    // Handle bold (**text**)
    const parts = text.split(/(\*\*[^*]+\*\*)/g)
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-foreground">
            {part.slice(2, -2)}
          </strong>
        )
      }
      // Handle links ([text](https://...)) and inline code (`code`)
      const codeParts = part.split(/(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`)/g)
      return codeParts.map((codePart, j) => {
        const link = codePart.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
        if (link) {
          return (
            <a
              key={`${i}-${j}`}
              href={link[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline underline-offset-2 hover:no-underline"
            >
              {link[1]}
            </a>
          )
        }
        if (codePart.startsWith('`') && codePart.endsWith('`')) {
          return (
            <code key={`${i}-${j}`} className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono">
              {codePart.slice(1, -1)}
            </code>
          )
        }
        return codePart
      })
    })
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Fenced code block: everything up to the closing fence, as written
    if (line.trim().startsWith('```')) {
      flushList()
      const codeLines: string[] = []
      let end = i + 1
      while (end < lines.length && !lines[end].trim().startsWith('```')) {
        codeLines.push(lines[end])
        end++
      }
      elements.push(
        <pre
          key={i}
          className="bg-muted rounded-lg px-4 py-3 mb-4 overflow-x-auto text-sm font-mono text-foreground"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      )
      i = end
      continue
    }

    // Skip empty lines but flush list first
    if (!line.trim()) {
      flushList()
      continue
    }

    // Headers
    if (line.startsWith('# ')) {
      flushList()
      elements.push(
        <h1 key={i} className="text-3xl font-bold text-foreground mb-4 mt-6 first:mt-0">
          {line.slice(2)}
        </h1>
      )
      continue
    }
    if (line.startsWith('## ')) {
      flushList()
      elements.push(
        <h2 key={i} className="text-xl font-semibold text-foreground mb-3 mt-6">
          {line.slice(3)}
        </h2>
      )
      continue
    }
    if (line.startsWith('### ')) {
      flushList()
      elements.push(
        <h3 key={i} className="text-lg font-semibold text-foreground mb-2 mt-4">
          {line.slice(4)}
        </h3>
      )
      continue
    }

    // List items, including ones indented under a numbered step
    if (/^\s*- /.test(line)) {
      currentList.push(line.trim().slice(2))
      continue
    }

    // Numbered list
    if (/^\d+\.\s/.test(line)) {
      flushList()
      const match = line.match(/^\d+\.\s(.+)/)
      if (match) {
        elements.push(
          <div key={i} className="flex gap-2 mb-1 text-foreground-secondary">
            <span className="text-accent font-medium">{line.match(/^\d+/)?.[0]}.</span>
            <span>{parseInline(match[1])}</span>
          </div>
        )
      }
      continue
    }

    // Regular paragraph
    flushList()
    elements.push(
      <p key={i} className="text-foreground-secondary mb-4 leading-relaxed">
        {parseInline(line)}
      </p>
    )
  }

  flushList()
  return elements
}
