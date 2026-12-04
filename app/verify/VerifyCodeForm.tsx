/** Plain GET form so it works without JavaScript; /verify turns ?code= into a redirect. */
export function VerifyCodeForm({ defaultValue = '', error }: { defaultValue?: string; error?: string }) {
  return (
    <form action="/verify" method="get" className="space-y-2" role="search" aria-label="Verify a credential">
      <label htmlFor="verify-code" className="block text-xs font-semibold text-[#0f172a]">
        Credential code or link
      </label>
      <div className="flex flex-col gap-2 text-sm sm:flex-row">
        <input
          id="verify-code"
          name="code"
          defaultValue={defaultValue}
          required
          maxLength={300}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. Xk3_9pQa2B or a full verify link"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'verify-code-error' : undefined}
          className={`flex-1 rounded-full border bg-white px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1f7d52] ${
            error ? 'border-rose-400' : 'border-black/10'
          }`}
        />
        <button
          type="submit"
          className="rounded-full bg-[#1f7d52] px-6 py-3 text-sm font-semibold text-white hover:bg-[#17603f] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1f7d52] cursor-pointer"
        >
          Verify
        </button>
      </div>
      {error && (
        <p id="verify-code-error" className="pl-4 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </form>
  )
}
