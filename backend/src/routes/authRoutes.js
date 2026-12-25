const router = require('express').Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { verifyCsrfForCookieAuth } = require('../middleware/csrf');
const { validateBody, loginSchema } = require('../validators/schemas');

router.get('/csrf-token', authController.getCsrfToken);
router.post('/login', validateBody(loginSchema), authController.login);
router.post('/refresh-token', verifyCsrfForCookieAuth, authController.refreshToken);
router.post('/logout', verifyCsrfForCookieAuth, authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);

module.exports = router;
