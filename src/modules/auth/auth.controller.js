const authService = require('./auth.service');
const { jwt: jwtConfig } = require('../../config/env');

const register = async (req, res) => {
  const { user, token } = await authService.register(req.body);
  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: { user, token, tokenType: 'Bearer', expiresIn: jwtConfig.expiresIn },
  });
};

const login = async (req, res) => {
  const { user, token } = await authService.login(req.body);
  res.json({
    success: true,
    message: 'Login successful',
    data: { user, token, tokenType: 'Bearer', expiresIn: jwtConfig.expiresIn },
  });
};

const me = async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
};

module.exports = { register, login, me };
