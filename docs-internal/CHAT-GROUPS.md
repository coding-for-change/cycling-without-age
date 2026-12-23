# Chat-Gruppen: Architekturvorschlag

Stand: 2. Dezember 2026, Branch `feature/chat-groups`. Alles mit ✅ ist gebaut und getestet; ⏳ ist
vorgeschlagen und wartet auf Freigabe.

## 1. Worum es geht

Auslöser war der Bericht aus Teglporten: Eine Admin musste für eine Gruppe mit 9 Pilot:innen jeden
Namen einzeln eintippen, und neue Pilot:innen kamen nie von selbst dazu. Ziel:

- Gruppen mit wenigen Klicks erstellen („Alle Pilot:innen“ statt neun Namen).
- Gruppen, die an eine Rolle geknüpft sind, halten sich selbst aktuell.
- Gruppen lassen sich nachträglich verwalten, ohne dass Normalnutzer:innen die Regeln dahinter
  kennen müssen.
- Passagier:innen bekommen keinen Einblick, wer alles in der Ortsgruppe ist.

## 2. Begriffe

| Begriff | Bedeutung |
|---|---|
| **Gruppe** | Ein Gruppenchat, der zu genau einer Ortsgruppe gehört. Mitglieder kommen nur aus dieser Ortsgruppe. Gruppen über mehrere Ortsgruppen gibt es vorerst nicht (4.6). |
| **Verwalter:in** | Darf die Gruppe umbenennen, Leute hinzufügen und entfernen, Verwalter:innen ernennen, „Nur Verwalter:innen schreiben“ schalten. Bis zu **5** pro Gruppe, alle mit gleichen Rechten. |
| **Rollen-Gruppe** | Eine Gruppe, die einer Rolle folgt (Pilot:innen, Admins oder Passagiere). Wer die Rolle bekommt, kommt automatisch dazu; wer sie verliert, geht automatisch. |
| **Automatisch dabei** | Die Person ist wegen ihrer Rolle in der Gruppe und geht automatisch, wenn sie die Rolle verliert. |
| **Von Hand dabei** | Die Person wurde bewusst hinzugefügt und bleibt, bis sie geht oder entfernt wird (oder die Ortsgruppe verlässt). |
| **Ausgetreten** | Die Person hat die Gruppe verlassen oder wurde entfernt. Das stoppt nur das *automatische* Zurückholen. |

## 3. Wer darf was

| | Superadmin | Länder-Admin | Ortsgruppen-Admin | Pilot:in | Passagier:in |
|---|---|---|---|---|---|
| 1:1-Chat starten (Namenssuche) | ✅ | ✅ | ✅ | ✅ | ✅ (bleibt so) |
| Gruppe erstellen | ✅ jede Ortsgruppe | ✅ im eigenen Land | ✅ eigene | ✅ eigene | ❌ |
| Gruppe über mehrere Ortsgruppen erstellen | ❌ vorerst | ❌ vorerst | ❌ | ❌ | ❌ |
| Gruppe ohne Verwaltung übernehmen (wenn selbst Mitglied) | ✅ | ✅ im eigenen Land | ✅ eigene | ❌ | ❌ |
| Komplette Mitgliederliste und Schnellbuttons | ✅ | ✅ | ✅ | ✅ | ❌ |
| Gruppe an eine Rolle knüpfen | ✅ | ✅ | ✅ | ❌ | ❌ |
| Verwalter:in werden / Nachfolge sein | ✅ | ✅ | ✅ | ✅ | ❌ |
| Rolle einer Gruppe lösen (als Verwalter:in) | ✅ | ✅ | ✅ | ❌ | – |
| In einer Gruppe sein, lesen, schreiben | ✅ | ✅ | ✅ | ✅ | ✅ |

Wer Verwalter:in ist, aber inzwischen nur noch Passagier:in oder gar nicht mehr in der Ortsgruppe,
verwaltet nicht mehr und ist ab dann ein normales Mitglied: In einer Gruppe „von Hand“ liest sie
weiter mit, aus einer Rollen-Gruppe geht sie wie alle anderen, wenn sie nur wegen der Rolle drin
war.

Fahrt-Chats und 1:1-Chats sind davon nicht betroffen: Fahrt-Chats folgen weiter ihrer Fahrt.

## 4. Abläufe

### 4.1 Gruppe erstellen ✅

Unter **Chat → Neu → Gruppe**:

1. Ortsgruppe wählen (nur wenn man mehrere hat), Namen eingeben.
2. **Wer ist drin:** „Von Hand“ oder eine Rolle (Pilot:innen, Admins, Passagiere).
   - *Von Hand:* Schnellbuttons „Alle“, „Pilot:innen 9“, „Admins 2“ … plus eine filterbare
     Liste mit Häkchen. Nicht-Admins bekommen stattdessen die Namenssuche.
   - *Rolle:* Alle mit der Rolle sind angehakt und gesperrt; weitere Leute können von Hand dazu.
3. Schalter **„Nur ich schreibe“** (Ankündigungskanal). Ab 100 Leuten automatisch an.
4. Mindestens eine weitere Person bei „Von Hand“; eine Rollen-Gruppe darf auch leer starten.

### 4.2 Gruppe verwalten ✅

Info-Symbol ⓘ im Gruppen-Header öffnet das Info-Panel (Desktop rechts, Handy von unten,
URL `?info=1`).

- **Alle Mitglieder** sehen: Name, Mitglieder mit „Verwaltet die Gruppe“ / „Automatisch dabei“,
  Benachrichtigungen (8 h / 1 Woche / bis ich es einschalte), „Gruppe verlassen“.
- **Verwalter:innen** zusätzlich: Namen ändern, „Leute hinzufügen“ (gleiche
  Liste wie beim Erstellen), pro Person Entfernen und Schild-Symbol für Verwalter:in an/aus,
  „Wer ist drin“ (Rolle wählen, wechseln, lösen: nur Admins der Ortsgruppe; andere sehen die
  Einstellung nur), „Nur Verwalter:innen schreiben“. Hinzufügen von Hand darf jede Verwalter:in.
- **Fehlende Rollenträger:innen** werden mit Namen angezeigt, je mit „Hinzufügen“, bei mehreren
  zusätzlich „Alle wieder hinzufügen“.

Jede Änderung erscheint als Systemzeile im Chat („Anna hat die Gruppe umbenannt“,
„Pia ist dabei“, „Piet verwaltet die Gruppe jetzt mit“).

### 4.3 Automatisch oder bewusst ✅

Grundsatz: **Das System holt niemanden zurück, der gegangen ist. Ein Mensch darf das jederzeit.**

| Ereignis | Was passiert |
|---|---|
| Jemand bekommt die Rolle der Gruppe | kommt automatisch dazu („Automatisch dabei“), außer er ist ausgetreten |
| Jemand verliert die Rolle | geht automatisch, wenn er „Automatisch dabei“ war |
| Jemand verlässt die Ortsgruppe | verliert zuerst die Verwaltung, dann geht er aus allen **Rollen-Gruppen** dieser Ortsgruppe; in Gruppen „von Hand“ bleibt er bisher drin |
| Verwalter:in wählt/wechselt die Rolle | alle mit der Rolle kommen dazu, **auch Ausgetretene**; wer die Rolle hat und schon drin ist, ist ab jetzt „Automatisch dabei“ (auch die Verwalter:in selbst) |
| Verwalter:in klickt „Hinzufügen“ / „Alle wieder hinzufügen“ | Person ist wieder dabei; mit passender Rolle als „Automatisch dabei“ |
| Verwalter:in löst die Rolle | alle bleiben, ab jetzt alle „von Hand“ |
| Rolle wird gewechselt (z. B. Pilot:innen → Admins) | wer nur über die alte Rolle drin war, geht |

### 4.4 Verwalter:innen und Nachfolge ✅

- Bis zu 5 Verwalter:innen, alle mit gleichen Rechten. Verwalten dürfen nur Pilot:innen und
  Admins der Ortsgruppe sowie Länder-Admins des Landes und Superadmins.
- Mindestens eine Verwalter:in bleibt immer: die letzte kann sich nicht selbst herabstufen.
- **Die letzte Verwalter:in kann nur gehen, wenn sie eine Nachfolge wählt** („Wer verwaltet die
  Gruppe ab jetzt?“). Zur Auswahl stehen nur Leute aus der Gruppe, die verwalten dürfen.
- **Ist niemand Geeignetes in der Gruppe, muss sie zuerst jemanden hinzufügen.** Der Dialog
  „Bevor du gehst“ erklärt das und öffnet direkt „Leute hinzufügen“. Danach steht die neue Person
  als Nachfolge zur Wahl.
- Nur wer als Allerletzte:r in der Gruppe ist, geht ohne Nachfolge. Der Dialog fragt dann
  „Gruppe löschen?“: Mit „Verlassen und löschen“ wird die Gruppe samt Nachrichten sofort gelöscht.
- Fahrt-Chats lassen sich nicht verlassen; wer drin ist, bestimmt die Fahrt. Stummschalten geht.

### 4.5 Gruppe ohne Verwaltung ✅

Trotz 4.4 kann eine Gruppe ihre Verwaltung verlieren, ohne dass jemand „Verlassen“ klickt:

- das Konto der letzten Verwalter:in wird gelöscht,
- sie ist in der Ortsgruppe nur noch Passagier:in,
- sie verliert ihre Rolle als Länder-Admin oder Superadmin (bei Gruppen, die sie nur darüber
  verwalten durfte).

**Wer aus der Ortsgruppe entfernt wird, verlässt auch alle ihre Gruppen** (von Hand erstellte
und Rollen-Gruppen): Systemzeile „… ist nicht mehr dabei“, der Chat verschwindet auf den Geräten
der Person, eine Gruppe ohne weitere Mitglieder wird gelöscht. War sie die letzte Verwalter:in,
gilt danach dasselbe wie unten.

**Was das System dann tut:** Wer nicht mehr verwalten darf, verliert die Verwaltung automatisch
(Systemzeile „… verwaltet die Gruppe nicht mehr“). **Es wird niemand automatisch zur Verwalter:in
gemacht.** Die Gruppe läuft weiter, alle können lesen und (außer im Ankündigungsmodus) schreiben;
nur Verwalten geht nicht. Rollen-Gruppen halten sich weiter selbst aktuell. Nichts wird archiviert
oder gelöscht.

**Wer sie übernehmen kann – Entscheidung:** Im Info-Panel steht „Diese Gruppe wird gerade nicht
verwaltet.“ Den Knopf **„Verwaltung übernehmen“** sehen nur Personen, die **beides** sind:

1. **zuständige Admins** der Ortsgruppe der Gruppe: ihre Ortsgruppen-Admins, die Länder-Admins
   ihres Landes und Superadmins, und
2. **bereits Mitglied der Gruppe.**

Begründung:

- *Zuständig:* Admins verantworten ihre Ortsgruppe ohnehin, so wie Community-Admins bei WhatsApp
  die Gruppen ihrer Community. Pilot:innen bekommen den Knopf nicht, weil das sonst ein
  „Wer zuerst klickt, verwaltet“ wäre.
- *Bereits Mitglied:* Niemand tritt einer Gruppe bei, nur um sie zu übernehmen. So liest keine
  Admin einen Gruppenchat, an dem sie nicht beteiligt war, und es braucht weder Benachrichtigungen
  noch eine eigene Admin-Seite.
- Alle anderen sehen den Hinweis „Admins der Ortsgruppe, die in der Gruppe sind, können die
  Verwaltung übernehmen.“

Ist keine zuständige Admin in der Gruppe, bleibt sie ohne Verwaltung. Später kann die geplante
Admin-Übersicht (`CHAT-PLAN.md` 2.4) solche Gruppen anzeigen.

### 4.6 Gruppen über mehrere Ortsgruppen – vorerst nicht ⏸

Vorerst kann niemand Gruppen über eine Ortsgruppe hinaus erstellen. Gewünscht ist es später für
Superadmins (weltweit) und Länder-Admins (innerhalb ihres Landes), z. B. „Alle Admins in
Dänemark“.

Damit das später einfach geht, ist die Frage „Zu welchen Ortsgruppen gehört eine Gruppe, und wer
darf sie verwalten?“ heute an **einer** Stelle beantwortet (`use-cases/chat/group-scope.ts`).
Alle Regeln (wer verwalten, übernehmen, nachfolgen, hinzufügen darf) fragen dort nach und
arbeiten schon mit einer Liste von Ortsgruppen. Für übergreifende Gruppen braucht es dann:

1. eine Tabelle „Gruppe ↔ Ortsgruppen“ statt des einen Feldes an der Gruppe,
2. diese eine Stelle liest daraus,
3. im Erstellen-Drawer eine Mehrfachauswahl der Ortsgruppen,
4. der automatische Rollen-Abgleich sucht Rollen-Gruppen über diese Tabelle.
