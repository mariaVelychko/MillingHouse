const prisma = require('../lib/prisma');
const { validateInquiryInput, validateInquiryStatus } = require('./inquiryLogic');

// Збереження запиту: { errors } (400) або { inquiry }
async function createInquiry(body) {
  const { errors, value } = validateInquiryInput(body);
  if (Object.keys(errors).length) return { errors };
  return { inquiry: await prisma.inquiry.create({ data: value }) };
}

const listInquiries = () => prisma.inquiry.findMany({ orderBy: { id: 'desc' } });

async function setInquiryStatus(id, status) {
  if (!validateInquiryStatus(status)) return { errors: { status: 'Невідомий статус.' } };
  try { return { inquiry: await prisma.inquiry.update({ where: { id }, data: { status } }) }; }
  catch (error) { if (error.code === 'P2025') return { notFound: true }; throw error; }
}

module.exports = { createInquiry, listInquiries, setInquiryStatus };
