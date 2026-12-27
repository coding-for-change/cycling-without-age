-- CreateTable
CREATE TABLE `content_report` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('message', 'person') NOT NULL,
    `reason` ENUM('spam', 'harassment', 'inappropriate', 'safety', 'other') NOT NULL,
    `status` ENUM('open', 'kept', 'removed') NOT NULL DEFAULT 'open',
    `openKey` VARCHAR(191) NULL,
    `chapterId` VARCHAR(191) NULL,
    `reporterUserId` VARCHAR(191) NULL,
    `reportedUserId` VARCHAR(191) NULL,
    `reportedPassengerId` VARCHAR(191) NULL,
    `managerUserId` VARCHAR(191) NULL,
    `aboutAdmin` BOOLEAN NOT NULL DEFAULT false,
    `messageId` VARCHAR(191) NULL,
    `messageSentAt` DATETIME(3) NULL,
    `dek` VARBINARY(80) NOT NULL,
    `keyVersion` INTEGER NOT NULL DEFAULT 1,
    `messageText` BLOB NULL,
    `note` BLOB NULL,
    `decisionNote` BLOB NULL,
    `decidedByUserId` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `content_report_openKey_key`(`openKey`),
    INDEX `content_report_chapterId_status_createdAt_idx`(`chapterId`, `status`, `createdAt`),
    INDEX `content_report_status_decidedAt_idx`(`status`, `decidedAt`),
    INDEX `content_report_reporterUserId_idx`(`reporterUserId`),
    INDEX `content_report_reportedUserId_idx`(`reportedUserId`),
    INDEX `content_report_reportedPassengerId_idx`(`reportedPassengerId`),
    INDEX `content_report_managerUserId_idx`(`managerUserId`),
    INDEX `content_report_messageId_idx`(`messageId`),
    INDEX `content_report_decidedByUserId_idx`(`decidedByUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_chapterId_fkey` FOREIGN KEY (`chapterId`) REFERENCES `organization`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_reporterUserId_fkey` FOREIGN KEY (`reporterUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_reportedUserId_fkey` FOREIGN KEY (`reportedUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_reportedPassengerId_fkey` FOREIGN KEY (`reportedPassengerId`) REFERENCES `passenger`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_managerUserId_fkey` FOREIGN KEY (`managerUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `chat_message`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_report` ADD CONSTRAINT `content_report_decidedByUserId_fkey` FOREIGN KEY (`decidedByUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

