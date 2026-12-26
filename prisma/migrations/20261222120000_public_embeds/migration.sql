-- AlterTable
ALTER TABLE `activity_event` ADD COLUMN `embedId` VARCHAR(191) NULL,
    MODIFY `type` ENUM('applicationSubmitted', 'applicationApproved', 'applicationRejected', 'roleGranted', 'roleRevoked', 'memberRemoved', 'emailSent', 'countryAdminAppointed', 'countryAdminRemoved', 'accountCreated', 'invited', 'accountClaimed', 'chapterCreated', 'chapterUpdated', 'chapterDeleted', 'countryDeleted', 'trainingPassed', 'trainingExemptionGranted', 'trainingExemptionRevoked', 'inPersonTrainingConfirmed', 'riderHandedOver', 'superadminGranted', 'superadminRemoved', 'embedCreated', 'embedUpdated', 'embedDeleted') NOT NULL;

-- CreateTable
CREATE TABLE `embed` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `scope` ENUM('country', 'chapter') NOT NULL,
    `countryId` VARCHAR(191) NULL,
    `chapterId` VARCHAR(191) NULL,
    `locale` VARCHAR(5) NULL,
    `layout` ENUM('list', 'cards', 'calendar') NOT NULL DEFAULT 'list',
    `showPastPhotos` BOOLEAN NOT NULL DEFAULT false,
    `createdByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `embed_countryId_idx`(`countryId`),
    INDEX `embed_chapterId_idx`(`chapterId`),
    INDEX `embed_createdByUserId_idx`(`createdByUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `embed_daily_view` (
    `embedId` VARCHAR(191) NOT NULL,
    `day` DATE NOT NULL,
    `host` VARCHAR(253) NOT NULL,
    `views` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`embedId`, `day`, `host`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `activity_event_embedId_createdAt_idx` ON `activity_event`(`embedId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `activity_event` ADD CONSTRAINT `activity_event_embedId_fkey` FOREIGN KEY (`embedId`) REFERENCES `embed`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `embed` ADD CONSTRAINT `embed_countryId_fkey` FOREIGN KEY (`countryId`) REFERENCES `country`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `embed` ADD CONSTRAINT `embed_chapterId_fkey` FOREIGN KEY (`chapterId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `embed` ADD CONSTRAINT `embed_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `embed_daily_view` ADD CONSTRAINT `embed_daily_view_embedId_fkey` FOREIGN KEY (`embedId`) REFERENCES `embed`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

