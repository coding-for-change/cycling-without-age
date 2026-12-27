-- AlterTable
ALTER TABLE `user` ADD COLUMN `notifyReportEmail` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `notifyReportPush` BOOLEAN NOT NULL DEFAULT true;
