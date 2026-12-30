export function gate({ t, btn, icon, pt, vault, available, landscape }) {
  const title = vault
    ? t('Welcome back', 'Boas-vindas de volta')
    : t('Create your wallet', 'Crie sua carteira')
  const detail = vault
    ? t(
        'Use your passkey to open the test wallet saved in this browser.',
        'Use sua chave de acesso para abrir a carteira de teste salva neste navegador.',
      )
    : t(
        'Protect your test wallet with a passkey. Your device may ask you to confirm twice.',
        'Proteja sua carteira de teste com uma chave de acesso. O dispositivo pode pedir duas confirmações.',
      )
  return `<header><div><b><img src="/clavis.svg" width="37" alt="">Clavis</b>
 <aside><small class="status">${t('Test mode', 'Modo de teste')}</small>${btn('lang', pt ? 'EN' : 'PT-BR', 'lang')}</aside></div></header>
 <article class="welcome">
 <section class="entry">
 <div class="art"><div class="edition">Developer Preview &nbsp; / &nbsp; 0.2</div>
 <div class="motto">${t('Your keys.<br>Your wallet.', 'Suas chaves.<br>Sua carteira.')}</div>
 ${landscape()}</div>
 <div class="setup"><h1>${title}</h1>
 <p>${available ? detail : t('Passkey storage is unavailable here. Try a temporary wallet or restore your test backup.', 'Não há suporte para salvar com chave de acesso aqui. Experimente uma carteira temporária ou restaure seu backup de teste.')}</p>
 ${available ? btn(vault ? 'unlock' : 'create', icon('key') + (vault ? t('Unlock with passkey', 'Desbloquear com chave de acesso') : t('Create with passkey', 'Criar com chave de acesso')), 'dark') : ''}
 ${btn('restore', icon('reset') + t('Restore from backup', 'Restaurar backup'), 'outline')}
 ${btn('temporary', t('Try a temporary wallet', 'Testar uma carteira temporária') + icon('go', 16), 'link')}
 <small>${icon('shield', 18)}${t('No real funds. Test addresses only.', 'Sem fundos reais. Só endereços de teste.')}</small></div></section>
 <footer>Bitcoin regtest · USDT ${t('example', 'de exemplo')}<span>${t('Open source · Built with Tether WDK', 'Código aberto · Feita com Tether WDK')}</span></footer>
 </article>`
}
