# Branch Account Management System — REST API Documentation

Base URL: `http://localhost:5000/api`

All protected endpoints accept `Authorization: Bearer <accessToken>` (or HttpOnly cookies with `x-csrf-token` header for cookie-authenticated mutations).

---

## Health
- `GET /health` — API health check & timezone info.

## Authentication (`/api/auth`)
- `GET /auth/csrf-token` — Issue CSRF token cookie & response value.
- `POST /auth/login` — Body: `{ email, password }`. Returns `{ accessToken, refreshToken, csrfToken, user }`.
- `POST /auth/refresh-token` — Rotates refresh token and returns fresh access & refresh tokens.
- `POST /auth/logout` — Revokes refresh token & clears auth cookies.
- `GET /auth/me` — Returns current authenticated user & assigned branches.

## Dashboard (`/api/dashboard`)
- `GET /dashboard/summary?branchId=ALL|<id>&date=YYYY-MM-DD` — Returns Today, Current Month, Current Financial Year summaries + 10 recent transactions.
- `GET /dashboard/charts?branchId=ALL|<id>&date=YYYY-MM-DD` — Returns 14-day trend, monthly daily series, yearly Apr–Mar series, branch comparison, and payment mode distribution.
- `GET /dashboard/branch-summary?branchId=ALL|<id>&date=YYYY-MM-DD` — Branch-wise balance snapshots.

## Branches (`/api/branches`)
- `GET /branches` — List authorized branches with live Cash/Bank/UPI closing balances.
- `POST /branches` *(Admin)* — Create branch and initial `OpeningBalance` entry.
- `GET /branches/:id` — Branch detail & balance summary.
- `PUT /branches/:id` *(Admin)* — Update branch metadata or manager.
- `PATCH /branches/:id/status` *(Admin)* — Body: `{ status: "ACTIVE" | "INACTIVE" }`.

## Balances (`/api/balances`)
- `GET /balances?branchId=ALL|<id>&date=YYYY-MM-DD` — Consolidated & branch-wise Cash/Bank/UPI balances + adjustment history.
- `POST /balances/adjustments` *(canAdjustBalances)* — Create audited balance adjustment (auto-approved for Admin).
- `POST /balances/adjustments/:id/approve` *(Admin)* — Approve or reject pending adjustment (`{ action: "APPROVE" | "REJECT", reason }`).

## Transactions (`/api/transactions`)
- `GET /transactions` — Paginated ledger. Query: `branchId, type, status, categoryId, paymentMode, date, startDate, endDate, search, sortBy, sortOrder, page, limit`.
- `POST /transactions` — Multipart or JSON. Supports optional `attachment` file and `x-idempotency-key` header.
- `GET /transactions/:id` — Full transaction detail + linked reversal & audit logs.
- `PUT /transactions/:id` — Edit eligible transaction (blocked if locked/reversed).
- `POST /transactions/:id/approve` *(canApproveTransactions)* — Approve pending high-value transaction.
- `POST /transactions/:id/reverse` *(canReverseTransactions)* — Body: `{ reason }`. Marks original `REVERSED` & creates linked `REVERSAL_ENTRY`.
- `GET /transactions/:id/audit` — Transaction-specific audit history.

## Reports & Exports (`/api/reports`)
- `GET /reports/daily?branchId=...&date=YYYY-MM-DD&type=&categoryId=&paymentMode=`
- `GET /reports/monthly?branchId=...&month=1..12&year=YYYY`
- `GET /reports/yearly?branchId=...&financialYear=2026-27`
- `GET /reports/custom?branchId=...&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&type=&categoryId=&paymentMode=`
- `GET /reports/export/excel?reportType=DAILY|MONTHLY|YEARLY|CUSTOM&...` *(canExportReports)*
- `GET /reports/export/pdf?reportType=DAILY|MONTHLY|YEARLY|CUSTOM&...` *(canExportReports)*
- `GET /reports/export/csv?reportType=DAILY|MONTHLY|YEARLY|CUSTOM&...` *(canExportReports)*

## Day Closing (`/api/day-closing`)
- `GET /day-closing?branchId=...&status=&date=&startDate=&endDate=` — Closing history.
- `GET /day-closing/preview?branchId=<id>&date=YYYY-MM-DD` — Preview expected cash & pending approvals.
- `POST /day-closing` *(canCloseDay)* — Body: `{ branchId, closingDate, physicalCash, notes }`. Locks day transactions.
- `POST /day-closing/:id/approve` *(canApproveTransactions)* — Re-verifies ledger & approves closing.
- `POST /day-closing/:id/reopen` *(canReopenDay)* — Body: `{ reason }`. Reopens day with audit entry.

## Users (`/api/users`) *(Admin only)*
- `GET /users`
- `POST /users`
- `GET /users/:id`
- `PUT /users/:id`
- `PATCH /users/:id/status`
- `POST /users/:id/reset-password`

## Categories & Payment Modes
- `GET /categories`, `POST /categories` *(Admin)*, `PUT /categories/:id` *(Admin)*
- `GET /payment-modes`, `POST /payment-modes` *(Admin)*, `PUT /payment-modes/:id` *(Admin)*

## Settings & Audit Logs
- `GET /settings`
- `PUT /settings` *(Admin)*
- `GET /audit-logs?entityType=ALL&branchId=ALL&page=1&limit=30` *(Admin)*
