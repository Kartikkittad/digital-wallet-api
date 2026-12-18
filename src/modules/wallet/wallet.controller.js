const walletService = require('./wallet.service');

const getWallet = async (req, res) => {
  const wallet = await walletService.getWallet(req.user.id);
  res.json({ success: true, data: { wallet } });
};

const getBalance = async (req, res) => {
  const balance = await walletService.getBalance(req.user.id);
  res.json({ success: true, data: balance });
};

const changeCurrency = async (req, res) => {
  const data = await walletService.changeCurrency(req.user.id, req.body.currency);
  res.json({ success: true, message: `Wallet currency changed to ${req.body.currency}`, data });
};

module.exports = { getWallet, getBalance, changeCurrency };
