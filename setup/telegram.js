const $ = s => document.querySelector(s)
const key = location.hash.slice(1)
history.replaceState(null, '', '/')
const warn = $('[role=alert]')
function showError(text) {
  warn.textContent = text
  warn.hidden = false
}
async function post(button, path, payload) {
  button.disabled = true
  warn.hidden = true
  try {
    const response = await fetch(path,{
      method:'POST',headers:{'Content-Type':'application/json','X-Nalar-Setup':key},
      body:JSON.stringify(payload),redirect:'error',credentials:'omit',
    })
    const body = await response.json()
    if (!response.ok) return showError(body.error || 'Setup failed. Try again.')
    return body
  } catch {
    showError('The local setup service is unavailable. Restart it with npm run telegram:setup.')
  } finally { button.disabled = false }
}
if (!key) {
  $('form button').disabled = true
  showError('Open the complete setup link from the current session. Run npm run telegram:setup if it has expired.')
}
$('form').addEventListener('submit',async e=>{
  e.preventDefault()
  const token = $('#token').value
  $('#token').value = ''
  const pair = await post($('form button'),'/pair',{token})
  if (!pair) return
  $('#bot').href = 'https://t.me/' + pair.name + '?start=' + pair.code
  $('#bot').textContent = '@' + pair.name
  $('#command').textContent = '/nalar ' + pair.code
  $('#start').hidden = true
  $('#verify').hidden = false
})
$('#confirm').addEventListener('click',async()=>{
  const data = await post($('#confirm'),'/confirm',{})
  if (!data) return
  $('#verify').hidden = true
  $('#done').hidden = false
  $('#result').textContent = data.result === 'queued' ?
    'Nalar has queued a check. If today’s brief is ready, look for it in Telegram in a few minutes. You can close this page.' :
    'The connection is saved. The next scheduled check will pick it up. You can close this page.'
})
