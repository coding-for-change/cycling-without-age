-- AlterTable
ALTER TABLE `ride` ADD COLUMN `chatFrozenAt` DATETIME(3) NULL;

-- Rides already over keep their chats as they are; the sweep locks only the ones that end from now on.
UPDATE `ride` SET `chatFrozenAt` = UTC_TIMESTAMP(3) WHERE `endsAt` < UTC_TIMESTAMP(3);

-- A ride counts once it is over and was not cancelled, so nothing is closed any more. No-shows stay as they are.
UPDATE `ride_roster_entry` SET `attendance` = 'booked' WHERE `attendance` IN ('checkedIn', 'completed');

UPDATE `ride_assignment` SET `attendance` = 'signedUp' WHERE `attendance` = 'completed';

UPDATE `ride` SET `status` = 'scheduled' WHERE `status` = 'completed';
