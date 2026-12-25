import Image from "next/image"
import Link from "next/link"
import {
  BookOpen,
  CalendarDays,
  Clock,
  Gift,
  MapPin,
  Phone,
  Send,
  Sparkles,
} from "lucide-react"
import { Header } from "@/components/header"

const infoCards = [
  {
    title: "Weekly Sessions",
    value: "Every Sunday",
    detail: "10:00 AM - 12:00 Noon",
    icon: Clock,
  },
  {
    title: "Venue",
    value: "Dakshina Dwaraka Dham",
    detail: "ISKCON Thiruvanmiyur",
    icon: MapPin,
  },
  {
    title: "Contact Us",
    value: "96009 67108",
    detail: "For registration and details",
    icon: Phone,
  },
  {
    title: "Special Offer",
    value: "Free for ICVK Parents",
    detail: "Join the community today",
    icon: Gift,
  },
]

const discussionTopics = [
  { title: "Purpose of Life", description: "What is the real purpose of life?" },
  { title: "Life After Death", description: "What happens after death?" },
  {
    title: "Modern Problems",
    description: "Why have problems increased even as science has advanced?",
  },
  { title: "Law of Karma", description: "How does karma work in everyday life?" },
]

export default function GitaLifeHome() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
      <section className="relative overflow-hidden bg-[#2D0A0A] text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-[0.07]"
          style={{ backgroundImage: "url('/assets/5BlackWhiteMandalaPattern3.jpg')" }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#2D0A0A] via-[#3B0D0D] to-[#2D0A0A]" aria-hidden="true" />

        <div className="relative mx-auto grid min-h-[calc(100svh-4.5rem)] max-w-6xl gap-10 px-4 py-9 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:py-12">
          <div>
            <Image
              src="/assets/activities/gita-life/Gita_life_logo.png"
              alt="Gita Life Logo"
              width={500}
              height={500}
              priority
              className="mx-auto h-auto w-64 drop-shadow-2xl sm:w-80 lg:mx-0 lg:w-96"
            />

            <h1 className="mt-7 max-w-xl font-serif text-2xl font-medium italic leading-snug text-[#FFB81C] sm:text-3xl lg:mt-8">
              &ldquo;Foundational Concepts of the Gita&rdquo;
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/80 sm:text-lg">
              An accessible programme for families to explore the timeless wisdom of the Bhagavad Gita and apply its
              principles in everyday life.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white shadow-lg shadow-black/20 transition-colors hover:bg-[#D97706] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB81C]"
              >
                Register Now
                <Send className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="relative">
            <figure className="relative rounded-[1.15rem] bg-gradient-to-br from-[#FFB81C]/80 via-white/15 to-[#EA580C]/60 p-[1px] shadow-2xl shadow-black/30 ring-1 ring-[#FFB81C]/20">
              <div className="relative overflow-hidden rounded-[1.08rem] bg-[#2D0A0A] ring-1 ring-black/25">
                <Image
                  src="/assets/activities/gita-life/krishna-arjuna-hero-full.jpg"
                  alt="Krishna and Arjuna"
                  width={1200}
                  height={1162}
                  priority
                  className="h-auto w-full object-cover"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(32deg,rgba(45,10,10,0.95)_0%,rgba(45,10,10,0.72)_30%,rgba(45,10,10,0.24)_52%,transparent_78%)]"
                  aria-hidden="true"
                />
                <figcaption className="absolute inset-x-0 bottom-0 px-5 pb-5 sm:px-7 sm:pb-7">
                  <div className="h-px w-14 bg-[#FFB81C]" aria-hidden="true" />
                  <p className="mt-4 max-w-sm font-[family-name:var(--font-poppins)] text-base font-semibold leading-snug text-white drop-shadow-md sm:max-w-md sm:text-2xl">
                    &ldquo;Simply by knowing the science of Krishna, one becomes free.&rdquo;
                  </p>
                </figcaption>
              </div>
            </figure>
          </div>
        </div>
      </section>

      <section className="mx-auto -mt-8 grid max-w-6xl gap-4 px-4 pb-10 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        {infoCards.map((item) => {
          const Icon = item.icon
          return (
            <article key={item.title} className="relative rounded-lg border border-[#EA580C]/10 bg-white/95 dark:border-border dark:bg-card p-5 shadow-lg shadow-[#2D0A0A]/5">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF3DF] text-[#EA580C] dark:bg-muted dark:text-[#FB923C]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-[#D97706] dark:text-[#FFB81C]">{item.title}</p>
              <h2 className="mt-2 text-xl font-bold text-foreground">{item.value}</h2>
              <p className="mt-1 text-sm leading-6 text-[#5F3B2E]/75 dark:text-muted-foreground">{item.detail}</p>
            </article>
          )
        })}
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_0.85fr]">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EA580C]/10 px-4 py-2 text-sm font-bold text-[#EA580C] dark:text-[#FB923C]">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Bhagavad Gita Study
          </div>
          <h2 className="mt-5 font-[family-name:var(--font-poppins)] text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Unlock the Wisdom of Life
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-8 text-[#5F3B2E] dark:text-muted-foreground">
            Sessions are interactive. Participants are encouraged to ask questions and receive thoughtful answers. The
            Hare Krishna Mahamantra is introduced, and each session concludes with delicious prasadam.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {discussionTopics.map((topic) => (
              <article key={topic.title} className="rounded-lg border border-[#EA580C]/10 bg-white/95 dark:border-border dark:bg-card p-5 shadow-sm">
                <div className="mb-3 h-2 w-2 rounded-full bg-[#EA580C]" />
                <h3 className="text-lg font-bold text-foreground">{topic.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#5F3B2E]/75 dark:text-muted-foreground">{topic.description}</p>
              </article>
            ))}
          </div>
        </div>

        <aside className="self-start rounded-lg border border-[#EA580C]/15 bg-white/95 dark:border-border dark:bg-card p-6 shadow-lg shadow-[#2D0A0A]/5">
          <div className="flex gap-5">
            <Image
              src="/assets/srila-prabhupada.png"
              alt="Srila Prabhupada"
              width={112}
              height={112}
              className="h-24 w-24 shrink-0 rounded-full border-2 border-[#EA580C] object-cover"
            />
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#D97706] dark:text-[#FFB81C]">Based on the teachings of</p>
              <h2 className="mt-2 text-xl font-bold leading-tight text-foreground">
                His Divine Grace A.C. Bhaktivedanta Swami Prabhupada
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#5F3B2E]/75 dark:text-muted-foreground">
                Founder-Acharya of the International Society for Krishna Consciousness.
              </p>
            </div>
          </div>
        </aside>
      </section>

      <section className="border-t border-[#EA580C]/15 bg-white px-4 dark:border-border dark:bg-card py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#D97706] dark:text-[#FFB81C]">Participant registration</p>
            <h2 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
              Joining Gita Life? Register first and our team will guide you.
            </h2>
          </div>
          <Link
            href="/register"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2D0A0A] px-6 dark:bg-[#5C1616] dark:hover:bg-[#6F1D1D] text-sm font-bold text-[#FFB81C] transition-colors hover:bg-[#451010] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            Register Now
            <Send className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="bg-background px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center gap-2 text-sm font-medium text-[#5F3B2E] dark:text-muted-foreground">
          <CalendarDays className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
          <span>Weekly Sunday sessions at Dakshina Dwaraka Dham.</span>
          <Sparkles className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
        </div>
      </section>
      </main>
    </div>
  )
}
