const MINUTE = 60000

function formatReminderCountdown(minutesBefore) {
  if (minutesBefore >= 10080 && minutesBefore % 10080 === 0) return `${minutesBefore / 10080} hafta kaldı`
  if (minutesBefore >= 1440 && minutesBefore % 1440 === 0) return `${minutesBefore / 1440} gün kaldı`
  if (minutesBefore >= 60 && minutesBefore % 60 === 0) return `${minutesBefore / 60} saat kaldı`
  return `${minutesBefore} dakika kaldı`
}

function getDueReminders(events, now = Date.now()) {
  const due = []
  for (const e of events) {
    if (e.completed) continue
    const target = new Date(e.date).getTime()
    if (isNaN(target)) continue
    for (const r of e.reminders || []) {
      if (r.fired) continue
      if (target - r.minutesBefore * MINUTE <= now) {
        due.push({ event: e, reminder: r })
      }
    }
  }
  return due
}

module.exports = { getDueReminders, formatReminderCountdown }
