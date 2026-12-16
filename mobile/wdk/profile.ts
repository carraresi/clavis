// Omission of the client would select the Bitcoin module's public Electrum
// default. This offline client has no server. Only getAddress is allowlisted.
export const profile = {
  networks: {
    bitcoin: {
      blockchain: 'bitcoin',
      config: {
        network: 'regtest', bip: 84,
        client: { type: 'blockbook-http', clientConfig: { url: 'about:blank' } }
      }
    }
  }
}

// WDK normalises wallet identifiers to lowercase. Hash the exact case-sensitive
// Clerk subject before it crosses that boundary. Never derive keys from it.
export async function localId (subject: string, digest: (text: string) => Promise<string>) {
  if (!subject.trim()) throw new Error('Missing account')
  return 'clavis-regtest-v1-' + await digest(subject)
}
