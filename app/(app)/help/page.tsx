import { connection } from 'next/server'
import HelpPage from './_client'

export default async function Page() {
  // Wait for the request so the tip is not fixed at build time
  await connection()
  // eslint-disable-next-line react-hooks/purity -- one pick per request, on the server only
  return <HelpPage tipSeed={Math.random()} />
}
