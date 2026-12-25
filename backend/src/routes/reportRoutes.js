const router = require('express').Router();
const reportController = require('../controllers/reportController');
const { authenticate, authorizePermission } = require('../middleware/auth');

router.use(authenticate);

router.get('/daily', reportController.getDailyReport);
router.get('/monthly', reportController.getMonthlyReport);
router.get('/yearly', reportController.getYearlyReport);
router.get('/custom', reportController.getCustomReport);

router.get('/export/excel', authorizePermission('canExportReports'), reportController.exportExcel);
router.get('/export/pdf', authorizePermission('canExportReports'), reportController.exportPdf);
router.get('/export/csv', authorizePermission('canExportReports'), reportController.exportCsv);

module.exports = router;
