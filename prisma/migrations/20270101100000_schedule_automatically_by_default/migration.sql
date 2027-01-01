-- A chapter without a row reads the defaults, so each existing one gets a row that keeps its
-- requests waiting for an admin. Only chapters created from here on start on `auto`.
INSERT INTO `chapter_settings` (`chapterId`, `schedulingMethod`, `updatedAt`)
SELECT `organization`.`id`, 'scheduler', CURRENT_TIMESTAMP(3)
FROM `organization`
LEFT JOIN `chapter_settings` ON `chapter_settings`.`chapterId` = `organization`.`id`
WHERE `chapter_settings`.`chapterId` IS NULL;

-- AlterTable
ALTER TABLE `chapter_settings` MODIFY `schedulingMethod` ENUM('scheduler', 'auto') NOT NULL DEFAULT 'auto';
