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

const list = async (req, res) => {
  const data = await transactionService.listTransactions(req.user.id, req.validated.query);
  res.json({ success: true, data });
};

const getOne = async (req, res) => {
  const transaction = await transactionService.getTransaction(req.user.id, req.validated.params.id);
  res.json({ success: true, data: { transaction } });
};

module.exports = { deposit, withdraw, transfer, list, getOne };
