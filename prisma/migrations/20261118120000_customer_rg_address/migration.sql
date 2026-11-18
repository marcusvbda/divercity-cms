-- Add RG and address fields to customers (all optional)

ALTER TABLE "customers"
  ADD COLUMN "rg" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "addressNumber" TEXT,
  ADD COLUMN "complement" TEXT,
  ADD COLUMN "neighborhood" TEXT,
  ADD COLUMN "zipCode" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "state" TEXT;
