-- The admin picks the contract template from the client answers: drop the template/payment binding
-- and record when the client submitted the intake form

ALTER TABLE "contract_templates"
  DROP COLUMN "paymentPlan",
  DROP COLUMN "paymentMethod";

ALTER TABLE "contracts"
  ADD COLUMN "clientSubmittedAt" TIMESTAMP(3);
