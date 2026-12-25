const router = require('express').Router();
const dayClosingController = require('../controllers/dayClosingController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const { validateBody, dayClosingSubmitSchema, dayClosingReopenSchema } = require('../validators/schemas');

router.use(authenticate);

router.get('/', dayClosingController.listDayClosings);
router.get('/preview', dayClosingController.previewDayClosing);
router.post('/', authorizePermission('canCloseDay'), validateBody(dayClosingSubmitSchema), dayClosingController.submitDayClosing);
router.post('/:id/approve', authorizePermission('canApproveTransactions'), dayClosingController.approveDayClosing);
router.post('/:id/reopen', authorizePermission('canReopenDay'), validateBody(dayClosingReopenSchema), dayClosingController.reopenDayClosing);

module.exports = router;
