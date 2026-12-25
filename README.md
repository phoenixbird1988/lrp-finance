# Branch Account Management System (MERN Stack)

A complete, production-ready multi-branch financial accounting and reconciliation system built with **MongoDB, Express.js, React (Vite), and Node.js**.

## Key Features

- **Role-Based Access Control (RBAC)**: Admin, Branch Manager, and Staff with granular per-user permissions and strict backend branch-level data access verification.
- **Branch Management**: Multiple branches with branch codes, addresses, managers, opening dates, and split initial opening balances (`Cash`, `Bank`, `UPI`).
- **Paise-Accurate Monetary Engine**: All amounts stored and aggregated in integer minor units (`paise`) — zero floating-point rounding drift.
- **Business Timezone**: Canonical `Asia/Kolkata` (IST) dates with Indian Financial Year support (`April – March`, e.g., `FY 2026-27`).
- **Daily Credit & Debit Transactions**: Separate Credit/Debit entry forms, unique atomic transaction numbers (`TXN-<CODE>-<YYYYMMDD>-0001`), idempotency keys preventing duplicate submissions, file receipt uploads, search/filtering/sorting/pagination via TanStack Table.
- **Immutable Ledger & Reversals**: Posted transactions are never deleted. Reversing excludes the original from totals, creates a linked `REVERSAL_ENTRY` audit record, and logs every change in `AuditLog`.
- **Balance Engine & Reconciliation**: Ledger-based calculation guarantees `Opening(D+1) === Closing(D)` unconditionally across Daily, Monthly, Yearly, and Custom Date Range reports — even with backdated entries or approved balance adjustments.
- **Day Closing Module**: Preview closing balances by payment mode, enter physical cash count, view variance, submit & lock transactions (`HTTP 423`), approve closing, and reopen only with authorized permission.
- **Reports & Exports**: Daily, Monthly, Yearly (Indian FY), and Custom Date Range reports with **Excel (`.xlsx`)**, **PDF (`.pdf`)**, **CSV (`.csv`)**, and **Print** support.
- **Security**: JWT access + rotated refresh tokens, HttpOnly cookies, CSRF double-submit verification for cookie-based requests, bcrypt password hashing, Zod validation, Helmet headers, CORS, rate limiting, MongoDB injection sanitization (`express-mongo-sanitize`), and XSS sanitization.

## Folder Structure

```text
finance/
├── backend/
│   ├── src/
│   │   ├── config/         # env & MongoDB connection (with transaction detection)
│   │   ├── controllers/    # auth, branch, transaction, balance, dashboard, report, dayClosing, user, category, settings
│   │   ├── middleware/     # auth/RBAC, errorHandler, sanitize, csrf, upload
│   │   ├── models/         # 9 required Mongoose models + atomic Counter
│   │   ├── reports/        # ExcelJS, PDFKit, and CSV export generators
│   │   ├── routes/         # Express REST routes
│   │   ├── services/       # balance, report, audit, sequence, settings
│   │   ├── utils/          # money (paise), dateUtils (IST/FY), helpers, AppError, seed
│   │   ├── validators/     # Zod request validation schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/              # Jest + Supertest + mongodb-memory-server test suites
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/     # UI kit & ReportExportBar
│   │   ├── context/        # AuthContext & ToastContext
│   │   ├── hooks/          # useDebounce
│   │   ├── layouts/        # Responsive Navy Blue sidebar & topbar
│   │   ├── pages/          # auth, dashboard, branches, transactions, reports, users, categories, settings
│   │   ├── routes/         # Protected routes & RBAC guards
│   │   ├── services/       # Axios client with auto token refresh & blob download
│   │   ├── utils/          # INR currency, IST date & FY formatters + unit tests
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── API_DOCS.md
└── README.md
```

## Installation & Setup

### Prerequisites
- Node.js (`>= 14.16.0` recommended, LTS 18/20+ supported)
- MongoDB (local MongoDB Community Server OR MongoDB Atlas URI)

### 1. Backend Setup

```bash
cd backend
cp .env.example .env    # Update MONGO_URI and strong JWT secrets
npm install
npm run seed            # Seeds categories, payment modes, branches, users & sample transactions
npm run dev             # Starts API server on http://localhost:5000
```

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev             # Starts Vite dev server on http://localhost:5173
```

### 3. Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@apexbranches.in` | `Admin@123` |
| Branch Manager | `manager.chn@apexbranches.in` | `Manager@123` |
| Staff | `staff.chn@apexbranches.in` | `Staff@123` |

## Running Automated Tests

```bash
# Backend integration & unit tests (uses mongodb-memory-server)
cd backend
npm test

# Frontend unit tests
cd frontend
npm test
```

## Production Build

```bash
cd frontend
npm run build
```

See [API_DOCS.md](./API_DOCS.md) for the complete REST API reference.
