@echo off
cd /d "%~dp0"
echo HILTI Passat Driver - Newsletter
echo Vorher die im Newsletter-Studio gewaehlte Adresse in Brevo bestaetigen.
echo Nach der Verbindung startet der automatische Versand vorgemerkter Bestaetigungen.
echo Den API-Schluessel nur in der folgenden verdeckten Eingabe einfuegen.
choice /C JN /M "Versand jetzt mit Brevo verbinden"
if errorlevel 2 exit /b
call node_modules\.bin\wrangler.cmd secret put BREVO_API_KEY --config wrangler.newsletter.jsonc
pause
