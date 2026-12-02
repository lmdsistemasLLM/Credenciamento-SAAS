const bcrypt = require('bcryptjs');

const SALT_ROUNDS = Number(process.env.PASSWORD_SALT_ROUNDS || 10);

const hashPassword = async (plainTextPassword) => {
  return bcrypt.hash(plainTextPassword, SALT_ROUNDS);
};

const comparePassword = async (plainTextPassword, passwordHash) => {
  return bcrypt.compare(plainTextPassword, passwordHash);
};

module.exports = {
  hashPassword,
  comparePassword
};
