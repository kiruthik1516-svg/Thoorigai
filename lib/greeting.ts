export type GreetingData = {
  greeting: string
  subcopy: string
  formattedDate: string
}

// The academy runs on India time. Reading the hour and date there (not the machine's clock) makes the server (UTC)
// and the browser render the same greeting, so React does not throw away the server's page (hydration error #418).
const INDIA_HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' })
const INDIA_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function getTimeBasedGreeting(now: Date = new Date()): GreetingData {
  const hours = Number(INDIA_HOUR.format(now)) % 24

  const formattedDate = INDIA_DATE.format(now).toUpperCase()

  if (hours >= 5 && hours < 12) {
    return {
      greeting: 'Good morning',
      subcopy: "Ready for a productive day? Here's what's happening across ThoorigAI Infotech.",
      formattedDate,
    }
  } else if (hours >= 12 && hours < 17) {
    return {
      greeting: 'Good afternoon',
      subcopy: "Keep up the momentum. Here's what's happening across ThoorigAI Infotech.",
      formattedDate,
    }
  } else if (hours >= 17 && hours < 22) {
    return {
      greeting: 'Good evening',
      subcopy: "Wrapping up today's sessions. Here's what's happening across ThoorigAI Infotech.",
      formattedDate,
    }
  } else {
    return {
      greeting: 'Good evening',
      subcopy: 'Reviewing after-hours academy operations and records.',
      formattedDate,
    }
  }
}
