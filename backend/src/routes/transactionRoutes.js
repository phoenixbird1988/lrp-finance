const router = require('express').Router();
const txController = require('../controllers/transactionController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const {
  validateBody,
  createTransactionSchema,
  updateTransactionSchema,
  reverseTransactionSchema,
} = require('../validators/schemas');

router.use(authenticate);

router.get('/', txController.listTransactions);
router.post(
  '/',
  upload.single('attachment'),
  validateBody(createTransactionSchema),
  txController.createTransaction
);
router.get('/:id', txController.getTransaction);
router.put('/:id', validateBody(updateTransactionSchema), txController.updateTransaction);
router.post('/:id/approve', authorizePermission('canApproveTransactions'), txController.approveTransaction);
router.post(
  '/:id/reverse',
  authorizePermission('canReverseTransactions'),
  validateBody(reverseTransactionSchema),
  txController.reverseTransaction
);
router.get('/:id/audit', txController.getTransactionAudit);

module.exports = router;
