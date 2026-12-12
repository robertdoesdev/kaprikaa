// Payment configuration. Edit this file to change what is offered.
// Nothing here moves money: payments are simulated until a gateway adapter is connected.
export const PAYMENTS = {
  // 'simulated' until a real provider adapter replaces core/payment-gateway.js.
  mode: 'simulated',
  maxSavedCards: 5,
  crypto: {
    // Keep false until a provider adapter implements createCryptoCharge in payment-gateway.js.
    live: false,
    assets: [
      { symbol: 'USDT', name: 'Tether', networks: ['TRC20', 'BEP20'] },
      { symbol: 'USDC', name: 'USD Coin', networks: ['Polygon', 'Ethereum'] },
      { symbol: 'BTC', name: 'Bitcoin', networks: ['Bitcoin'] },
      { symbol: 'ETH', name: 'Ethereum', networks: ['Ethereum'] }
    ],
    // Planned integrations only. None is connected.
    providers: [
      { name: 'Yellow Card', kind: 'Exchange' },
      { name: 'Busha', kind: 'Exchange' },
      { name: 'Luno', kind: 'Exchange' },
      { name: 'Binance Pay', kind: 'Payment provider' },
      { name: 'Coinbase Commerce', kind: 'Payment provider' }
    ],
    steps: [
      'Choose a currency and network.',
      'The payment provider gives you a one time address and the exact amount.',
      'Send the payment from your exchange or wallet on the same network.',
      'Kap Bucks are credited only after the provider confirms the payment.'
    ]
  }
};
