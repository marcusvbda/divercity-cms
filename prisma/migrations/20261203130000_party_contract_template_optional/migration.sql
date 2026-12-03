-- Contract template is chosen after the client fills in the link, so it is optional on parties

ALTER TABLE "parties" ALTER COLUMN "contractTemplateId" DROP NOT NULL;
