// Expose only offline address derivation on the WDK account surface.
// Keep the network name identical to the runtime profile and the allowlist.
module.exports = {
  transport: 'hrpc',
  networks: { bitcoin: { package: '@tetherto/wdk-wallet-btc' } },
  allowedMethods: { bitcoin: { methods: ['getAddress'] } },
  output: { bundle: './wdk/generated/worklet.bundle.js' },
  options: { convertEsmToCjs: true }
}
