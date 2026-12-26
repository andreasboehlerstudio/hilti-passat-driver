# Newsletter für HILTI Passat Driver

Das Formular im Spiel speichert freiwillige Anmeldungen in einer eigenen Cloudflare-D1-Datenbank in der EU. Die öffentliche Top 30 liegt in einer anderen Datenbank. Die Anmeldungen sind über keine öffentliche Liste abrufbar.

## Einmalig mit Brevo verbinden

1. Im vorhandenen Brevo-Konto [die gewünschte Absenderadresse bestätigen](https://help.brevo.com/hc/de/articles/208836149-Erstellen-einer-neuen-Absenderin-bzw-eines-neuen-Absenders-Von-Name-und-Von-E-Mail). Vor dem Versand die Absenderdomain und die zustellbare Antwortadresse prüfen.
2. Unter „Einstellungen → SMTP & API → SMTP“ den SMTP-Login ablesen und [einen eigenen SMTP-Schlüssel](https://help.brevo.com/hc/de/articles/7959631848850-SMTP-Schl%C3%BCssel-erstellen-und-verwalten) erstellen. Der Login für den Versand kann von der Brevo-Anmeldeadresse abweichen.
3. Im Spielordner **Brevo verbinden.cmd** starten und nacheinander SMTP-Login und SMTP-Schlüssel eingeben. Wrangler hinterlegt beide Werte als Secrets des Workers hpd-newsletter. Sobald die Verbindung steht, beginnt die Bearbeitung vorgemerkter Bestätigungen.

## Eine Ausgabe planen

**Newsletter starten.cmd** öffnet die lokale Verwaltung im Browser. Sie benötigt die Wrangler-Anmeldung mit Zugriff auf diese Datenbank. Das Konsolenfenster bis zum Ende geöffnet lassen. Den privaten lokalen Link nicht weitergeben.

- **Absender ändern** speichert Name und bestätigte Brevo-Adresse für alle künftigen Nachrichten, auch für geplante Ausgaben. Antworten und Benachrichtigungen gehen weiter an support@andreasboehler.com.
- **Adressen anzeigen** zeigt die letzten 300 Einträge mit Status. Nur bestätigte Adressen werden angeschrieben.
- Betreff, Text und Termin in Ortszeit eingeben. Die Vorschau enthält den Spiel- und Abmeldelink. Nach Änderungen die Vorschau neu laden.
- **Versand planen** öffnet die abschließende Bestätigung. **Stoppen** beendet noch ausstehende Zustellungen. Nach der Planung darf der Rechner ausgeschaltet werden.
- Die Warteschlange läuft alle fünf Minuten. Bei aktivem Brevo-Zugang werden zuerst Bestätigungen, Begrüßungen und Meldungen ans Studio verschickt. Danach folgen terminierte Ausgaben. Die lokale Tagesgrenze liegt bei 270 Versuchen einschließlich Systemmails. Andere Nutzungen desselben Brevo-Kontos können das verfügbare Kontingent verringern.

## Ablauf

Unbestätigte Vormerkungen ohne Versand werden nach 30 Tagen gelöscht. Nach dem Versand gilt der Bestätigungslink sieben Tage. Ein Klick öffnet eine Seite zur Bestätigung. Danach folgen eine Begrüßung und eine Mitteilung an support@andreasboehler.com. Die Abmeldung löscht die Adresse und zugehörige Zustellverweise aus der Spiel-Datenbank. Bereits verschickte E-Mails bleiben in den jeweiligen Postfächern.

Bei einer Störung wird die Zustellung später erneut versucht. Ein hinterlegter Schlüssel allein bestätigt noch keine erfolgreiche Zustellung. Vor der ersten Ausgabe den Ablauf mit einer eigenen Adresse prüfen, einschließlich Abmeldung.
