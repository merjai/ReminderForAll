let selectedColor = window.Constants.COLORS[0]
const $ = (id) => document.getElementById(id)

function buildColors() {
  const picker = $('qa-colors')
  window.Constants.COLORS.forEach((c) => {
    const btn = document.createElement('button')
    btn.className = 'color-swatch' + (c === selectedColor ? ' selected' : '')
    btn.dataset.color = c
    btn.style.background = c
    btn.addEventListener('click', () => {
      selectedColor = c
      document.querySelectorAll('#qa-colors .color-swatch').forEach((s) => {
        s.classList.toggle('selected', s.dataset.color === c)
      })
    })
    picker.appendChild(btn)
  })
}

function showError(msg) {
  $('qa-error').textContent = msg
}

function closeWindow() {
  window.close()
}

$('qa-close').addEventListener('click', closeWindow)
$('qa-cancel').addEventListener('click', closeWindow)
$('qa-save').addEventListener('click', async () => {
  const title = $('qa-title').value.trim()
  const date = $('qa-date').value
  const note = $('qa-note').value.trim()
  if (!title) { showError('Etkinlik adı gerekli'); return }
  if (!date) { showError('Tarih seçmelisin'); return }
  try {
    const result = await window.ajandaAPI.quickAdd({ title, date, note, color: selectedColor })
    if (result && result.ok) window.close()
    else showError('Kaydedilemedi, tekrar dene')
  } catch (err) {
    console.error('Hızlı ekleme hatası:', err)
    showError('Kaydedilemedi, tekrar dene')
  }
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeWindow()
})

buildColors()
$('qa-title').focus()