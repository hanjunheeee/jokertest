@echo off
chcp 65001 >nul
title 자동 스토리 관람 (창을 닫거나 Ctrl+C로 종료)
node "%~dp0start.js" %*
