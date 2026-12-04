// Instalação como app (PWA): Chrome/Edge/Android usam o prompt nativo;
// no iPhone/iPad mostramos o passo a passo do "Adicionar à Tela de Início".
(function () {
  'use strict';
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW', e)));
  }

  const btn = document.getElementById('btnInstall');
  const bar = document.getElementById('installBar');
  let barClosed = false;
  try { barClosed = localStorage.getItem('rc-install-bar') === 'off'; } catch (e) { /* sem storage */ }
  function showInstall(on) {
    btn.classList.toggle('hidden', !on);
    bar.classList.toggle('hidden', !on || barClosed);
  }
  document.getElementById('btnInstallBarClose').onclick = () => {
    barClosed = true; bar.classList.add('hidden');
    try { localStorage.setItem('rc-install-bar', 'off'); } catch (e) { /* ignora */ }
  };
  const sheet = document.getElementById('installSheet');
  const steps = document.getElementById('installSteps');
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return; // já está instalado

  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|WhatsApp|Line\//i.test(ua);
  let deferred = null;

  function openSheet(html) { steps.innerHTML = html; sheet.classList.remove('hidden'); }
  document.getElementById('btnSheetClose').onclick = () => sheet.classList.add('hidden');
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.classList.add('hidden'); });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    showInstall(true);
  });
  window.addEventListener('appinstalled', () => { showInstall(false); deferred = null; });

  if (isIOS || inApp) showInstall(true);

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      showInstall(false);
      return;
    }
    if (inApp) {
      openSheet('<ol><li>Toque nos <b>três pontinhos</b> (⋯) no canto da tela.</li><li>Escolha <b>Abrir no navegador</b> (Safari ou Chrome).</li><li>Lá, toque em <b>Instalar app</b> de novo.</li></ol>');
    } else if (isIOS) {
      openSheet('<ol><li>Toque no botão <b>Compartilhar</b> <span aria-hidden="true">(□↑)</span> na barra do Safari.</li><li>Role e toque em <b>Adicionar à Tela de Início</b>.</li><li>Confirme em <b>Adicionar</b>. O ícone aparece junto com seus apps.</li></ol>');
    } else {
      openSheet('<ol><li>No Chrome ou Edge, abra o menu <b>⋮</b>.</li><li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li></ol>');
    }
  };
  btn.onclick = install;
  document.getElementById('btnInstallBar').onclick = install;
})();
