import { Hammer } from "lucide-react";

const PLANNED = [
  {
    title: "Break something",
    body: "Cancel a supplier, cut the budget or flood the shop with orders.",
  },
  {
    title: "Watch the recovery",
    body: "Five AI agents inspect the business, talk to each other and use real tools to repair it.",
  },
  {
    title: "Check the result",
    body: "Independent checks decide whether the business recovered. Failures are shown as failures.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold tracking-tight">ChaosOffice</p>
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-md border border-chaos px-3 py-1.5 text-sm font-medium text-chaos"
        >
          <Hammer aria-hidden="true" className="size-4" />
          In development: foundation only
        </p>
      </header>

      <main className="flex flex-1 flex-col justify-center py-16">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
          Break the business.{" "}
          <span className="text-chaos">Watch AI rebuild it.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          ChaosOffice is a sandbox for testing autonomous AI workforces. You
          disrupt a small simulated shop, and a team of agents tries to bring it
          back.
        </p>

        <section aria-labelledby="planned" className="mt-16">
          <h2 id="planned" className="text-xl font-semibold">
            What it will do
          </h2>
          <p className="mt-1 text-muted">
            None of this works yet. The simulation is the next thing to be built.
          </p>
          <ul className="mt-6 grid gap-6 border-t border-line pt-6 sm:grid-cols-3">
            {PLANNED.map((item) => (
              <li key={item.title}>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-1 leading-relaxed text-muted">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-line pt-4 text-sm text-muted">
        All business activity is simulated. No real purchases or payments are
        made.
      </footer>
    </div>
  );
}
