import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const embedSelect = {
  id: true,
  name: true,
  scope: true,
  countryId: true,
  chapterId: true,
  locale: true,
  layout: true,
  showPastPhotos: true,
  createdAt: true,
  updatedAt: true,
  country: { select: { id: true, name: true, code: true } },
  chapter: { select: { id: true, name: true, timeZone: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.EmbedSelect;

export type EmbedRow = Prisma.EmbedGetPayload<{ select: typeof embedSelect }>;

export const insertEmbed = (data: Prisma.EmbedUncheckedCreateInput) =>
  prisma.embed.create({ data, select: embedSelect });

export const updateEmbedById = (
  id: string,
  data: Prisma.EmbedUncheckedUpdateInput,
) => prisma.embed.update({ where: { id }, data, select: embedSelect });

export const deleteEmbedById = (id: string) =>
  prisma.embed.delete({ where: { id }, select: { id: true } });

export const findEmbedById = (id: string) =>
  prisma.embed.findUnique({ where: { id }, select: embedSelect });

export const findEmbedOwner = (id: string) =>
  prisma.embed.findUnique({
    where: { id },
    select: { scope: true, countryId: true, chapterId: true },
  });

export const findEmbeds = (owners: {
  countryIds: string[];
  chapterIds: string[];
}) =>
  prisma.embed.findMany({
    where: {
      OR: [
        { countryId: { in: owners.countryIds } },
        { chapterId: { in: owners.chapterIds } },
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: embedSelect,
  });

const reaching = (chapterId: string) => ({
  OR: [{ chapterId }, { country: { chapters: { some: { id: chapterId } } } }],
});

export const findPhotoEmbedOf = (chapterId: string) =>
  prisma.embed.findFirst({
    where: { showPastPhotos: true, ...reaching(chapterId) },
    select: { id: true },
  });

export const countEmbedsOfChapter = (chapterId: string) =>
  prisma.embed.count({ where: { chapterId } });

export const countEmbedsOfCountry = (countryId: string) =>
  prisma.embed.count({
    where: { OR: [{ countryId }, { chapter: { countryId } }] },
  });
