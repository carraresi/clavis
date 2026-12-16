import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as Crypto from 'expo-crypto'
import * as Device from 'expo-local-authentication'
import { WdkAppProvider, createSecureStorage, useWdkApp, useWalletManager } from '@tetherto/wdk-react-native-core'
import { localId, profile } from './profile'
import { startSession, type LocalWallet, type WalletError, type WalletSnapshot } from './session'

type Props = {
  userId: string
  language: 'pt-BR' | 'en'
  children: React.ReactNode
}

const WalletContext = createContext<LocalWallet | null>(null)
const worklet = { bundle: require('./generated/worklet.bundle.js') as string }

export function useLocalWallet (): LocalWallet {
  const wallet = useContext(WalletContext)
  if (!wallet) throw new Error('WalletProvider is required')
  return wallet
}

async function deviceCheck (language: Props['language']): Promise<WalletError> {
  const pt = language === 'pt-BR'
  const result = await Device.authenticateAsync({
    promptMessage: pt ? 'Confirme sua identidade para usar a carteira de teste.' : 'Verify your identity to use the test wallet.',
    cancelLabel: pt ? 'Cancelar' : 'Cancel',
    biometricsSecurityLevel: 'strong',
    requireConfirmation: true,
    disableDeviceFallback: false
  })
  if (result.success) {
    // iOS may finish the biometric callback just before the app becomes active.
    // The session still checks its epoch and foreground state after this wait.
    if (AppState.currentState === 'inactive') {
      await new Promise<void>(resolve => {
        const finish = () => {
          clearTimeout(timeout)
          subscription.remove()
          resolve()
        }
        const subscription = AppState.addEventListener('change', finish)
        const timeout = setTimeout(finish, 1500)
      })
    }
    return null
  }
  if (['not_available', 'not_enrolled', 'passcode_not_set'].includes(result.error)) return 'unavailable'
  if (['user_cancel', 'app_cancel', 'system_cancel'].includes(result.error)) return 'cancelled'
  return 'failed'
}

const loading: WalletSnapshot = { status: 'loading', error: null }

function Account ({ userId, language, children }: Props) {
  const { state } = useWdkApp()
  const { createWallet, unlock, lock } = useWalletManager()
  const promptLanguage = useRef(language)
  useLayoutEffect(() => { promptLanguage.current = language }, [language])
  const session = useRef<ReturnType<typeof startSession> | null>(null)
  const [snapshot, setSnapshot] = useState<WalletSnapshot>(loading)
  const [id, setId] = useState<string>()

  useLayoutEffect(() => {
    const storage = createSecureStorage()
    let active = true
    let prompting = false
    let key: string | undefined
    function identity () {
      if (!key || !active) throw new Error('Missing account')
      return key
    }
    const instance = startSession({
      lock,
      foreground: () => AppState.currentState === 'active',
      async exists () {
        if (!key) {
          key = await localId(userId, value => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value))
          if (active) setId(key)
        }
        return storage.hasWallet(identity())
      },
      async authenticate () {
        prompting = true
        try { return await deviceCheck(promptLanguage.current) }
        finally { prompting = false }
      },
      create: () => createWallet(identity()),
      unlock: () => unlock(identity())
    }, setSnapshot)
    session.current = instance
    const subscription = AppState.addEventListener('change', next => {
      // An iOS Face ID prompt can briefly make the app inactive. A real
      // background transition always invalidates the pending authorisation.
      if (next === 'inactive' && prompting) return
      if (next === 'active') instance.resume()
      else void instance.lock()
    })
    return () => {
      active = false
      subscription.remove()
      session.current = null
      void instance.close()
    }
  }, [userId, lock, createWallet, unlock])

  const exposed: LocalWallet = {
    ...snapshot,
    open: async () => { await session.current?.open() },
    lock: () => { void session.current?.lock() }
  }
  if (state.status === 'INITIALIZING' || state.status === 'REINITIALIZING') {
    exposed.status = 'loading'
  } else if (snapshot.status === 'ready' && (state.status !== 'READY' || state.walletId !== id)) {
    exposed.status = 'error'
    exposed.error = 'failed'
    exposed.open = async () => { await session.current?.lock() }
  } else if (state.status === 'ERROR' && snapshot.status !== 'authenticating') {
    exposed.status = 'error'
    exposed.error = 'failed'
  }

  return <WalletContext.Provider value={exposed}>{children}</WalletContext.Provider>
}

export function WalletProvider (props: Props) {
  return (
    <WdkAppProvider bundle={worklet} wdkConfigs={profile}>
      <Account key={props.userId} {...props} />
    </WdkAppProvider>
  )
}
