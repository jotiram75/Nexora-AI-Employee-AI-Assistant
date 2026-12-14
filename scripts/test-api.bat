@echo off
setlocal enabledelayedexpansion
set BASE_URL=http://localhost:8081

echo === 1. Health Check ===
curl -s %BASE_URL%/api/chat/health
echo.

echo === 2. Register / Login for JWT ===
curl -s -X POST %BASE_URL%/api/auth/register ^
  -H "Content-Type: application/json" ^
  -d "{\"username\":\"testuser\",\"email\":\"test@company.com\",\"password\":\"TestPass123!\",\"fullName\":\"Test User\",\"department\":\"Engineering\"}" > nul

for /f "delims=" %%i in ('powershell -NoProfile -Command "$r = Invoke-RestMethod -Method Post -Uri '%BASE_URL%/api/auth/login' -ContentType 'application/json' -Body '{\"username\":\"testuser\",\"password\":\"TestPass123!\"}'; Write-Output $r.accessToken"') do set TOKEN=%%i

if "%TOKEN%"=="" (
  echo Failed to obtain JWT token.
  exit /b 1
)
echo Obtained JWT token.

echo === 3. Integrations Catalog ===
curl -s -H "Authorization: Bearer %TOKEN%" "%BASE_URL%/api/integrations?userId=1"
echo.

echo === 4. Audit Log ===
curl -s -H "Authorization: Bearer %TOKEN%" "%BASE_URL%/api/audit?userId=1"
echo.

echo === 5. Workflows ===
curl -s -H "Authorization: Bearer %TOKEN%" "%BASE_URL%/api/workflows?userId=1"
echo.
endlocal
