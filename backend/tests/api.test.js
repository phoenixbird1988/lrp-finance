process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_jest_suite_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_jest_suite_67890';

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedReferenceData } = require('../src/utils/seed');
const { User, Branch, TransactionCategory, Transaction, AuditLog } = require('../src/models');

let mongod;
let adminToken;
let adminRefresh;
let managerToken;
let staffToken;
let branchA;
let branchB;
let salesCat;
let rentCat;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  await seedReferenceData();

  const adminHash = await User.hashPassword('Admin@123');
  const managerHash = await User.hashPassword('Manager@123');
  const staffHash = await User.hashPassword('Staff@123');

  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin@test.in',
    passwordHash: adminHash,
    role: 'ADMIN',
    permissions: User.defaultPermissionsForRole('ADMIN'),
    status: 'ACTIVE',
  });

  // Login admin
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@test.in', password: 'Admin@123' });
  expect(adminLogin.status).toBe(200);
  adminToken = adminLogin.body.data.accessToken;
  adminRefresh = adminLogin.body.data.refreshToken;

  // Create two branches via API so initial OpeningBalance records are created
  const brARes = await request(app)
    .post('/api/branches')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      branchName: 'Branch Alpha',
      branchCode: 'ALP01',
      openingDate: '2026-04-01',
      openingCash: 10000,
      openingBank: 20000,
      openingUpi: 5000,
    });
  expect(brARes.status).toBe(201);
  branchA = brARes.body.data;

  const brBRes = await request(app)
    .post('/api/branches')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      branchName: 'Branch Beta',
      branchCode: 'BET02',
      openingDate: '2026-04-01',
      openingCash: 5000,
      openingBank: 5000,
      openingUpi: 0,
    });
  expect(brBRes.status).toBe(201);
  branchB = brBRes.body.data;

  // Manager assigned ONLY to Branch Alpha
  await User.create({
    name: 'Manager Alpha',
    email: 'manager@test.in',
    passwordHash: managerHash,
    role: 'BRANCH_MANAGER',
    assignedBranches: [branchA._id],
    permissions: User.defaultPermissionsForRole('BRANCH_MANAGER'),
    status: 'ACTIVE',
    createdBy: admin._id,
  });

  // Staff assigned ONLY to Branch Alpha
  await User.create({
    name: 'Staff Alpha',
    email: 'staff@test.in',
    passwordHash: staffHash,
    role: 'STAFF',
    assignedBranches: [branchA._id],
    permissions: User.defaultPermissionsForRole('STAFF'),
    status: 'ACTIVE',
    createdBy: admin._id,
  });

  const mgrLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'manager@test.in', password: 'Manager@123' });
  managerToken = mgrLogin.body.data.accessToken;

  const stfLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'staff@test.in', password: 'Staff@123' });
  staffToken = stfLogin.body.data.accessToken;

  salesCat = await TransactionCategory.findOne({ code: 'SALES' });
  rentCat = await TransactionCategory.findOne({ code: 'RENT' });
});

afterAll(async () => {
  await disconnectDB();
  if (mongod) await mongod.stop();
});

describe('1. Authentication & Authorization', () => {
  test('rejects invalid credentials and unauthenticated requests', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.in', password: 'WrongPassword' });
    expect(bad.status).toBe(401);

    const noAuth = await request(app).get('/api/auth/me');
    expect(noAuth.status).toBe(401);
  });

  test('returns current profile and rotates refresh token', async () => {
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('admin@test.in');

    const refreshed = await request(app)
      .post('/api/auth/refresh-token')
      .send({ refreshToken: adminRefresh });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
    adminToken = refreshed.body.data.accessToken;
    adminRefresh = refreshed.body.data.refreshToken;
  });

  test('enforces role and branch-level access restrictions', async () => {
    // Staff cannot create branches
    const createBr = await request(app)
      .post('/api/branches')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ branchName: 'Hack', branchCode: 'HCK', openingDate: '2026-04-01' });
    expect(createBr.status).toBe(403);

    // Manager assigned to Branch Alpha CANNOT access Branch Beta
    const crossBranch = await request(app)
      .get(`/api/branches/${branchB._id}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(crossBranch.status).toBe(403);

    // Staff cannot list users
    const users = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(users.status).toBe(403);
  });
});

describe('2. Transactions, Balances, Idempotency & Reversal', () => {
  let creditTx;

  test('posts Credit and Debit transactions and rejects zero/negative amounts', async () => {
    const zero = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-10',
        transactionType: 'CREDIT',
        categoryId: salesCat._id,
        description: 'Zero test',
        amount: 0,
        paymentMode: 'Cash',
      });
    expect(zero.status).toBe(400);

    const creditRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('x-idempotency-key', 'unique-key-credit-001')
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-10',
        transactionType: 'CREDIT',
        categoryId: salesCat._id,
        description: 'Morning Cash Sales',
        amount: '1500.75',
        paymentMode: 'Cash',
      });
    expect(creditRes.status).toBe(201);
    creditTx = creditRes.body.data;
    expect(creditTx.amountPaise).toBe(150075);
    expect(creditTx.transactionNumber).toMatch(/^TXN-ALP01-20260510-/);

    // Duplicate submission prevented via idempotency key
    const dupRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('x-idempotency-key', 'unique-key-credit-001')
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-10',
        transactionType: 'CREDIT',
        categoryId: salesCat._id,
        description: 'Morning Cash Sales',
        amount: '1500.75',
        paymentMode: 'Cash',
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicatePrevented).toBe(true);
    expect(dupRes.body.data._id).toBe(creditTx._id);

    const debitRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-10',
        transactionType: 'DEBIT',
        categoryId: rentCat._id,
        description: 'Branch Rent',
        amount: '2500.25',
        paymentMode: 'Bank Transfer',
      });
    expect(debitRes.status).toBe(201);
    expect(debitRes.body.data.balanceBucket).toBe('BANK');
  });

  test('verifies exact opening, closing & mode-wise balances', async () => {
    const daily = await request(app)
      .get('/api/reports/daily')
      .query({ branchId: branchA._id, date: '2026-05-10' })
      .set('Authorization', `Bearer ${managerToken}`);

    expect(daily.status).toBe(200);
    const s = daily.body.data.summary;
    // Initial opening: Cash 10000 + Bank 20000 + UPI 5000 = 35000
    expect(s.openingBalance).toBe(35000);
    expect(s.totalCredit).toBe(1500.75);
    expect(s.totalDebit).toBe(2500.25);
    expect(s.closingBalance).toBe(34000.5);
    expect(s.modeBalancesRupees.cash.closing).toBe(11500.75);
    expect(s.modeBalancesRupees.bank.closing).toBe(17499.75);
    expect(s.modeBalancesRupees.upi.closing).toBe(5000);
  });

  test('reverses posted transaction without deletion & excludes from totals', async () => {
    // Staff cannot reverse
    const denied = await request(app)
      .post(`/api/transactions/${creditTx._id}/reverse`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(denied.status).toBe(403);

    // Manager reverses
    const rev = await request(app)
      .post(`/api/transactions/${creditTx._id}/reverse`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reason: 'Entered twice by mistake' });
    expect(rev.status).toBe(200);
    expect(rev.body.data.original.status).toBe('REVERSED');
    expect(rev.body.data.reversalEntry.isReversal).toBe(true);

    // Original still exists in DB (never permanently deleted)
    const stillExists = await Transaction.findById(creditTx._id);
    expect(stillExists).not.toBeNull();
    expect(stillExists.status).toBe('REVERSED');

    // Double reversal blocked
    const doubleRev = await request(app)
      .post(`/api/transactions/${creditTx._id}/reverse`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reason: 'Try again' });
    expect(doubleRev.status).toBe(409);

    // Totals exclude reversed tx
    const daily = await request(app)
      .get('/api/reports/daily')
      .query({ branchId: branchA._id, date: '2026-05-10' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(daily.body.data.summary.totalCredit).toBe(0);
    expect(daily.body.data.summary.totalDebit).toBe(2500.25);
    expect(daily.body.data.summary.closingBalance).toBe(32499.75);

    const audits = await AuditLog.find({ entityType: 'TRANSACTION', entityId: new mongoose.Types.ObjectId(creditTx._id) });
    expect(audits.some((a) => a.action === 'TRANSACTION_REVERSED')).toBe(true);
  });
});

describe('3. Concurrent Transactions & Reconciliation', () => {
  test('generates unique numbers & reconciles across concurrent posts', async () => {
    const requests = Array.from({ length: 10 }, (_, idx) =>
      request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          branchId: branchA._id,
          transactionDate: '2026-05-11',
          transactionType: idx % 2 === 0 ? 'CREDIT' : 'DEBIT',
          categoryId: idx % 2 === 0 ? salesCat._id : rentCat._id,
          description: `Concurrent entry #${idx + 1}`,
          amount: idx % 2 === 0 ? 100 : 40,
          paymentMode: 'UPI',
        })
    );

    const results = await Promise.all(requests);
    results.forEach((r) => expect(r.status).toBe(201));

    const numbers = new Set(results.map((r) => r.body.data.transactionNumber));
    expect(numbers.size).toBe(10);

    // Reconcile daily -> monthly -> yearly (FY 2026-27)
    const daily10 = await request(app)
      .get('/api/reports/daily')
      .query({ branchId: branchA._id, date: '2026-05-10' })
      .set('Authorization', `Bearer ${managerToken}`);
    const daily11 = await request(app)
      .get('/api/reports/daily')
      .query({ branchId: branchA._id, date: '2026-05-11' })
      .set('Authorization', `Bearer ${managerToken}`);

    // Next-day opening MUST equal previous-day closing
    expect(daily11.body.data.summary.openingBalance).toBe(daily10.body.data.summary.closingBalance);
    expect(daily11.body.data.summary.totalCredit).toBe(500);
    expect(daily11.body.data.summary.totalDebit).toBe(200);
    expect(daily11.body.data.summary.closingBalance).toBe(32799.75);

    const monthly = await request(app)
      .get('/api/reports/monthly')
      .query({ branchId: branchA._id, month: 5, year: 2026 })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(monthly.status).toBe(200);
    expect(monthly.body.data.summary.closingBalance).toBe(32799.75);

    const yearly = await request(app)
      .get('/api/reports/yearly')
      .query({ branchId: branchA._id, financialYear: '2026-27' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(yearly.status).toBe(200);
    expect(yearly.body.data.monthlyRows).toHaveLength(12);
    expect(yearly.body.data.monthlyRows[0].month).toBe('April');
    expect(yearly.body.data.monthlyRows[11].month).toBe('March');
    expect(yearly.body.data.summary.closingBalance).toBe(32799.75);
  });
});

describe('4. Exports (Excel, PDF, CSV)', () => {
  test('generates valid Excel, PDF, and CSV report downloads', async () => {
    const excelRes = await request(app)
      .get('/api/reports/export/excel')
      .query({ reportType: 'YEARLY', branchId: branchA._id, financialYear: '2026-27' })
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(excelRes.status).toBe(200);
    expect(excelRes.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(excelRes.body.length).toBeGreaterThan(1000);

    const pdfRes = await request(app)
      .get('/api/reports/export/pdf')
      .query({ reportType: 'DAILY', branchId: branchA._id, date: '2026-05-11' })
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 4).toString()).toBe('%PDF');

    const csvRes = await request(app)
      .get('/api/reports/export/csv')
      .query({ reportType: 'MONTHLY', branchId: branchA._id, month: 5, year: 2026 })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Monthly Financial Report');
  });
});

describe('5. Day Closing Workflow & Locking', () => {
  let closingId;

  test('submits day closing, locks closed-day transactions, approves, and reopens', async () => {
    const preview = await request(app)
      .get('/api/day-closing/preview')
      .query({ branchId: branchA._id, date: '2026-05-11' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.expectedCash).toBe(10000);

    const submit = await request(app)
      .post('/api/day-closing')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        branchId: branchA._id,
        closingDate: '2026-05-11',
        physicalCash: 9950,
        notes: 'Rs. 50 petty shortage noted',
      });
    expect(submit.status).toBe(201);
    expect(submit.body.data.cashDifference).toBe(-50);
    closingId = submit.body.data._id;

    // Transactions on locked day must be rejected (HTTP 423)
    const blocked = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-11',
        transactionType: 'CREDIT',
        categoryId: salesCat._id,
        description: 'Late entry attempt',
        amount: 500,
        paymentMode: 'Cash',
      });
    expect(blocked.status).toBe(423);

    // Approve closing
    const approve = await request(app)
      .post(`/api/day-closing/${closingId}/approve`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe('APPROVED');

    // Manager without canReopenDay permission cannot reopen
    const mgrReopen = await request(app)
      .post(`/api/day-closing/${closingId}/reopen`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reason: 'Trying without perm' });
    expect(mgrReopen.status).toBe(403);

    // Admin reopens
    const adminReopen = await request(app)
      .post(`/api/day-closing/${closingId}/reopen`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Audit correction authorized' });
    expect(adminReopen.status).toBe(200);
    expect(adminReopen.body.data.status).toBe('REOPENED');

    // Posting allowed again after reopen
    const backdated = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchA._id,
        transactionDate: '2026-05-11',
        transactionType: 'CREDIT',
        categoryId: salesCat._id,
        description: 'Authorized audit entry',
        amount: 200.25,
        paymentMode: 'Cash',
      });
    expect(backdated.status).toBe(201);
  });
});
