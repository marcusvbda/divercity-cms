-- CPF becomes optional on customers (unique index still allows multiple NULLs)

ALTER TABLE "customers" ALTER COLUMN "cpf" DROP NOT NULL;
