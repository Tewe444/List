@echo off
rem Sky FPV - startet einen lokalen Webserver und oeffnet das Spiel im Browser
cd /d "%~dp0"
start "" http://localhost:8080
python server.py
