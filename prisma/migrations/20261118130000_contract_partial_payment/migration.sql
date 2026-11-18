-- Partial payment: down payment (entrada) and settlement (quitação), each with amount and date

ALTER TABLE "contracts"
  ADD COLUMN "entryAmount" DECIMAL(10,2),
  ADD COLUMN "entryDate" DATE,
  ADD COLUMN "settlementAmount" DECIMAL(10,2),
  ADD COLUMN "settlementDate" DATE;
