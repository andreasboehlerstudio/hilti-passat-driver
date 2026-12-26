@echo off
cd /d "%~dp0"
echo HILTI Passat Driver - Brevo-API-Zugang erneuern
echo Zum Planen von Ausgaben stattdessen "Newsletter starten.cmd" verwenden.
echo Dieser Schritt ersetzt den API-Schluessel des Workers hpd-newsletter.
echo Nur einen eingeschraenkten Brevo-API-Schluessel fuer Transaktions-E-Mails verwenden.
choice /C JN /M "Neuen Schluessel jetzt hinterlegen"
if not "%errorlevel%"=="1" exit /b
call node_modules\.bin\wrangler.cmd secret put BREVO_API_KEY --config wrangler.newsletter.jsonc
if errorlevel 1 echo Speichern fehlgeschlagen. Bitte die Wrangler-Anmeldung pruefen.
pause
