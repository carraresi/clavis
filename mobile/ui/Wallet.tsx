import { useEffect, useReducer, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Action, Body, Content, Heading, useBack, usePalette } from './shared'
import { Icon, Coin } from './art'
import type { Language, Asset } from './navigation'
import { Hint, Line, Link, Note, Panel, QR, Success, Title } from './Parts'
import { hasPracticeProgress, assets, available, decimal, error, initial, marks, parseUnits, people, personId, qrPayload,
  quantity, receiptUnits, reduce, sampleFee } from './practice'

// The web review has a self-contained rehearsal state. It cannot open, read or
// sign with an account. The native wallet has a separate device-only screen.
export function Wallet ({ language, onExit }: { language: Language, onExit: () => void }) {
  const [s, dispatch] = useReducer(reduce, null, () => initial(marks[Math.floor(Math.random() * marks.length)]))
  const [hidden, hide] = useState(false)
  const { page, asset, person, history, text } = s
  const pt = language === 'pt-BR'
  const c = usePalette()
  const t = (br: string, en: string) => pt ? br : en
  const labels = { wallet: t('Carteira', 'Wallet'), security: t('Segurança', 'Security'),
    receive: t('Receber', 'Receive'), send: t('Enviar', 'Send') }
  const names = { USDT: t('Dólar digital', 'Digital dollars'), BTC: 'Bitcoin', XAUT: t('Ouro digital', 'Digital gold') }
  const tickers = { USDT: 'USDT', BTC: 'BTC', XAUT: 'XAU₮' }
  const q = (which: Asset, amount: bigint) => quantity(which, amount, language)
  const format = (amount: bigint) => q(asset, amount)
  const home = () => dispatch({ type: 'home' })
  const [leaving, setLeaving] = useState(false)
  const requestExit = () => hasPracticeProgress(s) ? setLeaving(true) : onExit()
  const back = () => {
    if (leaving) setLeaving(false)
    else if (page === 'wallet') requestExit()
    else dispatch({ type: 'back' })
  }
  useBack(back)
  useEffect(() => {
    if (!s.pending) return
    const id = s.pending.id
    const timer = setTimeout(() => dispatch({ type: 'settled', id }), 720)
    return () => clearTimeout(timer)
  }, [s.pending])
  const start = (direction: 'receive'|'send') => dispatch({ type: 'start', direction })
  const network = asset === 'BTC' ? 'Bitcoin · regtest' : t('Local · teste', 'Local · test')
  const fee = asset === 'BTC' ? format(sampleFee.BTC) : t('0,0003 ETH de teste', '0.0003 test ETH')
  const units = parseUnits(asset, text)
  const max = available(s)
  const issue = error(s)
  const chip = (chosen: boolean, pressed: boolean) => [styles.chip, {
    backgroundColor: chosen || pressed ? c.soft : c.surface, borderColor: chosen ? c.active : c.line
  }]

  function actionScreen () {
    if (page === 'backup') return <>
      <Hint>{t('1 de 2  ·  Celular atual', '1 of 2  ·  Current phone')}</Hint>
      <Heading>{t('E se você perder o celular?', 'What if you lose your phone?')}</Heading>
      <Body>{t('Vamos ensaiar a troca de aparelho com uma carteira fictícia. Guarde na memória os quatro dígitos abaixo.',
        'Practise changing phones with a fictional wallet. Remember the four digits below.')}</Body>
      <View style={styles.reference}>
        <Icon name="shield" color="#d3f596" size={31}/>
        <Text style={{ color: '#d3f596', fontSize: 15 }}>{t('Identificação da carteira', 'Wallet reference')}</Text>
        <Text style={styles.number}>{s.mark}</Text>
      </View>
      <Hint>{t('Esses dígitos só identificam a carteira. Para recuperá-la no piloto, você precisa das duas partes da cópia de segurança.',
        'These digits only identify the wallet. In the pilot, you need both parts of the backup to restore it.')}</Hint>
      <Action label={t('Trocar de celular', 'Switch phones')} onPress={() => dispatch({ type: 'next' })}/>
    </>
    if (page === 'match') return <>
      <Hint>{t('2 de 2  ·  Novo celular', '2 of 2  ·  New phone')}</Hint>
      <Heading>{t('É a mesma carteira?', 'Is this the same wallet?')}</Heading>
      <Body>{t('Imagine que você já usou a cópia de segurança. Qual identificação estava no celular anterior?',
        'Imagine you have used your backup. Which reference was on your previous phone?')}</Body>
      {marks.map(mark => <Pressable key={mark} onPress={() => dispatch({ type: 'match', mark })} accessibilityRole="button"
        style={({ pressed }) => [styles.mark, { borderColor: c.line, backgroundColor: pressed ? c.soft : c.surface }]}>
        <Icon name="wallet" color={c.active}/><Text style={{ color: c.ink, fontSize: 22, letterSpacing: 4, fontWeight: '600' }}>{mark}</Text>
        <Icon name="arrow" color={c.active}/>
      </Pressable>)}
      {s.wrong && <Hint alert>{t('A identificação é diferente. Volte e confira a carteira original antes de seguir.',
        'The reference is different. Go back and check your original wallet before continuing.')}</Hint>}
      <Action label={t('Ver identificação de novo', 'Check the reference again')} quiet onPress={back}/>
    </>
    if (page === 'restored') return <>
      <Success/>
      <Heading>{t('A identificação confere', 'The references match')}</Heading>
      <Body>{t('Você reconheceu a carteira de teste. Agora pode praticar um pagamento.',
        'You recognised the test wallet. Now you can practise a payment.')}</Body>
      <Note title={t('Na carteira real', 'With a real wallet')} icon="key"
        detail={t('Confirme a recuperação em outro aparelho antes de transferir dinheiro. O e-mail sozinho só dá acesso à conta.',
          'Verify recovery on another device before moving money. Email alone only gives you access to the account.')}/>
      <Action label={t('Receber de Alex', 'Receive from Alex')} onPress={() => start('receive')}/>
      <Action label={t('Ver carteira', 'View wallet')} quiet onPress={home}/>
    </>
    if (page === 'pending') return <View accessibilityLiveRegion="polite" style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
      <ActivityIndicator color={c.active} size="large"/>
      <Body>{t('Simulando a transferência…', 'Simulating the transfer…')}</Body>
    </View>
    if (page === 'done') {
      const last = history[0]
      const received = last.direction === 'receive'
      return <>
        <Success/>
        <Heading>{received ? t('Você recebeu de Alex', 'You received money from Alex') : t('Você enviou para ', 'You sent money to ') + last.person}</Heading>
        <Text style={[styles.value, { color: c.ink }]}>{format(last.units)}</Text>
        <View>
          <Line label={t('Rede', 'Network')} value={network}/>
          <Line label={t('Taxa', 'Fee')} value={received ? t('Paga por Alex', 'Paid by Alex') : fee}/>
          <Line label={t('Novo saldo', 'New balance')} value={format(s.balances[asset])}/>
        </View>
        <Hint>{t('Simulação concluída. Nenhum dinheiro foi movimentado.', 'Simulation complete. No real money moved.')}</Hint>
        {received && <Action label={t('Enviar um presente', 'Send a gift')} onPress={() => start('send')}/>}
        <Action label={t('Ver carteira', 'View wallet')} quiet={received} onPress={home}/>
      </>
    }
    if (page === 'review') return <>
      <Heading>{t('Confira o envio', 'Review your transfer')}</Heading>
      <Panel>
        <Hint>{t('Você vai enviar para ', 'You are sending to ') + person}</Hint>
        <Text style={[styles.value, { color: c.ink }]}>{format(units)}</Text>
        <Hint>{personId[person]}</Hint>
      </Panel>
      <View>
        <Line label={t('Rede', 'Network')} value={network}/>
        <Line label={t('Taxa de teste', 'Test fee')} value={fee}/>
        <Line label={t('Total', 'Total')} value={asset === 'BTC' ? format(units + sampleFee.BTC) : format(units) + ' + ' + fee}/>
        <Line label={t('Saldo após o envio', 'Balance after sending')} value={format(s.balances[asset] - units - (asset === 'BTC' ? sampleFee.BTC : 0n))}/>
      </View>
      <Hint>{asset === 'BTC' ? t('A taxa sai do seu saldo em bitcoin. Confira o destinatário antes de confirmar.',
        'The fee comes from your bitcoin balance. Check the recipient before confirming.') :
        t('A taxa sai de uma reserva de ETH fictício. Em uma carteira real, confira se há saldo para pagar a taxa da rede.',
          'The fee comes from a separate test ETH balance. In a real wallet, check that you have enough to pay the network fee.')}</Hint>
      <Action label={t('Confirmar envio de teste', 'Confirm test transfer')} onPress={() => dispatch({ type: 'confirm' })}/>
      <Action label={t('Cancelar', 'Cancel')} quiet onPress={home}/>
    </>
    if (page !== 'receive' && page !== 'send') return null
    return <>
      <Heading>{labels[page]}</Heading>
      <View style={styles.row} accessibilityRole="radiogroup">
        {assets.map(item => <Pressable key={item} accessibilityRole="radio" aria-checked={asset === item}
          accessibilityLabel={names[item]} onPress={() => dispatch({ type: 'asset', asset: item })}
          style={({ pressed }) => chip(asset === item, pressed)}>
          <Coin asset={item} size={28}/><Text style={{ color: c.ink, fontWeight: '600', fontSize: 14 }}>{tickers[item]}</Text>
        </Pressable>)}
      </View>
      {page === 'receive' ? <>
        <View style={{ alignItems: 'center', gap: 9 }}>
          <Title>{format(receiptUnits[asset])}</Title>
          <QR payload={qrPayload(asset)}/>
          <Hint>{network} · DEMO 7420</Hint>
        </View>
        <Hint>{t('O QR contém apenas texto de exemplo. Em um recebimento real, combine a rede com quem vai enviar.',
          'The QR contains sample text only. For a real payment, agree on the network with the sender.')}</Hint>
        <Action label={t('Simular recebimento de Alex', 'Simulate a payment from Alex')} onPress={() => dispatch({ type: 'receive' })}/>
      </> : max === 0n || (asset !== 'BTC' && s.gas < sampleFee[asset]) ? <>
        <Note icon="wallet" title={t('Saldo disponível', 'Available balance')} detail={format(s.balances[asset])}/>
        <Body>{max === 0n ? t('Receba um valor de teste antes de enviar. A taxa também precisa caber no saldo.',
          'Receive some test funds before sending. Leave enough for the fee too.') :
          t('Você usou todo o saldo de ETH de teste para taxas. Saia da prévia e comece de novo.', 'Your test ETH for fees has run out. Exit the preview and start again.')}</Body>
        {max === 0n ? <Action label={t('Receber de Alex', 'Receive from Alex')} onPress={() => start('receive')}/> :
          <Action label={t('Sair da prévia', 'Exit preview')} onPress={requestExit}/>}
      </> : <>
        <Title>{t('Para quem?', 'Who is it for?')}</Title>
        <View style={styles.row}>
          {people.map(name => <Pressable key={name} accessibilityRole="radio" aria-checked={name === person}
            onPress={() => dispatch({ type: 'person', person: name })} style={({ pressed }) => chip(person === name, pressed)}>
            <Title>{name}</Title><Hint>{personId[name]}</Hint>
          </Pressable>)}
        </View>
        <View style={{ gap: 9 }}>
          <Title>{t('Quanto?', 'How much?')}</Title>
          <View style={[styles.field, { borderColor: c.line }]}>
            <TextInput style={[styles.input, { color: c.ink }]} keyboardType={asset === 'BTC' ? 'number-pad' : 'decimal-pad'}
              value={pt ? text.replace('.', ',') : text} placeholder={asset === 'BTC' ? '0' : t('0,00','0.00')}
              placeholderTextColor={c.sub} autoCorrect={false} autoComplete="off" accessibilityLabel={t('Valor', 'Amount')}
              onChangeText={value => dispatch({ type: 'amount', value: value.replace(',', '.') })}/>
            <Title>{asset === 'BTC' ? 'sats' : tickers[asset]}</Title>
          </View>
          <Hint>{t('Disponível para enviar · ', 'Available to send · ') + format(max)}</Hint>
          <View style={styles.row}>
            {[2n, 1n].map(d => <Pressable key={String(d)} accessibilityRole="button" style={({ pressed }) => [chip(false, pressed), { padding: 4 }]}
              onPress={() => dispatch({ type: 'amount', value: decimal(asset, max / d) })}>
              <Text style={{ color: c.active, fontWeight: '600' }}>{d === 2n ? t('Metade', 'Half') : t('Máximo', 'Max')}</Text>
            </Pressable>)}
          </View>
          {text !== '' && issue && <Hint alert>{issue === 'balance' ? t('O valor ultrapassa o saldo disponível.', 'The amount exceeds your available balance.') :
            asset === 'BTC' ? t('Use um número inteiro de sats.', 'Enter a whole number of sats.') :
              t('Digite um valor positivo com até seis casas decimais.', 'Enter a positive amount with up to six decimal places.')}</Hint>}
        </View>
        <Action disabled={!!issue} label={t('Revisar envio', 'Review transfer')} onPress={() => dispatch({ type: 'review' })}/>
      </>}
    </>
  }

  if (leaving) return <Content key="exit">
    <Heading>{t('Sair e apagar este exercício?', 'Exit and clear this exercise?')}</Heading>
    <Body>{t('Você perderá o progresso, o saldo fictício e o histórico deste exercício.',
      'You’ll lose your progress, practice balance and activity for this exercise.')}</Body>
    <Action label={t('Continuar praticando', 'Keep practising')} onPress={() => setLeaving(false)}/>
    <Action quiet label={t('Sair e apagar', 'Exit and clear')} onPress={onExit}/>
  </Content>

  if (page !== 'wallet' && page !== 'security') return <Content key={page}>
    {page !== 'pending' && page !== 'done' && page !== 'restored' &&
      <Link onPress={back}>{page === 'review' || page === 'match' ? t('Voltar', 'Back') : labels.wallet}</Link>}
    {actionScreen()}
  </Content>

  return <>
    <Content key={page}>
      {page === 'security' ? <>
        <Heading>{labels.security}</Heading>
        <Note icon="shield" title={t('Troca de celular', 'Changing phones')} onPress={() => dispatch({ type: 'backup' })}
          detail={s.recovered ? t('Você concluiu o exercício. Toque para repetir.', 'You completed the exercise. Tap to repeat it.') :
            t('Pratique como conferir a carteira no aparelho novo.', 'Practise checking your wallet on a new phone.')}/>
        <Note icon="key" title={t('Acesso à conta', 'Account sign-in')}
          detail={t('Você entra na Clavis por e-mail ou com uma chave de acesso. Para recuperar a carteira, também precisa da cópia de segurança.',
            'Email or a passkey lets you sign in to Clavis. You also need a backup to restore your wallet.')}/>
        <Note icon="lock" title={t('Cópia de segurança', 'Wallet backup')}
          detail={t('Guarde as duas partes em lugares distintos. Quem tiver as duas poderá abrir a carteira. A Clavis nunca pede esses códigos pelo suporte.',
            'Keep the two parts in separate places. Anyone with both can access the wallet. Clavis support will never ask for these codes.')}/>
        <Action label={t('Sair da prévia', 'Exit preview')} onPress={requestExit}/>
        <Hint>{t('Ao sair, você apaga o saldo e o histórico deste exercício.', 'Leaving clears this exercise’s balance and activity.')}</Hint>
      </> : <>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={{ color: '#d8eadc', fontSize: 15, flex: 1 }}>{t('Dólares de teste','Test dollars')}</Text>
            <Pressable accessibilityRole="button" onPress={() => hide(!hidden)} style={({ pressed }) => [styles.eye, { opacity: pressed ? 0.55 : 1 }]}
              accessibilityLabel={hidden ? t('Mostrar saldo', 'Show balance') : t('Ocultar saldo', 'Hide balance')}>
              <Icon name={hidden ? 'show' : 'hide'} color="#f0fae4" />
            </Pressable>
          </View>
          <Text style={[styles.value, { color: '#fffefa' }]}>{hidden ? '••••••' : q('USDT', s.balances.USDT)}</Text>
          <View style={[styles.row, { marginTop: 23 }]}>
            {(['receive','send'] as const).map(item =>
              <Pressable key={item} accessibilityRole="button" onPress={() => start(item)}
                style={({ pressed }) => [styles.pay, { backgroundColor: item === 'receive' ? '#d3f596' : '#27574a', opacity: pressed ? 0.7 : 1 }]}>
                <Icon name={item} color={item === 'receive' ? '#103e32' : '#ffffff'} size={19} />
                <Text style={{ flexShrink: 1, fontWeight: '600', fontSize: 16, color: item === 'receive' ? '#103e32' : '#ffffff' }}>{labels[item]}</Text>
              </Pressable>)}
          </View>
        </View>
        {!s.recovered && <Note icon="shield" title={t('Teste a recuperação', 'Practise recovery')}
          detail={t('Antes de movimentar o saldo, ensaie a troca de celular.', 'Try changing phones before moving test funds.')}
          onPress={() => dispatch({ type: 'backup' })}/>}
        <View style={{ gap: 8 }}>
          <Title>{t('Na carteira', 'In your wallet')}</Title>
          {assets.map(item => <View key={item} style={[styles.row, styles.asset, { borderBottomColor: c.line }]}>
            <Coin asset={item} size={36}/>
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontSize: 16, fontWeight: '600' }}>{names[item]}</Text></View>
            <Text style={{ color: c.ink, fontSize: 14, fontWeight: '600', maxWidth: '50%' }}>
              {hidden ? '••••' : q(item, s.balances[item])}
            </Text>
          </View>)}
        </View>
        {history.length > 0 && <View>
          <Title>{t('Movimentações de teste', 'Test activity')}</Title>
          {history.map(item => <Line key={item.id}
            label={(item.direction === 'send' ? t('Para ', 'To ') : t('De ', 'From ')) + item.person}
            value={hidden ? '••••' : (item.direction === 'send' ? '− ' : '+ ') + q(item.asset, item.units)}/>)}
        </View>}
        <Hint>{t('Simulação com saldo fictício. Os dados são apagados ao sair.', 'Practice with fictional funds. Your data is cleared when you exit.')}</Hint>
      </>}
    </Content>
    <View style={[styles.row, styles.tabs, { borderTopColor: c.line }]}>
      {(['wallet','security'] as const).map(item => {
        const active = page === item
        const color = active ? c.active : c.sub
        return <Pressable key={item} accessibilityRole="tab" aria-selected={active} accessibilityState={{ selected: active }}
          onPress={() => item === 'wallet' ? home() : dispatch({ type: 'security' })}
          style={({ pressed }) => [styles.tab, { backgroundColor: active || pressed ? c.soft : c.surface }]}>
          <Icon name={item === 'security' ? 'shield' : item} color={color} />
          <Text style={{ color, fontSize: 13, fontWeight: active ? '700' : '500' }}>{labels[item]}</Text>
        </Pressable>
      })}
    </View>
  </>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  value: { fontWeight: '700', letterSpacing: -1.1, fontSize: 30 },
  reference: { backgroundColor: '#103e32', padding: 24, gap: 9, borderRadius: 22, alignItems: 'center' },
  number: { fontWeight: '600', fontSize: 40, color: '#fffefa', letterSpacing: 7 },
  mark: { borderRadius: 18, borderWidth: 1, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { flex: 1, minHeight: 45, alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 15, paddingVertical: 10 },
  field: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderWidth: 1, borderRadius: 16, gap: 6 },
  input: { flex: 1, minWidth: 0, minHeight: 64, fontSize: 25, fontWeight: '600' },
  card: { backgroundColor: '#103e32', borderRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  eye: { width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end' },
  pay: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 50, borderRadius: 16, paddingHorizontal: 5, justifyContent: 'center' },
  asset: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { paddingHorizontal: 22, paddingVertical: 10, borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 4, borderRadius: 16 }
})
