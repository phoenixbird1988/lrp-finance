const { connectDB, disconnectDB } = require('../config/db');
const {
  User,
  Branch,
  TransactionCategory,
  PaymentMode,
  OpeningBalance,
  Transaction,
  Settings,
  AuditLog,
} = require('../models');
const { generateTransactionNumber } = require('../services/sequenceService');
const {
  getTodayIST,
  addDays,
  businessDateToUTCStart,
  getFinancialYear,
} = require('../utils/dateUtils');

const CREDIT_CATEGORIES = [
  { name: 'Sales', code: 'SALES', description: 'Daily branch sales revenue' },
  { name: 'Customer Payment', code: 'CUSTOMER_PAYMENT', description: 'Invoice & credit collections from customers' },
  { name: 'Other Income', code: 'OTHER_INCOME', description: 'Miscellaneous branch income' },
  { name: 'Cash Deposit', code: 'CASH_DEPOSIT', description: 'Head office or owner cash deposits' },
  { name: 'Bank Transfer Received', code: 'BANK_TRANSFER_RECEIVED', description: 'Incoming NEFT/RTGS/IMPS transfers' },
];

const DEBIT_CATEGORIES = [
  { name: 'Salary', code: 'SALARY', description: 'Staff salaries and advances' },
  { name: 'Rent', code: 'RENT', description: 'Branch office / shop rent' },
  { name: 'Electricity', code: 'ELECTRICITY', description: 'Power and utility bills' },
  { name: 'Transport', code: 'TRANSPORT', description: 'Fuel, courier, and logistics expenses' },
  { name: 'Office Expenses', code: 'OFFICE_EXPENSES', description: 'Stationery, pantry, and daily upkeep' },
  { name: 'Purchase', code: 'PURCHASE', description: 'Inventory and raw material purchases' },
  { name: 'Maintenance', code: 'MAINTENANCE', description: 'Repairs and equipment servicing' },
  { name: 'Cash Withdrawal', code: 'CASH_WITHDRAWAL', description: 'Cash withdrawn for HO or banking' },
  { name: 'Other Expenses', code: 'OTHER_EXPENSES', description: 'Miscellaneous operational expenses' },
];

const PAYMENT_MODES = [
  { name: 'Cash', code: 'CASH', bucket: 'CASH', description: 'Physical cash transactions' },
  { name: 'UPI', code: 'UPI', bucket: 'UPI', description: 'GPay / PhonePe / Paytm / BHIM UPI' },
  { name: 'Bank Transfer', code: 'BANK_TRANSFER', bucket: 'BANK', description: 'NEFT / RTGS / IMPS bank transfer' },
  { name: 'Cheque', code: 'CHEQUE', bucket: 'BANK', description: 'Bank cheque payments and receipts' },
  { name: 'Other', code: 'OTHER', bucket: 'BANK', description: 'Other banking/electronic modes' },
];

async function seedReferenceData() {
  let settings = await Settings.findOne({ singletonKey: 'GLOBAL' });
  if (!settings) {
    settings = await Settings.create({ singletonKey: 'GLOBAL' });
  }

  for (const c of CREDIT_CATEGORIES) {
    await TransactionCategory.updateOne(
      { code: c.code },
      { $setOnInsert: { ...c, type: 'CREDIT', isSystem: true, status: 'ACTIVE' } },
      { upsert: true }
    );
  }
  for (const c of DEBIT_CATEGORIES) {
    await TransactionCategory.updateOne(
      { code: c.code },
      { $setOnInsert: { ...c, type: 'DEBIT', isSystem: true, status: 'ACTIVE' } },
      { upsert: true }
    );
  }
  for (const m of PAYMENT_MODES) {
    await PaymentMode.updateOne(
      { code: m.code },
      { $setOnInsert: { ...m, isSystem: true, status: 'ACTIVE' } },
      { upsert: true }
    );
  }
}

async function seedSampleData() {
  await seedReferenceData();

  const existingAdmin = await User.findOne({ email: 'admin@apexbranches.in' });
  if (existingAdmin) {
    console.log('[SEED] Database already seeded. Skipping duplicate sample creation.');
    return;
  }

  const adminHash = await User.hashPassword('Admin@123');
  const managerHash = await User.hashPassword('Manager@123');
  const staffHash = await User.hashPassword('Staff@123');

  const admin = await User.create({
    name: 'Prabakaran Admin',
    email: 'admin@apexbranches.in',
    mobileNumber: '+91-9840000001',
    passwordHash: adminHash,
    role: 'ADMIN',
    permissions: User.defaultPermissionsForRole('ADMIN'),
    status: 'ACTIVE',
  });

  const today = getTodayIST();
  const openingDate = addDays(today, -120);

  const branches = await Branch.create([
    {
      branchName: 'Chennai Main Branch',
      branchCode: 'CHN01',
      address: '42 Anna Salai, T. Nagar, Chennai - 600017',
      contactNumber: '+91-44-2815-1001',
      openingDate,
      initialOpeningBalancePaise: 50000000, // ₹5,00,000.00
      openingBalancesByMode: { cashPaise: 15000000, bankPaise: 25000000, upiPaise: 10000000 },
      status: 'ACTIVE',
      createdBy: admin._id,
    },
    {
      branchName: 'Coimbatore City Branch',
      branchCode: 'CBE02',
      address: '118 Avinashi Road, Peelamedu, Coimbatore - 641004',
      contactNumber: '+91-422-257-2002',
      openingDate,
      initialOpeningBalancePaise: 30000000, // ₹3,00,000.00
      openingBalancesByMode: { cashPaise: 10000000, bankPaise: 15000000, upiPaise: 5000000 },
      status: 'ACTIVE',
      createdBy: admin._id,
    },
    {
      branchName: 'Madurai South Branch',
      branchCode: 'MDU03',
      address: '75 West Masi Street, Madurai - 625001',
      contactNumber: '+91-452-234-3003',
      openingDate,
      initialOpeningBalancePaise: 20000000, // ₹2,00,000.00
      openingBalancesByMode: { cashPaise: 8000000, bankPaise: 9000000, upiPaise: 3000000 },
      status: 'ACTIVE',
      createdBy: admin._id,
    },
  ]);

  for (const branch of branches) {
    await OpeningBalance.create({
      branchId: branch._id,
      effectiveDate: branch.openingDate,
      entryType: 'INITIAL',
      cashPaise: branch.openingBalancesByMode.cashPaise,
      bankPaise: branch.openingBalancesByMode.bankPaise,
      upiPaise: branch.openingBalancesByMode.upiPaise,
      totalPaise: branch.initialOpeningBalancePaise,
      reason: `Initial opening balance for ${branch.branchCode}`,
      status: 'APPROVED',
      createdBy: admin._id,
      approvedBy: admin._id,
      approvedAt: new Date(),
    });
  }

  const managerCHN = await User.create({
    name: 'Karthik Sundaram',
    email: 'manager.chn@apexbranches.in',
    mobileNumber: '+91-9840000002',
    passwordHash: managerHash,
    role: 'BRANCH_MANAGER',
    assignedBranches: [branches[0]._id, branches[1]._id],
    permissions: User.defaultPermissionsForRole('BRANCH_MANAGER'),
    status: 'ACTIVE',
    createdBy: admin._id,
  });

  const staffCHN = await User.create({
    name: 'Divya Krishnan',
    email: 'staff.chn@apexbranches.in',
    mobileNumber: '+91-9840000003',
    passwordHash: staffHash,
    role: 'STAFF',
    assignedBranches: [branches[0]._id],
    permissions: { ...User.defaultPermissionsForRole('STAFF'), canExportReports: true },
    status: 'ACTIVE',
    createdBy: admin._id,
  });

  branches[0].branchManager = managerCHN._id;
  await branches[0].save();

  const categories = await TransactionCategory.find();
  const catByCode = {};
  categories.forEach((c) => {
    catByCode[c.code] = c;
  });

  const modes = await PaymentMode.find();
  const modeByCode = {};
  modes.forEach((m) => {
    modeByCode[m.code] = m;
  });

  const sampleEntries = [
    // Historical & monthly entries across branches
    { bIdx: 0, dayOffset: -45, type: 'CREDIT', cat: 'SALES', mode: 'CASH', amt: 4520000, desc: 'Retail counter sales batch' },
    { bIdx: 0, dayOffset: -40, type: 'DEBIT', cat: 'RENT', mode: 'BANK_TRANSFER', amt: 3500000, desc: 'Monthly showroom rent' },
    { bIdx: 1, dayOffset: -38, type: 'CREDIT', cat: 'CUSTOMER_PAYMENT', mode: 'UPI', amt: 2875000, desc: 'Wholesale client settlement' },
    { bIdx: 2, dayOffset: -35, type: 'DEBIT', cat: 'ELECTRICITY', mode: 'BANK_TRANSFER', amt: 845000, desc: 'TANGEDCO electricity bill' },
    { bIdx: 0, dayOffset: -30, type: 'DEBIT', cat: 'SALARY', mode: 'BANK_TRANSFER', amt: 9500000, desc: 'Monthly staff payroll' },
    { bIdx: 1, dayOffset: -25, type: 'CREDIT', cat: 'SALES', mode: 'UPI', amt: 3940000, desc: 'Peak weekend UPI sales' },
    { bIdx: 2, dayOffset: -20, type: 'CREDIT', cat: 'SALES', mode: 'CASH', amt: 2180000, desc: 'Daily cash counter sales' },
    { bIdx: 0, dayOffset: -12, type: 'CREDIT', cat: 'BANK_TRANSFER_RECEIVED', mode: 'BANK_TRANSFER', amt: 7500000, desc: 'Corporate order NEFT payment' },
    { bIdx: 0, dayOffset: -10, type: 'DEBIT', cat: 'PURCHASE', mode: 'CHEQUE', amt: 4120000, desc: 'Stock replenishment supplier invoice' },
    { bIdx: 1, dayOffset: -8, type: 'DEBIT', cat: 'TRANSPORT', mode: 'CASH', amt: 420000, desc: 'Inter-city delivery freight' },
    { bIdx: 2, dayOffset: -6, type: 'CREDIT', cat: 'CUSTOMER_PAYMENT', mode: 'UPI', amt: 1650000, desc: 'Credit account receipt' },
    { bIdx: 0, dayOffset: -5, type: 'CREDIT', cat: 'SALES', mode: 'UPI', amt: 3260000, desc: 'Showroom digital sales' },
    { bIdx: 1, dayOffset: -4, type: 'DEBIT', cat: 'MAINTENANCE', mode: 'CASH', amt: 315000, desc: 'AC servicing and repairs' },
    { bIdx: 0, dayOffset: -3, type: 'DEBIT', cat: 'OFFICE_EXPENSES', mode: 'CASH', amt: 195000, desc: 'Stationery and printer toner' },
    { bIdx: 2, dayOffset: -2, type: 'CREDIT', cat: 'OTHER_INCOME', mode: 'CASH', amt: 550000, desc: 'Packaging scrap sale' },
    { bIdx: 0, dayOffset: -1, type: 'CREDIT', cat: 'SALES', mode: 'CASH', amt: 2890000, desc: 'Yesterday cash sales' },
    { bIdx: 1, dayOffset: -1, type: 'CREDIT', cat: 'SALES', mode: 'BANK_TRANSFER', amt: 4100000, desc: 'Distributor invoice payment' },
    // Today's entries
    { bIdx: 0, dayOffset: 0, type: 'CREDIT', cat: 'SALES', mode: 'CASH', amt: 1850000, desc: 'Morning counter cash sales' },
    { bIdx: 0, dayOffset: 0, type: 'CREDIT', cat: 'CUSTOMER_PAYMENT', mode: 'UPI', amt: 1240000, desc: 'UPI invoice #INV-4091 receipt' },
    { bIdx: 0, dayOffset: 0, type: 'DEBIT', cat: 'TRANSPORT', mode: 'CASH', amt: 215000, desc: 'Local courier dispatch charges' },
    { bIdx: 1, dayOffset: 0, type: 'CREDIT', cat: 'SALES', mode: 'UPI', amt: 2210000, desc: 'Today retail UPI sales' },
    { bIdx: 1, dayOffset: 0, type: 'DEBIT', cat: 'OFFICE_EXPENSES', mode: 'CASH', amt: 125000, desc: 'Tea, water & housekeeping' },
    { bIdx: 2, dayOffset: 0, type: 'CREDIT', cat: 'CASH_DEPOSIT', mode: 'CASH', amt: 1500000, desc: 'Regional cash float deposit' },
  ];

  for (const e of sampleEntries) {
    const branch = branches[e.bIdx];
    const bd = addDays(today, e.dayOffset);
    const cat = catByCode[e.cat];
    const mode = modeByCode[e.mode];
    const txNo = await generateTransactionNumber('TXN', branch.branchCode, bd);

    await Transaction.create({
      transactionNumber: txNo,
      branchId: branch._id,
      businessDate: bd,
      transactionDate: businessDateToUTCStart(bd),
      financialYear: getFinancialYear(bd),
      transactionType: e.type,
      categoryId: cat._id,
      categoryName: cat.name,
      description: e.desc,
      amountPaise: e.amt,
      paymentMode: mode.name,
      paymentModeId: mode._id,
      balanceBucket: mode.bucket,
      referenceNumber: e.mode !== 'CASH' ? `REF-${bd.replace(/-/g, '')}-${e.bIdx + 1}` : '',
      remarks: 'Seeded sample transaction',
      status: 'POSTED',
      createdBy: e.bIdx === 0 ? staffCHN._id : managerCHN._id,
      approvedBy: admin._id,
      approvedAt: new Date(),
    });
  }

  await AuditLog.create({
    action: 'SYSTEM_SEEDED',
    entityType: 'SETTINGS',
    performedBy: admin._id,
    metadata: { branches: branches.length, sampleTransactions: sampleEntries.length },
  });

  console.log('[SEED] Successfully seeded database!');
  console.log('  Admin   : admin@apexbranches.in / Admin@123');
  console.log('  Manager : manager.chn@apexbranches.in / Manager@123');
  console.log('  Staff   : staff.chn@apexbranches.in / Staff@123');
}

if (require.main === module) {
  connectDB()
    .then(seedSampleData)
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[SEED ERROR]', err);
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = { seedReferenceData, seedSampleData };
