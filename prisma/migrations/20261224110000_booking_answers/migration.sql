-- AlterTable
ALTER TABLE `ride_roster_entry` ADD COLUMN `answer` ENUM('accepted', 'declined') NULL,
    ADD COLUMN `answerRequested` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `answeredAt` DATETIME(3) NULL,
    ADD COLUMN `answeredByUserId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `ride_roster_entry_answeredByUserId_idx` ON `ride_roster_entry`(`answeredByUserId`);

-- AddForeignKey
ALTER TABLE `ride_roster_entry` ADD CONSTRAINT `ride_roster_entry_answeredByUserId_fkey` FOREIGN KEY (`answeredByUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
