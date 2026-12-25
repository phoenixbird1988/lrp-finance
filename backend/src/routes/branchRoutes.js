const router = require('express').Router();
const branchController = require('../controllers/branchController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { validateBody, createBranchSchema, updateBranchSchema, statusUpdateSchema } = require('../validators/schemas');

router.use(authenticate);

router.get('/', branchController.listBranches);
router.post('/', authorizeRoles('ADMIN'), validateBody(createBranchSchema), branchController.createBranch);
router.get('/:id', branchController.getBranch);
router.put('/:id', authorizeRoles('ADMIN'), validateBody(updateBranchSchema), branchController.updateBranch);
router.patch('/:id/status', authorizeRoles('ADMIN'), validateBody(statusUpdateSchema), branchController.updateBranchStatus);

module.exports = router;
