const fraudService = require('../../services/fraud/fraud.service');
const walletService = require('../wallet/wallet.service');

const getLimits = async (req, res) => {
  const wallet = await walletService.getWalletByUserId(req.user.id);
  const data = await fraudService.getLimits(wallet.id);
  res.json({ success: true, data });
};

const listAlerts = async (req, res) => {
  const data = await fraudService.listAlerts(req.user.id, req.validated.query);
  res.json({ success: true, data });
};

module.exports = { getLimits, listAlerts };
