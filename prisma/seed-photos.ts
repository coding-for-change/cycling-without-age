import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import { writeObject } from "@/lib/storage/s3";

const MIME = "image/webp";

export async function seedTypePhoto(typeId: string, fileName: string) {
  const type = await prisma.trishawType.findUniqueOrThrow({
    where: { id: typeId },
    select: { photoFileId: true, _count: { select: { photos: true } } },
  });
  if (type.photoFileId || type._count.photos > 0) return;

  const key = `files/typePhoto/seed-${fileName}`;
  const body = await readFile(
    join(process.cwd(), "prisma", "seed-files", fileName),
  );
  try {
    await writeObject(key, body, MIME);
  } catch {
    console.warn(`Skipped ${fileName}: file storage is not reachable`);
    return;
  }

  const file = await prisma.storedFile.upsert({
    where: { key },
    update: { size: body.length },
    create: { key, kind: "typePhoto", mime: MIME, size: body.length },
  });
  await prisma.trishawType.update({
    where: { id: typeId },
    data: {
      photoFileId: file.id,
      photos: { create: { fileId: file.id, position: 0 } },
    },
  });
}
