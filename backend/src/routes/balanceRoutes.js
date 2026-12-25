const router = require('express').Router();
const balanceController = require('../controllers/balanceController');
const { authenticate, authorizeRoles, authorizePermission } = require('../middleware/auth');
const { validateBody, balanceAdjustmentSchema } = require('../validators/schemas');

router.use(authenticate);

router.get('/', balanceController.getBalances);
router.post(
  '/adjustments',
  authorizePermission('canAdjustBalances'),
  validateBody(balanceAdjustmentSchema),
  balanceController.createBalanceAdjustment
);
router.post('/adjustments/:id/approve', authorizeRoles('ADMIN'), balanceController.approveBalanceAdjustment);

module.exports = router;
