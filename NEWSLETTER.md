# Newsletter für HILTI Passat Driver

Das Formular im Spiel speichert freiwillige Anmeldungen in einer eigenen Cloudflare-D1-Datenbank in der EU. Die öffentliche Top 30 liegt in einer anderen Datenbank. Die Anmeldungen sind über keine öffentliche Liste abrufbar.

## Versand über Brevo

Der Worker `hpd-newsletter` versendet über die HTTP-API von Brevo. Die private Liste bleibt in Cloudflare D1. Bestätigungsmails, Begrüßungen und Meldungen ans Studio laufen automatisch. Für einzelne Newsletter-Ausgaben legst du Inhalt und Versandzeitpunkt im lokalen Studio fest. Die SMTP-IP-Beschränkung kann aktiv bleiben.

### Nur bei der Erneuerung des Zugangs

1. In Brevo [die Absenderadresse prüfen](https://help.brevo.com/hc/de/articles/208836149-Erstellen-einer-neuen-Absenderin-bzw-eines-neuen-Absenders-Von-Name-und-Von-E-Mail). In den Einstellungen unter **SMTP & API → API- und MCP-Schlüssel** einen eigenen API-Schlüssel mit eingeschränktem Zugriff erstellen. Nur den Bereich **Transaktions-E-Mails** auf **Alle** setzen. Die [Berechtigungen](https://help.brevo.com/hc/de/articles/40158285046930-%C3%9Cber-Berechtigungen-f%C3%BCr-API-Schl%C3%BCssel) umfassen hier auch die Verwaltung von Vorlagen, Sperrlisten und Protokollen.
2. Im Spielordner **Brevo verbinden.cmd** starten und den neuen Schlüssel nur in der geschützten Wrangler-Abfrage eingeben. Der Worker speichert ihn als `BREVO_API_KEY`. Die Änderung ist unmittelbar wirksam. Schlüssel gehören weder ins Spiel noch in Git, Chat oder Konfigurationsdateien.
3. Die Verbindung prüfen, bevor der alte Schlüssel in Brevo deaktiviert wird. Das Ablaufdatum und die Inaktivitätsfrist stehen in Brevo. Für einen [API-Test ohne Zustellung](https://developers.brevo.com/docs/using-sandbox-mode) kann der Sandboxmodus verwendet werden.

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
