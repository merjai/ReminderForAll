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

    if (diff < 0) return { status: 'past', text: 'Geçti', days: 0, hours: 0, minutes: 0, seconds: 0 }

    const totalSeconds = Math.floor(diff / 1000)
    const days = Math.floor(totalSeconds / 86400)
    const hours = Math.floor((totalSeconds % 86400) / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    let text = ''
    if (days > 0) text = `${days} gün ${hours} saat kaldı`
    else if (hours > 0) text = `${hours} saat ${minutes} dakika kaldı`
    else if (minutes > 0) text = `${minutes} dakika ${seconds} saniye kaldı`
    else text = `${seconds} saniye kaldı`

    const status = days <= 3 ? 'soon' : 'future'
    return { status, text, days, hours, minutes, seconds }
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
