import { chapters } from "@/features/chapters";
import { embeds } from "@/features/embeds";
import { fleet } from "@/features/fleet";
import { personProfiles } from "@/features/person-profiles";
import { rides } from "@/features/rides";
import { canReadFile } from "@/lib/auth-guards";
import { fileKindOf } from "@/lib/storage";
import { embedPastSince } from "./public-embed";
import { accessPerson, type Viewer } from "./person-access";
import { readableTrainingAttachment } from "./training-access";

export type ReadableFile = { id: string; key: string; mime: string };

export async function readableFile(
  viewer: Viewer,
  fileId: string,
): Promise<ReadableFile | null> {
  const photo = await personProfiles.findPhoto(fileId);
  if (photo)
    return (await accessPerson(viewer, photo.subject)) ? photo.file : null;

  const kind = await fileKindOf(fileId);
  if (!kind) return null;
  if (kind === "chapterBanner") return chapters.publicBanner(fileId);
  if (kind === "trainingAttachment")
    return readableTrainingAttachment(viewer, fileId);
  const found =
    kind === "ridePhoto"
      ? await rides.photoReadRule(fileId)
      : await fleet.fileReadRule(fileId);
  if (!found || !canReadFile(viewer, found.rule)) return null;
  return found.file;
}

export const readableManual = async (viewer: Viewer, fileId: string) =>
  (await fileKindOf(fileId)) === "typeManual"
    ? readableFile(viewer, fileId)
    : null;

export async function publicFile(
  fileId: string,
  now = new Date(),
): Promise<ReadableFile | null> {
  const kind = await fileKindOf(fileId);
  if (kind === "chapterBanner") return chapters.publicBanner(fileId);
  if (kind !== "ridePhoto") return null;
  const current = await rides.publicEventPhoto(fileId, now);
  if (current) return current;
  const past = await rides.pastEventPhoto(fileId, embedPastSince(now), now);
  return past && (await embeds.showsPastPhotos(past.chapterId))
    ? past.file
    : null;
}
