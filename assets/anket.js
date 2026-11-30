(() => {
  'use strict';
  const form = document.querySelector('#okuma-anketi');
  const support = document.querySelector('#destek');
  const status = document.querySelector('#anket-durum');
  const button = document.querySelector('#gonder');
  const api = '/api/anket/ilk-durak';
  const query = new URLSearchParams(location.search);
  const source = query.get('kaynak') === 'instagram' ? 'instagram' : 'web';
  let invite = new URLSearchParams(location.hash.slice(1)).get('davet');
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const invalidInvite = invite !== null && !/^[a-zA-Z0-9_-]{32,128}$/.test(invite);
  const requestId = globalThis.crypto?.randomUUID?.();
  const value = name => form.querySelector('input[name="' + name + '"]:checked')?.value || null;
  let ready = false, sending = false, done = false;
  const sync = () => {
    const acquired = value('edinme'), reading = value('okuma');
    // A child may have read a shared copy without acquiring their own.
    const show = acquired === 'hayir' || reading === 'baslamadi';
    support.hidden = !show; support.disabled = !show;
    if (!show) support.querySelectorAll('input').forEach(i => { i.checked = false; });
    button.disabled = !ready || sending || done || !acquired || !reading;
  };
  form.addEventListener('change', sync);
  form.addEventListener('submit', e => { e.preventDefault(); });
  button.addEventListener('click', async () => {
    if (button.disabled || !form.reportValidity()) return;
    sending = true; sync(); status.textContent = 'Yanıtın gönderiliyor…';
    try {
      const response = await fetch(api, {method:'POST', credentials:'omit', cache:'no-store',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({request_id:requestId, edinme:value('edinme'), okuma:value('okuma'),
          destek:support.disabled ? null : value('destek'), kaynak:source, davet:invite})});
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error();
      const data = await response.json();
      if (data.saved !== true) throw Error();
      done = true; invite = null;
      form.querySelectorAll('fieldset').forEach(f => {f.disabled = true;});
      status.textContent = 'Yolculuğumuza katıldığın için teşekkür ederiz. Herkes kendi hızında okur!';
    } catch {status.textContent = 'Yanıt kaydedilemedi. Lütfen tekrar dene.';}
    finally {sending = false; sync();}
  });
  sync();
  if (invalidInvite || !requestId) {status.textContent = 'Bağlantı geçersiz veya tarayıcı desteklenmiyor.'; return;}
  fetch(api, {credentials:'omit', cache:'no-store'}).then(async r => {
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) return;
    const data = await r.json();
    ready = data.active === true && data.survey === 'ilk-durak';
    if (ready) status.textContent = 'Hazır olduğunda yanıtını gönderebilirsin.';
    sync();
  }).catch(() => {});
})();