const { TransactionCategory, PaymentMode } = require('../models');
const { recordAudit } = require('../services/auditService');
const { asyncHandler } = require('../utils/helpers');
const AppError = require('../utils/AppError');

function toCode(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}

const listCategories = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.type && ['CREDIT', 'DEBIT'].includes(req.query.type.toUpperCase())) {
    filter.type = req.query.type.toUpperCase();
  }
  if (req.query.status && ['ACTIVE', 'INACTIVE'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  const categories = await TransactionCategory.find(filter).sort({ type: 1, name: 1 });
  res.json({ success: true, data: categories });
});

const createCategory = asyncHandler(async (req, res) => {
  const data = req.body;
  const code = (data.code || `${data.type}_${toCode(data.name)}`).toUpperCase();

  const category = await TransactionCategory.create({
    name: data.name,
    code,
    type: data.type,
    description: data.description || '',
    status: data.status || 'ACTIVE',
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await recordAudit({
    action: 'CATEGORY_CREATED',
    entityType: 'CATEGORY',
    entityId: category._id,
    afterState: category.toJSON(),
    req,
  });

  res.status(201).json({
    success: true,
    message: 'Category created successfully',
    data: category,
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await TransactionCategory.findById(req.params.id);
  if (!category) throw new AppError('Category not found', 404, 'NOT_FOUND');

  const beforeState = category.toJSON();
  const data = req.body;
  if (data.name !== undefined) category.name = data.name;
  if (data.description !== undefined) category.description = data.description;
  if (data.status !== undefined) category.status = data.status;
  category.updatedBy = req.user._id;
  await category.save();

  await recordAudit({
    action: 'CATEGORY_UPDATED',
    entityType: 'CATEGORY',
    entityId: category._id,
    beforeState,
    afterState: category.toJSON(),
    req,
  });

  res.json({
    success: true,
    message: 'Category updated successfully',
    data: category,
  });
});

const listPaymentModes = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && ['ACTIVE', 'INACTIVE'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  const modes = await PaymentMode.find(filter).sort({ name: 1 });
  res.json({ success: true, data: modes });
});

const createPaymentMode = asyncHandler(async (req, res) => {
  const data = req.body;
  const code = (data.code || toCode(data.name)).toUpperCase();

  const mode = await PaymentMode.create({
    name: data.name,
    code,
    bucket: data.bucket,
    description: data.description || '',
    status: data.status || 'ACTIVE',
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await recordAudit({
    action: 'PAYMENT_MODE_CREATED',
    entityType: 'PAYMENT_MODE',
    entityId: mode._id,
    afterState: mode.toJSON(),
    req,
  });

  res.status(201).json({
    success: true,
    message: 'Payment mode created successfully',
    data: mode,
  });
});

const updatePaymentMode = asyncHandler(async (req, res) => {
  const mode = await PaymentMode.findById(req.params.id);
  if (!mode) throw new AppError('Payment mode not found', 404, 'NOT_FOUND');

  const beforeState = mode.toJSON();
  const data = req.body;
  if (data.name !== undefined) mode.name = data.name;
  if (data.bucket !== undefined) mode.bucket = data.bucket;
  if (data.description !== undefined) mode.description = data.description;
  if (data.status !== undefined) mode.status = data.status;
  mode.updatedBy = req.user._id;
  await mode.save();

  await recordAudit({
    action: 'PAYMENT_MODE_UPDATED',
    entityType: 'PAYMENT_MODE',
    entityId: mode._id,
    beforeState,
    afterState: mode.toJSON(),
    req,
  });

  res.json({
    success: true,
    message: 'Payment mode updated successfully',
    data: mode,
  });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listPaymentModes,
  createPaymentMode,
  updatePaymentMode,
};
