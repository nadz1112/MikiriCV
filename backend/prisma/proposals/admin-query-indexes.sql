-- Review proposal only. This file is outside Prisma migrations and has not been applied.
-- Execute each statement separately after approval; CONCURRENTLY needs no enclosing transaction.
CREATE INDEX CONCURRENTLY IF NOT EXISTS billing_audit_created_id_idx
  ON billing_audit ("createdAt" DESC, id DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS billing_audit_action_target_created_idx
  ON billing_audit (action, "targetId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS ai_usage_company_created_idx
  ON ai_usage ("companyId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS users_company_login_idx
  ON users ("companyId", "lastLoginAt" DESC) WHERE role = 'ENTERPRISE';
CREATE INDEX CONCURRENTLY IF NOT EXISTS token_ledger_adjust_created_idx
  ON token_ledger ("createdAt" DESC, id DESC) WHERE kind = 'ADJUST';
