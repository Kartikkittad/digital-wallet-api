const walletService = require('./wallet.service');

const getWallet = async (req, res) => {
  const wallet = await walletService.getWallet(req.user.id);
  res.json({ success: true, data: { wallet } });
};

const getBalance = async (req, res) => {
  const balance = await walletService.getBalance(req.user.id);
  res.json({ success: true, data: balance });
};

module.exports = { getWallet, getBalance };
