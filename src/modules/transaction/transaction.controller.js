const transactionService = require('./transaction.service');

const deposit = async (req, res) => {
  const data = await transactionService.deposit({ userId: req.user.id, ...req.body });
  res.status(201).json({ success: true, message: 'Funds added successfully', data });
};

const withdraw = async (req, res) => {
  const data = await transactionService.withdraw({ userId: req.user.id, ...req.body });
  res.status(201).json({ success: true, message: 'Withdrawal successful', data });
};

const transfer = async (req, res) => {
  const data = await transactionService.transfer({ userId: req.user.id, ...req.body });
  res.status(201).json({ success: true, message: 'Transfer successful', data });
};

module.exports = { deposit, withdraw, transfer };
