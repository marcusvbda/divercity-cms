-- Payment choice picked in the contract: plan (option 1/2/3), method (pix/card) and card installments

ALTER TABLE "contracts"
  ADD COLUMN "paymentPlan" TEXT,
  ADD COLUMN "paymentMethod" TEXT,
  ADD COLUMN "cardInstallments" INTEGER;
