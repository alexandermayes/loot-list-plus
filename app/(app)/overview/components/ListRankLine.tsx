import { classTextColor } from '@/lib/class-text-color'

export interface SameRankCharacter {
  character_id: string
  name: string
  class_color: string
}

/**
 * The raider's place among everyone who listed this item, and who listed it at
 * the same rank. Both go by loot list rank, not by Loot Score, so the words say
 * so: the Master Sheet orders by Loot Score and can put the raider elsewhere.
 */
export function ListRankLine({ rank, sameRank }: { rank: number | null | undefined; sameRank: SameRankCharacter[] }) {
  const shown = sameRank.slice(0, 2)
  const remaining = sameRank.length - shown.length
  if (rank == null && sameRank.length === 0) return null
  return (
    <div className="flex items-center gap-1.5 text-11 sm:text-xs text-muted-foreground flex-wrap mt-1">
      {rank != null && (
        <span className={rank === 1 ? 'text-success font-medium' : ''}>
          you&apos;re #{rank} by list rank
        </span>
      )}
      {rank != null && sameRank.length > 0 && <span>•</span>}
      {sameRank.length > 0 && (
        <>
          <span className="font-medium text-foreground">Same list rank:</span>
          {shown.map((char, idx) => (
            <span key={idx} className="flex items-center gap-1">
              <span style={{ color: classTextColor(char.class_color) }} className="font-semibold">
                {char.name}
              </span>
              {idx < shown.length - 1 && <span className="text-muted-foreground">,</span>}
            </span>
          ))}
          {remaining > 0 && (
            <span className="text-muted-foreground">+{remaining} other{remaining !== 1 ? 's' : ''}</span>
          )}
        </>
      )}
    </div>
  )
}
