@echo off
chcp 65001 >nul
title 시나리오 관람 벽 (창을 닫거나 Ctrl+C로 종료)
node "%~dp0scenario.js" %*
