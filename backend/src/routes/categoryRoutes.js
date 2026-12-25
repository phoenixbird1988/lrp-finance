const router = require('express').Router();
const categoryController = require('../controllers/categoryController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const {
  validateBody,
  createCategorySchema,
  updateCategorySchema,
  createPaymentModeSchema,
  updatePaymentModeSchema,
} = require('../validators/schemas');

router.use(authenticate);

// Categories
router.get('/categories', categoryController.listCategories);
router.post('/categories', authorizeRoles('ADMIN'), validateBody(createCategorySchema), categoryController.createCategory);
router.put('/categories/:id', authorizeRoles('ADMIN'), validateBody(updateCategorySchema), categoryController.updateCategory);

// Payment Modes
router.get('/payment-modes', categoryController.listPaymentModes);
router.post('/payment-modes', authorizeRoles('ADMIN'), validateBody(createPaymentModeSchema), categoryController.createPaymentMode);
router.put('/payment-modes/:id', authorizeRoles('ADMIN'), validateBody(updatePaymentModeSchema), categoryController.updatePaymentMode);

module.exports = router;
