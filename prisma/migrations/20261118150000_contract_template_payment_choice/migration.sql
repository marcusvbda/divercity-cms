-- A contract template can be bound to the payment choice (plan + method) the client makes in the intake form

ALTER TABLE "contract_templates"
  ADD COLUMN "paymentPlan" TEXT,
  ADD COLUMN "paymentMethod" TEXT;
