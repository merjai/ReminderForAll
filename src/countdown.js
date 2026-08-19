(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.Countdown = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function getTimeLeft(dateStr) {
    const target = new Date(dateStr)
    const now = new Date()
    const diff = target - now

    if (diff < 0) return { status: 'past', text: 'Geçti', days: 0, hours: 0 }

    const totalMinutes = Math.floor(diff / 60000)
    const days = Math.floor(totalMinutes / 1440)
    const hours = Math.floor((totalMinutes % 1440) / 60)
    const minutes = totalMinutes % 60

    let text = ''
    if (days > 0) text = `${days} gün ${hours} saat kaldı`
    else if (hours > 0) text = `${hours} saat ${minutes} dakika kaldı`
    else text = `${minutes} dakika kaldı`

    const status = days <= 3 ? 'soon' : 'future'
    return { status, text, days, hours }
  }

  function formatDate(iso) {
    const d = new Date(iso)
    return d.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  function getStatus(e) {
    if (e.completed) return 'done'
    const target = new Date(e.date)
    return target < new Date() ? 'past' : 'future'
  }

  return { getTimeLeft, formatDate, getStatus }
})
