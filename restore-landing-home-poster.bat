@echo off
REM Restore landing and help from before the home poster (2026-11-18).
copy /Y "public.pre-landing-home-poster\landing.html" "public\landing.html"
copy /Y "public.pre-landing-home-poster\help.html" "public\help.html"
echo Restored public\landing.html and public\help.html from public.pre-landing-home-poster
echo public\home.png is left in place. Delete it if the poster is no longer used.
pause
