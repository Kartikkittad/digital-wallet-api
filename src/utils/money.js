// Prisma returns DECIMAL columns as Decimal objects. Send them as fixed 2-dp strings
// so no precision is lost to floating-point in JSON.
const formatAmount = (decimal) => decimal.toFixed(2);

module.exports = { formatAmount };
