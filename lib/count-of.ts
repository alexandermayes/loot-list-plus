/** A count with its noun: "1 member", "2 members", "0 members". */
export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
