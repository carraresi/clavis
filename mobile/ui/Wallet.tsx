import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Action, Body, Content, Heading, useBack, usePalette } from './shared'
import { Icon, Coin, type SymbolName } from './art'
import { previousPage, type Asset, type Language } from './navigation'

type Page = 'wallet' | 'send' | 'receive' | 'security'
type Props = { language: Language, onExit: () => void, onSignOut?: () => void, hasPasskey?: boolean }
const assets: Asset[] = ['USDT','BTC','XAUT']

function Note ({ icon, title, detail }: { icon: SymbolName, title: string, detail: string }) {
  const c = usePalette()
  return <View style={[s.note, { backgroundColor: c.soft }]}>
    <Icon name={icon} color={c.active} />
    <View style={{ flex: 1, gap: 5 }}>
      <Text style={{ color: c.ink, fontSize: 16, fontWeight: '700' }}>{title}</Text>
      <Text style={{ color: c.sub, fontSize: 15, lineHeight: 21 }}>{detail}</Text>
    </View>
  </View>
}

export function Wallet ({ language, onExit, onSignOut, hasPasskey }: Props) {
  const [page, setPage] = useState<Page>('wallet')
  const [hidden, hide] = useState(false)
  const [selected, select] = useState<Asset>('USDT')
  const pt = language === 'pt-BR'
  const c = usePalette()
  const t = (br: string, en: string) => pt ? br : en
  const label = {
    wallet: t('Carteira', 'Wallet'), security: t('Segurança', 'Security'),
    receive: t('Receber', 'Receive'), send: t('Enviar', 'Send')
  }
  const name = { USDT: t('Dólar digital', 'Digital dollars'), BTC: 'Bitcoin', XAUT: t('Ouro digital', 'Digital gold') }
  const ticker = { USDT: 'USDT', BTC: 'BTC', XAUT: 'XAU₮' }
  const choosing = page === 'send' || page === 'receive'
  const back = () => previousPage(page) === 'wallet' ? setPage('wallet') : onExit()
  useBack(back)
  const balance = hidden ? '••••••' : t('US$ 0,00', 'US$0.00')

  return <>
    <Content key={page}>
      {choosing ? <>
        <Pressable onPress={back} accessibilityRole="button" style={({ pressed }) => [s.inline, { opacity: pressed ? 0.6 : 1, alignSelf: 'flex-start' }]}>
          <Icon name="back" color={c.active} /><Text style={[s.strong, { color: c.active }]}>{label.wallet}</Text>
        </Pressable>
        <Heading>{label[page]}</Heading>
        <Body>{page === 'send' ? t('O que você quer enviar?', 'What would you like to send?') : t('O que você quer receber?', 'What would you like to receive?')}</Body>
      </> : page === 'wallet' ? <>
        <View style={s.card}>
          <View style={s.row}>
            <Text style={{ color: '#d8eadc', fontSize: 15, flex: 1 }}>{t('Saldo de exemplo','Example balance')}</Text>
            <Pressable accessibilityRole="button" onPress={() => hide(!hidden)} style={({ pressed }) => [s.eye, { opacity: pressed ? 0.55 : 1 }]}
              accessibilityLabel={hidden ? t('Mostrar saldo', 'Show balance') : t('Ocultar saldo', 'Hide balance')}>
              <Icon name={hidden ? 'show' : 'hide'} color="#f0fae4" />
            </Pressable>
          </View>
          <Text style={s.amount}>{balance}</Text>
          <View style={[s.row, { marginTop: 24 }]}>
            {(['receive','send'] as const).map(item =>
              <Pressable key={item} accessibilityRole="button" onPress={() => { select('USDT'); setPage(item) }}
                style={({ pressed }) => [s.inline, s.pay, { backgroundColor: item === 'receive' ? '#d3f596' : '#27574a', opacity: pressed ? 0.7 : 1 }]}>
                <Icon name={item} color={item === 'receive' ? '#103e32' : '#ffffff'} size={19} />
                <Text style={[s.strong, { flexShrink: 1, color: item === 'receive' ? '#103e32' : '#ffffff' }]}>{label[item]}</Text>
              </Pressable>)}
          </View>
        </View>
        <Text accessibilityRole="header" style={{ fontSize: 21, letterSpacing: -0.5, fontWeight: '700', color: c.ink, marginTop: 4 }}>
          {t('Na carteira', 'In your wallet')}
        </Text>
      </> : <>
        <Heading>{label.security}</Heading>
        <Note icon="key" title={hasPasskey ? t('Chave de acesso cadastrada', 'Passkey added') : t('Acesso à conta','Account sign-in')}
          detail={t('O e-mail ou a chave de acesso serve para entrar na Clavis. Só isso não recupera sua carteira.', 'Email or a passkey lets you sign in to Clavis. Restoring your wallet takes a separate backup.')} />
        <Note icon="lock" title={t('Bloqueio da carteira', 'Wallet lock')}
          detail={t('No aplicativo, ao voltar de outro app, você confirma sua identidade no celular para abrir a carteira.', 'When you switch back to the app, your phone asks you to verify your identity before the wallet opens.')} />
        <Note icon="shield" title={t('Novo celular', 'New phone')}
          detail={t('A recuperação ainda está em desenvolvimento. Nunca compartilhe suas palavras de recuperação, mesmo com alguém que diga ser da Clavis.', 'Recovery is still in development. Never share your recovery words, even with someone claiming to be from Clavis.')} />
        <Action label={onSignOut ? t('Bloquear carteira', 'Lock wallet') : t('Sair da prévia','Exit preview')} onPress={onExit}/>
        {onSignOut && <Action label={t('Sair da conta','Sign out')} quiet onPress={onSignOut} />}
      </>}

      {page !== 'security' && <>
        <View style={{ gap: 4 }}>
          {assets.map(asset => {
            const active = choosing && selected === asset
            const row = <>
              <Coin asset={asset} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[s.strong, { color: c.ink }]}>{name[asset]}</Text>
                <Text style={{ color: c.sub, fontSize: 13 }}>{ticker[asset]}</Text>
              </View>
              {choosing ? <View style={[s.mark, { borderColor: active ? c.active : c.line }]}>{active && <Icon name="check" color={c.active} size={16}/>}</View> :
                <Text style={{ color: c.ink, fontSize: 15, fontWeight: '600' }}>{balance}</Text>}
            </>
            return choosing ?
              <Pressable key={asset} accessibilityRole="radio" aria-checked={active} accessibilityState={{ checked: active }} onPress={() => select(asset)}
                style={({ pressed }) => [s.row, s.option, { backgroundColor: active || pressed ? c.soft : c.surface, borderColor: active ? c.active : c.line }]}>{row}</Pressable> :
              <View key={asset} style={[s.row, s.asset, { borderBottomColor: c.line }]}>{row}</View>
          })}
        </View>
        {choosing && <View accessibilityLiveRegion="polite">
          <Note icon="shield" title={name[selected]} detail={selected === 'BTC' ?
            (page === 'send'
              ? t('Confira o endereço com quem vai receber e veja a taxa antes de confirmar.', 'Check the address with the recipient and review the fee before you confirm.')
              : t('Combine a rede com quem vai enviar. Um endereço de teste não serve para receber bitcoin de verdade.', 'Agree on the network with the sender. A test address cannot receive real bitcoin.')) :
            (page === 'send'
              ? t('Confirme se o destinatário aceita ' + ticker[selected] + ' na rede escolhida. Confira o endereço e a taxa.', 'Check that the recipient accepts ' + ticker[selected] + ' on your chosen network. Review the address and fee.')
              : t('Antes de compartilhar seu endereço, combine com a outra pessoa qual rede usar para receber ' + ticker[selected] + '.', 'Before sharing your address, agree with the sender on which network to use for ' + ticker[selected] + '.'))} />
        </View>}
        <View style={[s.inline, { paddingHorizontal: 2, alignItems: 'flex-start' }]}>
          <Icon name="lock" color={c.sub} size={17} />
          <Text style={{ color: c.sub, fontSize: 14, lineHeight: 20, flex: 1 }}>
            {t('Envios e recebimentos estão desativados nesta versão.', 'Sending and receiving are disabled in this version.')}
          </Text>
        </View>
      </>}
    </Content>
    <View style={[s.row, s.tabs, { borderTopColor: c.line }]}>
      {(['wallet','security'] as const).map(item => {
        const active = page === item || (item === 'wallet' && choosing)
        const color = active ? c.active : c.sub
        return <Pressable key={item} accessibilityRole="tab" aria-selected={active} accessibilityState={{ selected: active }} onPress={() => setPage(item)}
          style={({ pressed }) => [s.tab, { backgroundColor: active || pressed ? c.soft : c.surface }]}>
          <Icon name={item === 'security' ? 'shield' : item} color={color} />
          <Text style={{ color, fontSize: 13, fontWeight: active ? '700' : '500' }}>{label[item]}</Text>
        </Pressable>
      })}
    </View>
  </>
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  strong: { fontWeight: '600', fontSize: 16 },
  card: { backgroundColor: '#103e32', borderRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  eye: { width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end' },
  amount: { fontSize: 36, color: '#fffefa', fontWeight: '600', letterSpacing: -1.1 },
  pay: { flex: 1, minHeight: 50, borderRadius: 16, paddingHorizontal: 6, justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: 18, padding: 16, gap: 12 },
  option: { borderWidth: 1, padding: 10, borderRadius: 14, marginBottom: 4 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' },
  asset: { paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { paddingHorizontal: 22, paddingVertical: 10, borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 4, borderRadius: 16 }
})
