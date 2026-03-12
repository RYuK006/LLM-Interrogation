@echo off
cd /d "%~dp0"
echo Installing Dependencies...
pip install -r requirements.txt --quiet
echo Starting Neural Interrogation System...
python LLM_Interrogation.py
pause
