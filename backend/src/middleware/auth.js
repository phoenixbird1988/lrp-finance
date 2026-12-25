const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const { User, Branch } = require('../models');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../utils/helpers');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  let token = '';

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret);
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    throw new AppError(
      isExpired ? 'Access token expired' : 'Invalid authentication token',
      401,
      isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'
    );
  }

  const user = await User.findById(payload.sub).select('-passwordHash -refreshTokens');
  if (!user) {
    throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('User account is deactivated. Contact administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  req.user = user;
  req.authViaCookie = !authHeader.startsWith('Bearer ') && Boolean(req.cookies && req.cookies.accessToken);
  next();
});

function authorizeRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

function authorizePermission(permissionKey) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (req.user.role === 'ADMIN') return next();
    if (!req.user.permissions || !req.user.permissions[permissionKey]) {
      return next(new AppError(`Missing required permission: ${permissionKey}`, 403, 'FORBIDDEN'));
    }
    return next();
  };
}

function hasBranchAccess(user, branchId) {
  if (!user || !branchId) return false;
  if (user.role === 'ADMIN') return true;
  const target = String(branchId);
  return (user.assignedBranches || []).some((b) => String(b._id || b) === target);
}

/**
 * Returns the authorized array of Branch ObjectIds for querying.
 * - If requestedBranchId is supplied, verifies access (403 if forbidden) and returns [ObjectId].
 * - If omitted or 'ALL':
 *    - ADMIN: returns all branch ObjectIds (optionally active only? returns all so historical reports stay accurate).
 *    - BRANCH_MANAGER / STAFF: returns only their assigned branch ObjectIds.
 */
async function resolveAuthorizedBranchIds(user, requestedBranchId, options = {}) {
  const { allowMultiple = true, requireActive = false } = options;

  if (requestedBranchId && requestedBranchId !== 'ALL') {
    if (!mongoose.Types.ObjectId.isValid(requestedBranchId)) {
      throw new AppError('Invalid branch ID', 400, 'INVALID_BRANCH_ID');
    }
    if (!hasBranchAccess(user, requestedBranchId)) {
      throw new AppError('Access denied to the requested branch', 403, 'BRANCH_ACCESS_DENIED');
    }
    const branch = await Branch.findById(requestedBranchId);
    if (!branch) {
      throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');
    }
    if (requireActive && branch.status !== 'ACTIVE') {
      throw new AppError('Selected branch is inactive', 400, 'BRANCH_INACTIVE');
    }
    return {
      branchIds: [branch._id],
      branches: [branch],
      isConsolidated: false,
    };
  }

  if (!allowMultiple) {
    throw new AppError('A specific branch must be selected for this operation', 400, 'BRANCH_REQUIRED');
  }

  const filter = {};
  if (user.role !== 'ADMIN') {
    const assigned = (user.assignedBranches || []).map((id) => (id._id ? id._id : id));
    if (assigned.length === 0) {
      return { branchIds: [], branches: [], isConsolidated: true };
    }
    filter._id = { $in: assigned };
  }
  if (requireActive) {
    filter.status = 'ACTIVE';
  }

  const branches = await Branch.find(filter).sort({ branchCode: 1 });
  return {
    branchIds: branches.map((b) => b._id),
    branches,
    isConsolidated: branches.length !== 1 || user.role === 'ADMIN',
  };
}

function assertBranchAccess(user, branchId) {
  if (!hasBranchAccess(user, branchId)) {
    throw new AppError('Access denied to this branch', 403, 'BRANCH_ACCESS_DENIED');
  }
}

module.exports = {
  authenticate,
  authorizeRoles,
  authorizePermission,
  hasBranchAccess,
  resolveAuthorizedBranchIds,
  assertBranchAccess,
};
