-- AlterTable
ALTER TABLE `conversation` ADD COLUMN `followsRole` VARCHAR(16) NULL;

-- AlterTable
ALTER TABLE `conversation_member` ADD COLUMN `viaRole` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `conversation_opt_out` (
    `conversationId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `conversation_opt_out_userId_idx`(`userId`),
    PRIMARY KEY (`conversationId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `conversation_chapterId_followsRole_idx` ON `conversation`(`chapterId`, `followsRole`);

-- AddForeignKey
ALTER TABLE `conversation_opt_out` ADD CONSTRAINT `conversation_opt_out_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversation_opt_out` ADD CONSTRAINT `conversation_opt_out_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

