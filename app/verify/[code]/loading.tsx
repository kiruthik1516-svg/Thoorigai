import { VerifyChrome } from '../VerifyChrome'

/** Shown while a credential is looked up: the page's shape, so nothing jumps when it arrives. */
export default function VerifyLoading() {
  return (
    <VerifyChrome>
      <div
        aria-busy="true"
        className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1.35fr_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8"
      >
        {/* role=status sits on the hidden text only: globals.css paints every role=status box green. */}
        <span role="status" className="sr-only">
          Checking this credential…
        </span>
        <div className="h-[74px] animate-pulse rounded-2xl bg-[#e3ebe6] motion-reduce:animate-none lg:col-start-2 lg:row-start-1" />
        <div className="mx-auto aspect-[620/877] w-full max-w-[620px] animate-pulse rounded-[6px] bg-[#e7ece9] motion-reduce:animate-none lg:col-start-1 lg:row-span-2 lg:row-start-1" />
        <div className="space-y-4 rounded-[22px] border border-black/5 bg-white p-6 sm:p-7 lg:col-start-2 lg:row-start-2">
          <div className="h-6 w-3/4 animate-pulse rounded-lg bg-[#eef2f0] motion-reduce:animate-none" />
          <div className="h-4 w-1/2 animate-pulse rounded-lg bg-[#eef2f0] motion-reduce:animate-none" />
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-10 animate-pulse rounded-lg bg-[#f3f6f4] motion-reduce:animate-none" />
          ))}
          <div className="h-10 animate-pulse rounded-full bg-[#e3ebe6] motion-reduce:animate-none" />
        </div>
      </div>
    </VerifyChrome>
  )
}
