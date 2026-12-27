import en from "@/messages/app/en.json";
import da from "@/messages/app/da.json";
import de from "@/messages/app/de.json";
import sv from "@/messages/app/sv.json";
import nl from "@/messages/app/nl.json";
import hr from "@/messages/app/hr.json";
import { OfflineScreen } from "./_components/offline-screen";

export default function OfflinePage() {
  return (
    <OfflineScreen
      strings={{
        en: en.offline,
        da: da.offline,
        de: de.offline,
        sv: sv.offline,
        nl: nl.offline,
        hr: hr.offline,
      }}
    />
  );
}
