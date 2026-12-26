@echo off
cd /d "%~dp0"
echo HILTI Passat Driver - Newsletter
echo Vorher die im Newsletter-Studio gewaehlte Adresse in Brevo bestaetigen.
echo Nach der Verbindung startet der automatische Versand vorgemerkter Bestaetigungen.
choice /C JN /M "Versand jetzt mit Brevo verbinden"
if errorlevel 2 exit /b
echo Zuerst den SMTP-Login aus Brevo eingeben, nicht die Anmeldeadresse.
call node_modules\.bin\wrangler.cmd secret put BREVO_SMTP_USER --config wrangler.newsletter.jsonc
if errorlevel 1 goto ende
echo Jetzt den separaten SMTP-Schluessel eingeben. Kein Konto-Passwort, kein API-Key.
call node_modules\.bin\wrangler.cmd secret put BREVO_SMTP_KEY --config wrangler.newsletter.jsonc
:ende
pause
