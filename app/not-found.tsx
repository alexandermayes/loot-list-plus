import Link from 'next/link'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { Heading, Text } from '@/components/ui/typography'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Navigation Header */}
      <header className="border-b border-border/50 bg-background-subtle">
        <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-20">
          <nav className="flex items-center h-16">
            <Link href="/" className="flex items-center hover:opacity-80 transition-opacity">
              <Image
                src="/logo.svg"
                alt="LootList+"
                width={100}
                height={16}
                className="logo-adaptive h-4 w-auto"
                priority
              />
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="max-w-2xl w-full text-center">
          {/* Gnome Image */}
          <div className="mb-8">
            <Image
              src="/images/404-gnome.webp"
              alt="Gnome engineer scratching his head at a broken monitor"
              width={2864}
              height={1964}
              sizes="448px"
              className="w-full max-w-md h-auto mx-auto"
              draggable={false}
              priority
            />
          </div>

          {/* Message */}
          <div className="space-y-3">
            <Heading level={1}>404: Nothing to loot here</Heading>
            <Text color="muted" size="lg">
              Our gnomish engineers are on it, but in the meantime...
            </Text>
          </div>

          {/* Action Button */}
          <div className="mt-8">
            <Button asChild variant="outline" size="lg">
              <Link href="/">
                <img
                  src="/images/hearthstone-icon.png"
                  alt=""
                  className="w-5 h-5"
                  loading="lazy"
                />
                Hearth back home
              </Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
