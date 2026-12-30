module.exports = new Proxy(
  {},
  {
    get() {
      throw new Error('Transport unavailable')
    },
  },
)
