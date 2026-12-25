const router = require('express').Router();
const settingsController = require('../controllers/settingsController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { validateBody, settingsUpdateSchema } = require('../validators/schemas');

router.use(authenticate);

router.get('/settings', settingsController.fetchSettings);
router.put('/settings', authorizeRoles('ADMIN'), validateBody(settingsUpdateSchema), settingsController.updateSettings);
router.get('/audit-logs', authorizeRoles('ADMIN'), settingsController.listAuditLogs);

module.exports = router;
