// Opt-in read-only check. No wallet, address lookup, key, signature or broadcast.
import { verifyChain } from './testnets.js'
for (const [index, label] of [
  'Bitcoin Signet',
  'Ethereum Sepolia · Aave test USDT',
].entries()) {
  try {
    await verifyChain(index)
    console.log(label + ' verified')
  } catch {
    console.error(label + ' unavailable or unexpected network identity')
    process.exitCode = 1
  }
}
