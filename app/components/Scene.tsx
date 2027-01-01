import Image from 'next/image'
import { cn } from '@/lib/utils'

interface SceneProps {
  src: string
  sizes: string
  className?: string
  eager?: boolean
}

/**
 * A soft painted backdrop filling its parent, which must be `relative`.
 * Decoration only. It is dark in both themes, so text on top needs the dark
 * tokens or a fixed light colour.
 */
export function Scene({ src, sizes, className, eager }: SceneProps) {
  return (
    <span aria-hidden="true" className="absolute inset-0 pointer-events-none">
      <Image src={src} alt="" fill sizes={sizes} loading={eager ? 'eager' : undefined} className={cn('object-cover', className)} />
    </span>
  )
}
