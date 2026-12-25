const router = require('express').Router();
const userController = require('../controllers/userController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const {
  validateBody,
  createUserSchema,
  updateUserSchema,
  statusUpdateSchema,
  resetPasswordSchema,
} = require('../validators/schemas');

router.use(authenticate);
router.use(authorizeRoles('ADMIN'));

router.get('/', userController.listUsers);
router.post('/', validateBody(createUserSchema), userController.createUser);
router.get('/:id', userController.getUser);
router.put('/:id', validateBody(updateUserSchema), userController.updateUser);
router.patch('/:id/status', validateBody(statusUpdateSchema), userController.updateUserStatus);
router.post('/:id/reset-password', validateBody(resetPasswordSchema), userController.resetPassword);

module.exports = router;
