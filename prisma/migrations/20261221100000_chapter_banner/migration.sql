-- AlterTable
ALTER TABLE `organization` ADD COLUMN `bannerFileId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `stored_file` MODIFY `kind` ENUM('typePhoto', 'typeManual', 'trishawPhoto', 'entrancePhoto', 'damagePhoto', 'ridePhoto', 'profilePhoto', 'trainingAttachment', 'chapterBanner') NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `organization_bannerFileId_key` ON `organization`(`bannerFileId`);

-- AddForeignKey
ALTER TABLE `organization` ADD CONSTRAINT `organization_bannerFileId_fkey` FOREIGN KEY (`bannerFileId`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

