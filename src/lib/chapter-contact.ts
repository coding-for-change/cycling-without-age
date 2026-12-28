export type AdminPhone = {
  userId: string;
  name: string;
  phoneNumber: string;
};

export type ChapterContact = {
  name: string;
  phoneNumber: string;
};

export function chapterContact({
  chapterName,
  phoneNumber,
  adminPhones,
  viewerId,
}: {
  chapterName: string;
  phoneNumber: string | null;
  adminPhones: readonly AdminPhone[];
  viewerId?: string;
}): ChapterContact | null {
  if (phoneNumber) return { name: chapterName, phoneNumber };
  const admin = adminPhones.find(
    (entry) => entry.userId !== viewerId && /\d/.test(entry.phoneNumber),
  );
  return admin ? { name: admin.name, phoneNumber: admin.phoneNumber } : null;
}
