-- Decoration details filled in by the admin (who decorates, setup time, material removal time)

ALTER TABLE "parties" ADD COLUMN "decorationBy" TEXT,
ADD COLUMN "decorationSetupTime" TEXT,
ADD COLUMN "decorationRemovalTime" TEXT;
